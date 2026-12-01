const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

test('hero supplies lightweight responsive WebP posters without dropping the eager fallback', () => {
  const root = join(__dirname, '..');
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  const picture = html.match(/<div class="conversion-home-art"[^>]*>\s*<picture>([\s\S]*?)<\/picture>/)?.[1];
  assert.ok(picture);
  assert.match(picture, /<source type="image\/webp"/);
  const fallback = picture.match(/<img\b[^>]+>/)?.[0];
  assert.ok(fallback);
  for (const value of ['scene-01-mobile-poster.png', 'loading="eager"', 'fetchpriority="high"', 'width="1280"', 'height="720"']) {
    assert.ok(fallback.includes(value), value);
  }
  for (const [width, maxBytes] of [[480, 4096], [768, 8192], [1280, 16384]]) {
    const asset = `hero-poster-${width}.webp`;
    assert.ok(picture.includes(`/assets/world/${asset} ${width}w`));
    const body = readFileSync(join(root, 'assets/world', asset));
    assert.ok(body.length <= maxBytes, `${asset}: ${body.length} bytes`);
    assert.equal(body.subarray(0, 4).toString(), 'RIFF');
    assert.equal(body.subarray(8, 12).toString(), 'WEBP');
  }
});
