const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const read = path => readFileSync(join(__dirname, '..', path), 'utf8');
const html = read('index.html');
const script = read('js/conversion.js');

class Control {
  constructor(id, attributes = {}) {
    this.id = id;
    this.attributes = attributes;
    this.handlers = {};
  }

  getAttribute(key) { return this.attributes[key]; }
  setAttribute(key, value) { this.attributes[key] = value; }
  addEventListener(type, callback) { this.handlers[type] = callback; }
  focus() { this.focused = true; }
  key(key) {
    let prevented = false;
    this.handlers.keydown({ key, preventDefault() { prevented = true; } });
    return prevented;
  }
}

function receiptFixture({ missingPanel = false } = {}) {
  const tabs = ['summary', 'evidence'].map(name =>
    new Control(`receipt-${name}-tab`, { 'aria-controls': `receipt-${name}` }));
  const panels = ['summary', 'evidence'].map(name => new Control(`receipt-${name}`));
  const tabList = new Control();
  const frameClasses = new Set();
  tabList.hidden = true;
  tabList.querySelectorAll = () => tabs;
  tabList.closest = () => ({ classList: frameClasses });
  const receipt = {
    contains: panel => panels.includes(panel),
    querySelector: selector => selector === '[data-receipt-tabs]' ? tabList : null
  };
  const events = [];
  const document = {
    querySelector: selector => selector === '[data-receipt-preview]' ? receipt : null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    getElementById: id => panels.find((panel, i) => panel.id === id && !(missingPanel && i === 1))
  };
  vm.runInNewContext(script, {
    document, URL, URLSearchParams,
    window: { location: new URL('https://www.n8ivpromotions.com/'), va: (...args) => events.push(args) },
    sessionStorage: { getItem: () => null }
  });
  return { tabs, panels, tabList, frameClasses, events };
}

test('receipt content is readable without scripts and the Fit Review remains primary', () => {
  assert.match(html, /href="#receipt-preview">Explore the sample receipt/);
  assert.match(html, /href="\/book" data-location="home_hero">Request a free Fit Review/);
  assert.match(html, /data-receipt-tabs hidden/);
  const preview = html.match(/<section[^>]* data-receipt-preview>([\s\S]*?)<\/section>/)?.[1];
  assert.ok(preview, 'Receipt section exists on homepage');
  assert.match(preview, /October · Illustrative sample, not client data/);
  assert.match(preview, /id="receipt-summary">/);
  assert.match(preview, /id="receipt-evidence">/);
  assert.match(preview, /Source unresolved[\s\S]*out of Meta’s total/);
  assert.match(preview, /not that the ad caused the sale/);
  const reviewed = preview.match(/\$([\d,]+) in payments reviewed/);
  const linked = preview.match(/<dt>Linked to Meta<\/dt><dd>\$([\d,]+)/);
  const unresolved = preview.match(/<dt>Still unresolved<\/dt><dd>\$([\d,]+)/);
  assert.ok(reviewed && linked && unresolved);
  const amount = match => Number(match[1].replaceAll(',', ''));
  assert.equal(amount(reviewed), amount(linked) + amount(unresolved));
});

test('receipt pointer and keyboard controls select one labelled panel without tracking it', () => {
  const { tabs: [summary, evidence], panels: [summaryPanel, evidencePanel], tabList, frameClasses, events } = receiptFixture();
  assert.equal(tabList.hidden, false);
  assert.equal(tabList.getAttribute('role'), 'tablist');
  assert.ok(frameClasses.has('is-enhanced'));
  const selected = (active, inactive, visible, hidden) => {
    assert.equal(active.getAttribute('aria-selected'), 'true');
    assert.equal(active.tabIndex, 0);
    assert.equal(inactive.getAttribute('aria-selected'), 'false');
    assert.equal(inactive.tabIndex, -1);
    assert.equal(visible.hidden, false);
    assert.equal(hidden.hidden, true);
    assert.equal(visible.getAttribute('role'), 'tabpanel');
    assert.equal(active.getAttribute('aria-controls'), visible.id);
    assert.equal(visible.getAttribute('aria-labelledby'), active.id);
  };
  selected(summary, evidence, summaryPanel, evidencePanel);
  evidence.handlers.click();
  selected(evidence, summary, evidencePanel, summaryPanel);
  assert.equal(evidence.key('ArrowRight'), true);
  assert.equal(summary.focused, true);
  selected(summary, evidence, summaryPanel, evidencePanel);
  assert.equal(summary.key('End'), true);
  assert.equal(evidence.focused, true);
  selected(evidence, summary, evidencePanel, summaryPanel);
  assert.equal(evidence.key('Home'), true);
  selected(summary, evidence, summaryPanel, evidencePanel);
  assert.equal(summary.key('Tab'), false);
  assert.deepEqual(events, []);
});

test('an incomplete receipt demo leaves content visible rather than exposing dead tabs', () => {
  const { panels, tabList } = receiptFixture({ missingPanel: true });
  assert.equal(tabList.hidden, true);
  assert.ok(panels.every(panel => !panel.hidden));
});
