const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const main = read('js/main.js');
const newsletterSource = main.slice(main.indexOf('(function initNewsletterForm()'), main.indexOf('// Preserve offer context'));

function newsletterFixture({ result = { ok: true }, statusCode = 200, offline = false, token = 'verified', hold = false, trackingThrows = false } = {}) {
  const fields = new Map([['email', 'test@example.invalid'], ['cf-turnstile-response', token]]);
  const events = {};
  const status = { attributes: {}, setAttribute(name, value) { this.attributes[name] = value; } };
  const button = { innerHTML: 'Subscribe', attributes: {}, setAttribute(name, value) { this.attributes[name] = value; } };
  let requests = 0, resets = 0, conversions = 0, release;
  const form = {
    action: '/api/newsletter', attributes: {},
    querySelector: () => button,
    addEventListener(name, handler) { events[name] = handler; },
    setAttribute(name, value) { this.attributes[name] = value; },
    reportValidity: () => true,
    reset() { resets++; fields.clear(); }
  };
  vm.runInNewContext(newsletterSource, {
    document: { querySelector: () => form, getElementById: () => status },
    window: { turnstile: { reset() {} }, N8iVAttribution: { track() { if (trackingThrows) throw Error('Blocked analytics'); conversions++; } } },
    FormData: class { entries() { return fields.entries(); } },
    fetch: async () => {
      requests++;
      if (hold) await new Promise(resolve => { release = resolve; });
      if (offline) throw Error('Offline');
      return { ok: statusCode < 400, status: statusCode, json: async () => result };
    },
    console: { error() {} }
  });
  return { fields, status, button, form, submit: () => events.submit({ preventDefault() {} }), release: () => release(), counts: () => ({ requests, resets, conversions }) };
}

test('newsletter announces pending, blocks duplicate submit and confirms only accepted subscriptions', async () => {
  const f = newsletterFixture({ hold: true });
  const pending = f.submit();
  assert.equal(f.button.disabled, true);
  assert.equal(f.button.innerHTML, 'Subscribing...');
  assert.equal(f.form.attributes['aria-busy'], 'true');
  assert.equal(f.status.attributes['data-feedback-state'], 'pending');
  await f.submit();
  assert.equal(f.counts().requests, 1);
  f.release(); await pending;
  assert.equal(f.status.attributes['data-feedback-state'], 'success');
  assert.match(f.status.textContent, /You're subscribed/);
  assert.equal(f.button.disabled, false);
  assert.equal(f.form.attributes['aria-busy'], 'false');
  assert.deepEqual(f.counts(), { requests: 1, resets: 1, conversions: 1 });
});

test('newsletter errors and unconfirmed HTTP 200 responses preserve the email for retry', async () => {
  for (const options of [{ offline: true }, { statusCode: 500 }, { result: {} }, { result: { ok: false } }]) {
    const f = newsletterFixture(options); await f.submit();
    assert.equal(f.status.attributes['data-feedback-state'], 'error');
    assert.match(f.status.textContent, /Your email is still here/);
    assert.equal(f.fields.get('email'), 'test@example.invalid');
    assert.equal(f.button.disabled, false);
    assert.equal(f.button.innerHTML, 'Subscribe');
    assert.equal(f.counts().resets, 0);
    assert.equal(f.counts().conversions, 0);
  }
});

test('newsletter waits for human verification and tracking failures do not undo acceptance', async () => {
  const waiting = newsletterFixture({ token: '' }); await waiting.submit();
  assert.equal(waiting.counts().requests, 0);
  assert.match(waiting.status.textContent, /human check/);
  const accepted = newsletterFixture({ trackingThrows: true }); await accepted.submit();
  assert.equal(accepted.status.attributes['data-feedback-state'], 'success');
  assert.equal(accepted.counts().resets, 1);
});

function handoffFixture() {
  const calendarUrl = 'https://meetings-na2.hubspot.com/zajen/agency-fit-review';
  class Link {
    constructor(href, kind) { this.href = href; this.kind = kind; this.textContent = 'Request a Fit Review'; this.attributes = {}; this.focused = false; }
    matches(selector) { return (selector === '[data-meetings-direct]' && this.kind === 'calendar') || (selector === '.conversion-header-cta' && this.kind === 'header'); }
    closest() { return this; }
    getAttribute(name) { return name === 'href' ? this.href : this.attributes[name]; }
    setAttribute(name, value) { if (name === 'href') this.href = value; else this.attributes[name] = value; }
    scrollIntoView() { this.scrolled = true; }
    focus() { this.focused = true; }
  }
  const calendar = new Link(calendarUrl, 'calendar');
  const header = new Link('#fit-review-calendar', 'header');
  const status = { attributes: {}, textContent: '', setAttribute(name, value) { this.attributes[name] = value; } };
  const handlers = {}, windowHandlers = {}, events = [];
  let timer;
  vm.runInNewContext(read('js/conversion.js'), {
    URL, URLSearchParams, Element: Link,
    window: {
      location: new URL('https://www.n8ivpromotions.com/book?utm_source=qa&gclid=private-click'),
      va: (...args) => events.push(args),
      addEventListener(name, handler) { windowHandlers[name] = handler; },
      setTimeout(callback) { timer = callback; return 1; }, clearTimeout() {},
      matchMedia: () => ({ matches: true })
    },
    sessionStorage: { setItem() {} },
    document: {
      querySelectorAll: selector => selector === 'a[href]' ? [calendar, header] : [],
      querySelector: selector => selector === '[data-meetings-direct]' ? calendar : null,
      getElementById: id => id === 'booking-handoff-status' ? status : id === 'fit-review-calendar' ? calendar : null,
      addEventListener(name, handler) { handlers[name] = handler; }
    }
  });
  const click = target => {
    const event = { target, button: 0, prevented: false, preventDefault() { this.prevented = true; } };
    handlers.click(event); return event;
  };
  return { calendar, header, status, events, click, returnToPage: () => windowHandlers.pageshow(), retryNotice: () => timer() };
}

test('book header focuses the real scheduler control without reloading the page', () => {
  const f = handoffFixture();
  const event = f.click(f.header);
  assert.equal(event.prevented, true);
  assert.equal(f.calendar.focused, true);
  assert.equal(f.calendar.scrolled, true);
  assert.equal(f.calendar.textContent, 'Request a Fit Review');
  assert.equal(f.events[0][1].data.location, 'header');
});

test('calendar handoff announces opening and retry guidance without claiming a booking', () => {
  const f = handoffFixture();
  const event = f.click(f.calendar);
  assert.equal(event.prevented, false, 'Keep the native external navigation');
  assert.equal(f.calendar.attributes['aria-busy'], 'true');
  assert.match(f.status.textContent, /Nothing is booked until/);
  assert.equal(new URL(f.calendar.href).searchParams.get('utm_source'), 'qa');
  assert.equal(new URL(f.calendar.href).searchParams.has('gclid'), false);
  f.retryNotice();
  assert.equal(f.calendar.textContent, 'Request a Fit Review');
  assert.equal(f.calendar.attributes['aria-busy'], 'false');
  assert.match(f.status.textContent, /No booking has been confirmed/);
  f.returnToPage();
  assert.equal(f.status.textContent, '');
  assert.equal(f.events.length, 1);
  assert.equal(f.events[0][1].name, 'cta_click');
});
