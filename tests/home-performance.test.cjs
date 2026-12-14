const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

test('the homepage puts its booking action before one lightweight, readable Receipt', () => {
  const root = join(__dirname, '..');
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  const hero = html.match(/<section class="conversion-home-hero[^"]*"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  assert.ok(hero, 'The homepage has a hero');
  assert.equal((hero.match(/<figure\b/g) || []).length, 1, 'The Receipt is the single featured visual');
  assert.doesNotMatch(hero, /<(?:img|picture|video|canvas)\b/i, 'Decorative media must not compete with the Receipt or add a hero download');
  const action = hero.indexOf('data-location="home_hero"');
  const receipt = hero.indexOf('class="conversion-receipt"');
  assert.ok(action > 0 && action < receipt, 'The booking action precedes the Receipt on narrow screens');
  assert.match(hero, /href="\/book"[^>]*>Request a Fit Review<\/a>/);
  assert.match(hero, /Illustrative sample, not client data\./);
  for (const figure of ['$18,400', '$41,250', '$36,800', '$4,450']) assert.ok(hero.includes(figure));
  assert.doesNotMatch(hero, /aria-hidden="true"/i, 'The sample report remains available to screen readers');
  assert.match(html, /rel="preload" href="\/assets\/clarity\/inter-latin\.woff2" as="font"/);
});
