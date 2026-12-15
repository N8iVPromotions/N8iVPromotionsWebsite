const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const hero = html.match(/<section\b(?=[^>]*\bclass="[^"]*\bconversion-home-hero\b)[^>]*>([\s\S]*?)<\/section>/);
const attribute = (markup, name) => markup.match(new RegExp(`\\b${name}="([^"]*)"`, 'i'))?.[1];

test('the sole hero portrait uses optimized responsive assets with loading priority and reserved dimensions', () => {
  assert.ok(hero, 'The homepage has a hero');
  const images = Array.from(hero[1].matchAll(/<img\b[^>]*>/gi), m => m[0]);
  assert.equal(images.length, 1, 'The supplied portrait is the only hero image');
  assert.doesNotMatch(hero[1], /<(?:video|canvas)\b/i);
  const image = images[0];
  assert.match(attribute(image, 'src') || '', /^\/assets\/images\/home-portrait-(?:480|800|1200|1600)\.webp$/);
  assert.equal(attribute(image, 'loading'), 'eager');
  assert.equal(attribute(image, 'fetchpriority'), 'high');
  assert.ok(Number(attribute(image, 'width')) > 0 && Number(attribute(image, 'height')) > 0, 'Intrinsic dimensions reserve image space');
  assert.ok(attribute(image, 'alt')?.trim(), 'The portrait has meaningful alternative text');
  const responsiveImages = Array.from(hero[1].matchAll(/<(?:source|img)\b[^>]*>/gi), m => m[0]);
  const candidates = responsiveImages.flatMap(markup => (attribute(markup, 'srcset') || '').split(',').map(candidate => candidate.trim()));
  assert.ok(responsiveImages.some(markup => attribute(markup, 'sizes')?.trim()), 'Responsive sizes let phones request the appropriate portrait');
  for (const [width, maxBytes] of [[480, 65536], [800, 131072], [1200, 245760], [1600, 393216]]) {
    const asset = `/assets/images/home-portrait-${width}.webp`;
    assert.ok(candidates.includes(`${asset} ${width}w`), `${width}px candidate is available in srcset`);
    const body = readFileSync(join(root, asset.slice(1)));
    assert.equal(body.subarray(0, 4).toString(), 'RIFF', `${asset} is a WebP file`);
    assert.equal(body.subarray(8, 12).toString(), 'WEBP', `${asset} is a WebP file`);
    assert.ok(body.length <= maxBytes, `${asset}: ${body.length} bytes exceeds its responsive image budget`);
  }
  const preload = html.match(/<link\b(?=[^>]*\brel="preload")(?=[^>]*\bas="image")[^>]*>/i)?.[0];
  assert.ok(preload, 'The portrait starts loading from the document head');
  assert.equal(attribute(preload, 'imagesrcset'), attribute(image, 'srcset'));
  assert.equal(attribute(preload, 'imagesizes'), attribute(image, 'sizes'));
  assert.match(html, /rel="preload" href="\/assets\/clarity\/inter-latin\.woff2" as="font"/);
});

test('the portrait hero keeps a real booking action and the illustrative Receipt remains below it', () => {
  assert.ok(hero);
  assert.match(hero[1], /<a\b[^>]*href="\/book"[^>]*data-location="home_hero"[^>]*>Request a Fit Review<\/a>/);
  assert.doesNotMatch(hero[1], /\bconversion-receipt\b/, 'The Receipt does not compete with the portrait inside the hero');
  const afterHero = html.slice(hero.index + hero[0].length);
  const receipt = afterHero.match(/<figure\b(?=[^>]*\bclass="[^"]*\bconversion-receipt\b)[^>]*>([\s\S]*?)<\/figure>/);
  assert.ok(receipt, 'The sample Receipt follows the hero');
  assert.equal((html.match(/<figure\b(?=[^>]*\bclass="[^"]*\bconversion-receipt\b)/g) || []).length, 1);
  assert.doesNotMatch(receipt[0], /aria-hidden="true"/i);
  assert.match(receipt[1], /Illustrative sample, not client data\./);
  assert.match(receipt[1], /Payments linked to Meta/);
  assert.match(receipt[1], /Payments still unresolved/);
  for (const figure of ['$18,400', '$41,250', '$36,800', '$4,450']) assert.ok(receipt[1].includes(figure));
});
