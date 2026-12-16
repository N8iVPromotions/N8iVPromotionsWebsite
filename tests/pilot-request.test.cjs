const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const pilot = read('pilot.html');

function pixelCalls(autoEvents, optOut) {
  const window = {};
  const document = {
    currentScript: { dataset: autoEvents ? { autoEvents } : {} },
    createElement: () => ({}),
    getElementsByTagName: () => [{ parentNode: { insertBefore() {} } }]
  };
  const context = vm.createContext({ window, document, localStorage: { getItem: () => (optOut ? '1' : null) } });
  // The snippet calls the bare global that browsers expose from window.fbq.
  Object.defineProperty(context, 'fbq', { get: () => window.fbq });
  vm.runInContext(read('js/meta-pixel.js'), context);
  return Array.from(window.fbq.queue, args => Array.from(args));
}
const init = ['init', '1752381592484843'];
const autoOff = ['set', 'autoConfig', false, '1752381592484843'];

test('pilot turns off Meta automatic events before init and keeps the page view', () => {
  assert.deepEqual(pixelCalls('off'), [autoOff, init, ['track', 'PageView']]);
  assert.deepEqual(pixelCalls('off', true), [['consent', 'revoke'], autoOff, init, ['track', 'PageView']]);
});

test('every other page keeps its existing Meta behavior', () => {
  assert.deepEqual(pixelCalls(), [init, ['track', 'PageView']]);
  const tags = fs.readdirSync(root).filter(name => name.endsWith('.html'))
    .filter(name => /meta-pixel\.js"[^>]*data-auto-events="off"/.test(read(name)));
  assert.deepEqual(tags, ['pilot.html']);
});

test('the request form is optional, collapsed and placed after both booking actions in the page', () => {
  const section = pilot.match(/<section class="pilot-request"[\s\S]*?<\/section>/)?.[0];
  assert.ok(section);
  assert.match(section, /^<section[^>]*\bhidden\b/);
  assert.match(section, /<details>/);
  assert.match(section, /This is optional/);
  assert.ok(pilot.indexOf('data-location="pilot_hero"') < pilot.indexOf(section));
  assert.equal((pilot.match(/href="\/book" data-location="pilot_(?:hero|sticky)"/g) || []).length, 2);
  const names = Array.from(section.matchAll(/<input\b[^>]*\bname="([^"]+)"/g), m => m[1]);
  assert.deepEqual(names, ['firstName', 'email', 'company', 'website', 'sourcePage']);
  for (const name of ['firstName', 'email', 'company']) {
    assert.match(section, new RegExp(`<label for="${name}">`));
    assert.match(section, new RegExp(`id="${name}"[^>]*required`));
  }
});

test('the human check is absent until the form opens, then loads once', () => {
  assert.doesNotMatch(pilot, /challenges\.cloudflare\.com/);
  const added = [], store = new Map();
  let toggle;
  const details = { open: false, addEventListener: (_, handler) => { toggle = handler; } };
  const section = { hidden: true, querySelector: () => details };
  vm.runInNewContext(read('js/pilot-request.js'), {
    document: { querySelector: () => section, createElement: () => ({}), head: { appendChild: node => added.push(node.src) } },
    sessionStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) }
  });
  assert.equal(section.hidden, false);
  assert.equal(details.open, false);
  assert.equal(added.length, 0);
  for (const open of [true, false, true]) { details.open = open; toggle(); }
  assert.deepEqual(added, ['https://challenges.cloudflare.com/turnstile/v0/api.js']);
});
