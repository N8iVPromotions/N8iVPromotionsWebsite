const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const hero = html.match(/<section\b(?=[^>]*\bclass="[^"]*\bconversion-home-hero\b)[^>]*>([\s\S]*?)<\/section>/);
const attribute = (markup, name) => markup.match(new RegExp(`\\b${name}="([^"]*)"`, 'i'))?.[1];

// Read dimensions from the encoded WebP so the filename and HTML cannot hide a stretched source.
const webpDimensions = body => {
  for (let offset = 12; offset + 8 <= body.length;) {
    const type = body.toString('ascii', offset, offset + 4);
    const size = body.readUInt32LE(offset + 4);
    const start = offset + 8;
    assert.ok(start + size <= body.length, 'WebP chunk is complete');
    if (type === 'VP8X' && size >= 10) {
      return [body.readUIntLE(start + 4, 3) + 1, body.readUIntLE(start + 7, 3) + 1];
    }
    if (type === 'VP8 ' && size >= 10) {
      assert.equal(body.toString('hex', start + 3, start + 6), '9d012a', 'WebP contains a valid key frame');
      return [body.readUInt16LE(start + 6) & 0x3fff, body.readUInt16LE(start + 8) & 0x3fff];
    }
    if (type === 'VP8L' && size >= 5) {
      assert.equal(body[start], 0x2f, 'WebP contains a valid lossless frame');
      const dimensions = body.readUInt32LE(start + 1);
      return [(dimensions & 0x3fff) + 1, ((dimensions >>> 14) & 0x3fff) + 1];
    }
    offset = start + size + (size % 2);
  }
  assert.fail('WebP has no encoded image dimensions');
};

test('the sole hero portrait uses optimized responsive assets with loading priority and reserved dimensions', () => {
  assert.ok(hero, 'The homepage has a hero');
  const images = Array.from(hero[1].matchAll(/<img\b[^>]*>/gi), m => m[0]);
  assert.equal(images.length, 1, 'The supplied portrait is the only hero image');
  assert.doesNotMatch(hero[1], /<(?:video|canvas)\b/i);
  const image = images[0];
  assert.match(attribute(image, 'src') || '', /^\/assets\/images\/home-portrait-(?:480|800|1200|1600|1920)\.webp$/);
  assert.equal(attribute(image, 'loading'), 'eager');
  assert.equal(attribute(image, 'fetchpriority'), 'high');
  const intrinsicWidth = Number(attribute(image, 'width'));
  const intrinsicHeight = Number(attribute(image, 'height'));
  assert.ok(intrinsicWidth > 0 && intrinsicHeight > 0, 'Intrinsic dimensions reserve image space');
  assert.ok(Math.abs(intrinsicHeight - intrinsicWidth * 2 / 3) <= 1, 'HTML preserves the supplied landscape 3:2 proportions');
  assert.ok(attribute(image, 'alt')?.trim(), 'The portrait has meaningful alternative text');
  const responsiveImages = Array.from(hero[1].matchAll(/<(?:source|img)\b[^>]*>/gi), m => m[0]);
  const candidates = responsiveImages.flatMap(markup => (attribute(markup, 'srcset') || '').split(',').map(candidate => candidate.trim()));
  assert.ok(responsiveImages.some(markup => attribute(markup, 'sizes')?.trim()), 'Responsive sizes let phones request the appropriate portrait');
  for (const [width, maxBytes] of [[480, 65536], [800, 131072], [1200, 245760], [1600, 393216], [1920, 196608]]) {
    const asset = `/assets/images/home-portrait-${width}.webp`;
    assert.ok(candidates.includes(`${asset} ${width}w`), `${width}px candidate is available in srcset`);
    const body = readFileSync(join(root, asset.slice(1)));
    assert.equal(body.subarray(0, 4).toString(), 'RIFF', `${asset} is a WebP file`);
    assert.equal(body.subarray(8, 12).toString(), 'WEBP', `${asset} is a WebP file`);
    const [encodedWidth, encodedHeight] = webpDimensions(body);
    assert.equal(encodedWidth, width, `${asset} encodes its declared candidate width`);
    assert.ok(Math.abs(encodedHeight - encodedWidth * 2 / 3) <= 1, `${asset} preserves 3:2 proportions within one pixel of rounding`);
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
  assert.match(hero[1], /<h1 id="home-title">Revenue Deserves A Receipt<\/h1>/);
  assert.match(hero[1], /We help agencies match Meta ads to HubSpot deals and Stripe payments/);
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


test('the supplied image remains uncropped at every CSS breakpoint', () => {
  const css = readFileSync(join(root, 'css/conversion.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const photoRules = Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
    .filter(([, selectors]) => /\.conversion-hero-portrait\b/.test(selectors));
  const fitValues = photoRules.flatMap(([, , declarations]) =>
    Array.from(declarations.matchAll(/\bobject-fit\s*:\s*([a-z-]+)/gi), match => match[1].toLowerCase()));
  assert.ok(fitValues.includes('contain'), 'The full image fits inside its frame');
  assert.ok(fitValues.every(value => value === 'contain'), 'Photo rules, including mobile overrides, must not crop the supplied image');
});
