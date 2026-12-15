const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const pilot = read('pilot.html');
const homepage = read('index.html');
const booking = read('book.html');
const routes = JSON.parse(read('vercel.json'));

test('paid visitors see the price and booking action before the receipt', () => {
  assert.match(pilot, /Bring one client’s budget question\./);
  assert.doesNotMatch(pilot, /noindex/i);
  const firstBook = pilot.indexOf('href="/book"');
  assert.ok(firstBook > pilot.indexOf('$750'));
  assert.ok(pilot.indexOf('$750') > 0);
  assert.ok(firstBook < pilot.indexOf('$18,400'));
  const header = pilot.match(/<header\b[^>]*>([\s\S]*?)<\/header>/i);
  assert.ok(header, 'The pilot has a logo header');
  assert.doesNotMatch(header[1], /<nav\b|<a\b/i);
  assert.doesNotMatch(pilot, /href="\/revenue-self-audit"/i);
  const footer = pilot.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/i);
  assert.ok(footer, 'The pilot has a legal footer');
  assert.deepEqual(Array.from(footer[1].matchAll(/href="([^"]+)"/g), m => m[1]), ['/privacy', '/terms']);
  assert.match(pilot, /data-location="pilot_sticky"/);
  for (const page of [homepage, pilot]) {
    const actions = Array.from(page.matchAll(/<a\b[^>]*class="[^"]*\bconversion-button\b[^"]*"[^>]*href="\/book"[^>]*>([\s\S]*?)<\/a>/g), m => m[1].trim());
    assert.ok(actions.length > 0);
    assert.ok(actions.every(label => label === 'Request a Fit Review'), 'All primary booking actions use the same label');
  }
});

test('both receipts clearly identify the illustrative data and optional quote', () => {
  for (const page of [homepage, pilot]) {
    assert.match(page, /Illustrative sample, not client data\./i);
    for (const figure of ['$18,400', '$41,250', '$36,800', '$4,450']) assert.ok(page.includes(figure));
    assert.match(page, /data-fit-quote/);
    assert.doesNotMatch(page, /\[TODO: real client quote\]/);
    assert.doesNotMatch(page, /\[TODO: X\]|Proven return/i);
    assert.match(page, /Payments linked to Meta/);
    assert.match(page, /Payments still unresolved/);
    const receipt = page.match(/<figure\b(?=[^>]*class="[^"]*conversion-receipt)[^>]*>([\s\S]*?)<\/figure>/)?.[1];
    assert.ok(receipt);
    assert.match(receipt, /<img\b[^>]*src="\/assets\/logos\/official\/stripe\.svg"[^>]*alt="Stripe"[^>]*> payments reviewed/i);
    const nextStep = receipt.match(/<p class="conversion-receipt-next">([\s\S]*?)<\/p>/)?.[1];
    assert.ok(nextStep, 'The sample includes a next step');
    assert.match(nextStep, /Next step/);
    assert.match(nextStep, /\$4,450/);
    assert.match(nextStep, /missing deal links/);
  }
});

test('the three primary routes use the booking destination and sentence punctuation', () => {
  for (const page of [homepage, pilot, booking]) {
    assert.match(page, /<main\b[^>]*\bid="main"/);
    assert.doesNotMatch(page, /href="\/contact(?:[?#"]|\.html)/);
    const visible = page.replace(/<!--[\s\S]*?-->|<[^>]+>/g, ' ');
    assert.doesNotMatch(visible, /[—–]|&(?:mdash|ndash|#(?:8211|8212));/i);
  }
  assert.match(booking, /Request a free agency Fit Review/);
  assert.match(booking, /Email Zajen to request a time/);
  assert.match(homepage, /We help agencies match Meta ads to HubSpot deals and Stripe payments/);
  assert.match(pilot, /the \$750 pilot fee is credited to your first month/);
});

test('booking copy stays consistent across landing pages and their old entry points', () => {
  for (const file of ['index.html', 'book.html', 'pilot.html', 'start.html', 'services.html', 'about.html', 'case-studies.html', 'contact.html', 'b2b-attribution-pilot.html']) {
    assert.doesNotMatch(read(file), /no[\s-]+sales[\s-]+call|no call (?:is )?(?:required|needed)/i, file);
  }
});

test('legacy routes use HTTP 301 and only indexable pages appear in the sitemap', () => {
  for (const [source, destination] of Object.entries({
    '/b2b-attribution-pilot': '/pilot', '/services': '/', '/use-cases': '/',
    '/about': '/', '/contact': '/book', '/blog/:slug': '/insights/:slug'
  })) {
    assert.ok(routes.redirects.some(r => r.source === source && r.destination === destination && r.statusCode === 301), source);
  }
  const locations = Array.from(read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g), m => new URL(m[1]).pathname);
  for (const route of ['/', '/pilot', '/book']) assert.ok(locations.includes(route));
  assert.match(homepage, /href="\/pilot"/);
  assert.match(homepage, /id="receipt"/);
  assert.ok(locations.includes('/revenue-self-audit'));
  for (const old of ['/services', '/use-cases', '/about', '/contact', '/b2b-attribution-pilot']) {
    assert.ok(!locations.includes(old), old);
  }
});

