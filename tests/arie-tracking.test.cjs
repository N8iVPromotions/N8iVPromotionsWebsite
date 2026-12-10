const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const scoreAudit = require('../js/audit-scoring');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const origin = 'https://arie-command-center.vercel.app';
const email = 'Visitor@example.invalid';

test('every page with HubSpot includes the ARIE loader once, immediately after it', () => {
  for (const dir of ['.', 'blog']) {
    for (const name of fs.readdirSync(path.join(root, dir)).filter(name => name.endsWith('.html'))) {
      const html = read(path.join(dir, name));
      if (!html.includes('/js/hubspot-init.js')) continue;
      assert.match(html, /<script src="\/js\/hubspot-init\.js"( defer)?><\/script>\s*<script src="\/js\/arie-init\.js"\1><\/script>/, name);
      assert.equal(html.split('/js/arie-init.js').length - 1, 1, name);
    }
  }
});

function loaderFixture(optOut) {
  const scripts = [];
  const window = {};
  const context = {
    window,
    localStorage: { getItem: key => key === 'n8iv_ga_opt_out' ? optOut : null },
    document: {
      getElementById: id => scripts.find(script => script.id === id),
      createElement(tag) {
        assert.equal(tag, 'script');
        return { dataset: {} };
      },
      head: { appendChild: script => scripts.push(script) }
    }
  };
  return { window, scripts, load: () => vm.runInNewContext(read('js/arie-init.js'), context) };
}

test('opt-out prevents both the ARIE script and the queue', () => {
  const { load, window, scripts } = loaderFixture('1');
  load();
  assert.equal(scripts.length, 0);
  assert.equal(window.n8iv, undefined);
});

test('ARIE loads once and retains queued calls in order for replay', () => {
  const { load, window, scripts } = loaderFixture(null);
  load();
  window.n8iv('identify', email);
  load();
  window.n8iv('lead', { form: 'contact_request' });
  assert.deepEqual(scripts, [{
    id: 'arie-loader', async: true, src: origin + '/n8iv-t.js',
    dataset: { site: 'n8iv_main', endpoint: origin + '/api/collect' }
  }]);
  assert.deepEqual(structuredClone(window.n8iv.q), [
    ['identify', email], ['lead', { form: 'contact_request' }]
  ]);
});

test('CSP permits ARIE only for scripts and connections', () => {
  const site = JSON.parse(read('vercel.json')).headers.find(rule => rule.source === '/(.*)');
  const csp = site.headers.find(header => header.key === 'Content-Security-Policy').value;
  const allowed = csp.split(';').map(entry => entry.trim().split(/\s+/))
    .filter(([, ...sources]) => sources.includes(origin)).map(([name]) => name);
  assert.deepEqual(allowed.sort(), ['connect-src', 'script-src']);
});

const forms = [
  { name: 'contact_request', selector: '[data-audit-request-form]', success: /Your request was sent/ },
  { name: 'insights_newsletter', selector: '[data-newsletter-form]', success: /You're subscribed/ },
  { name: 'self_audit_email', selector: '[data-self-audit-form]', success: /accepted by our email provider/ }
];

function formFixture({ selector }, { httpOK = true, result = { ok: true, emailDelivered: true }, tracker = true } = {}) {
  const isAudit = selector === '[data-self-audit-form]';
  const calls = [];
  const listeners = {};
  const status = {};
  const fields = new Map([['email', email], ['cf-turnstile-response', 'verified']]);
  for (let i = 0; i < 15; i++) fields.set('q' + i, '2');

  const nodes = new Map();
  function node(key) {
    if (!nodes.has(key)) nodes.set(key, {
      style: {}, classList: { add() {}, remove() {} }, setAttribute() {},
      querySelector: node, querySelectorAll: () => []
    });
    return nodes.get(key);
  }
  const form = {
    querySelector: node,
    querySelectorAll: () => Array.from({ length: 5 }, (_, i) => node('section' + i)),
    addEventListener: (event, fn) => { listeners[event] = fn; },
    elements: { namedItem: () => null }, setAttribute() {}, reportValidity: () => true,
    reset: () => fields.clear()
  };
  const matchMedia = () => ({ matches: true });
  const window = { N8iVAuditScore: scoreAudit, matchMedia, scrollTo() {} };
  if (tracker) window.n8iv = (...args) => calls.push(structuredClone(args));
  const document = {
    querySelector(value) {
      if (value === selector) return form;
      if (value === '[data-start-audit]') return { addEventListener() {} };
      if (value === '[data-audit-intro]') return node(value);
      return null;
    },
    querySelectorAll: () => [],
    getElementById: id => id.endsWith('status') ? status : null
  };
  vm.runInNewContext(read(isAudit ? 'js/self-audit.js' : 'js/main.js'), {
    document, window, matchMedia, location: { pathname: '/', search: '?start=1' }, URLSearchParams,
    FormData: class { constructor() { return new Map(fields); } },
    fetch: async () => ({ ok: httpOK, json: async () => result }),
    console: { error() {} }
  });
  if (isAudit) {
    for (let i = 0; i < 5; i++) listeners.click({ target: { closest: value => value === '[data-next]' } });
  }
  return {
    calls, status: isAudit ? node('[data-followup-message]') : status,
    submit: () => listeners.submit({ preventDefault() {} })
  };
}

for (const form of forms) {
  test(form.name + ' identifies then records a lead only after success', async () => {
    const success = formFixture(form);
    assert.deepEqual(success.calls, []);
    await success.submit();
    assert.match(success.status.textContent, form.success);
    assert.deepEqual(success.calls, [['identify', email], ['lead', { form: form.name }]]);

    const failure = formFixture(form, { httpOK: false });
    await failure.submit();
    assert.deepEqual(failure.calls, []);
    if (form.name !== 'insights_newsletter') {
      const unconfirmed = formFixture(form, { result: {} });
      await unconfirmed.submit();
      assert.deepEqual(unconfirmed.calls, []);
    }
  });

  test(form.name + ' still confirms success without the tracker', async () => {
    const { status, submit } = formFixture(form, { tracker: false });
    await submit();
    assert.match(status.textContent, form.success);
  });
}