test('the self-audit is optional and shown only in the home footer', () => {
  const main = homepage.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const footer = homepage.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/i);
  assert.ok(main && footer);
  assert.match(main[1], /href="\/book"\s+data-location="home_hero"/);
  assert.doesNotMatch(main[1], /href="\/revenue-self-audit"/);
  assert.match(footer[1], /href="\/revenue-self-audit"\s+data-location="home_footer"/);
  assert.doesNotMatch(booking, /href="\/revenue-self-audit"/);
  assert.match(booking, /No questionnaire or data upload/);
});

test('the Fit Review links directly to the verified calendar without embedding it', () => {
  assert.match(booking, /href="https:\/\/meetings-na2\.hubspot\.com\/zajen\/agency-fit-review" data-meetings-direct[^>]*>Request a Fit Review<\/a>/);
  assert.match(booking, /Your Fit Review is booked only when HubSpot confirms it/);
  assert.match(booking, /referrerpolicy="no-referrer"/);
  assert.doesNotMatch(booking, /calendar\.app\.google|Select 30 mins/i);
  assert.doesNotMatch(booking, /<iframe|data-meetings-embed|MeetingsEmbedCode/i);
  assert.doesNotMatch(read('js/conversion.js'), /MeetingsEmbedCode|meetingBookSucceeded|generate_lead|call_booked/);
  assert.match(booking, /mailto:/);
});

test('the calendar handoff carries only UTM tags to HubSpot and counts a click, not a booking', () => {
  const vm = require('node:vm');
  const url = 'https://meetings-na2.hubspot.com/zajen/agency-fit-review';
  class Link {
    href = url;
    matches(selector) { return selector === '[data-meetings-direct]'; }
    closest() { return this; }
    getAttribute() { return this.href; }
    setAttribute(name, value) { if (name === 'href') this.href = value; }
  }
  const link = new Link();
  const location = new URL('https://www.n8ivpromotions.com/book?utm_source=qa&utm_campaign=agency&gclid=test&_vercel_probe=test&email=test');
  const events = [];
  const handlers = {};
  vm.runInNewContext(read('js/conversion.js'), {
    URL, URLSearchParams, Element: Link,
    window: { location, va: (...args) => events.push(args) },
    sessionStorage: { setItem() {} },
    document: {
      querySelectorAll: selector => selector === 'a[href]' ? [link] : [],
      querySelector: selector => selector === '[data-meetings-direct]' ? link : null,
      getElementById: () => null,
      addEventListener: (name, handler) => { handlers[name] = handler; }
    }
  });
  const handoff = new URL(link.href);
  assert.equal(handoff.origin + handoff.pathname, url);
  assert.equal(handoff.searchParams.get('utm_source'), 'qa');
  assert.equal(handoff.searchParams.get('utm_campaign'), 'agency');
  assert.deepEqual([...handoff.searchParams.keys()].sort(), ['utm_campaign', 'utm_source']);
  assert.equal(events.length, 0);
  handlers.click({ target: link });
  assert.equal(JSON.stringify(events), JSON.stringify([['event', { name: 'cta_click', data: { location: 'book_calendar' } }]]));
});


test('call summaries and paid Receipt delivery have distinct, consistent terms', () => {
  for (const page of [homepage, pilot, booking]) {
    assert.match(page, /free 30-minute (?:call|Fit Review)/i);
    assert.match(page, /Fit Summary within 48 hours after the call/);
    assert.match(page, /we agree on (?:a delivery date|Receipt delivery) after checking the records/i);
    assert.match(page, /\$750/);
    assert.match(page, /(?:payment is due after (?:you sign|signing)|pay after signing the written scope)/i);
    assert.doesNotMatch(page, /(?:Revenue Receipt|report)[^.<>]{0,100}within 48 hours/i);
    assert.doesNotMatch(page, /what is proven|a clear answer|a clear next budget decision/i);
  }
});

test('homepage FAQ structured answers match the visible evidence and commercial terms', () => {
  const scripts = Array.from(homepage.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g), match => JSON.parse(match[1]));
  const schema = scripts.find(item => item['@type'] === 'FAQPage');
  assert.ok(schema);
  const visible = new Map(Array.from(homepage.matchAll(/<details><summary>([^<]+)<\/summary><p>([^<]+)<\/p><\/details>/g), match => [match[1], match[2]]));
  for (const question of schema.mainEntity) {
    assert.equal(question.acceptedAnswer.text, visible.get(question.name), question.name);
  }
});
