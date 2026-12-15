const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const origin = 'https://www.n8ivpromotions.com';
const config = JSON.parse(read('vercel.json'));
const sitemap = Array.from(read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1]);

test('public HTML has one canonical destination and the sitemap lists each indexable page once', () => {
  const publicUrls = [];
  for (const directory of ['.', 'blog']) {
    for (const file of fs.readdirSync(path.join(root, directory)).filter(name => name.endsWith('.html'))) {
      const filename = path.join(directory, file);
      const head = read(filename).match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)[1];
      // Without JavaScript, a tracking image in the head can push the canonical into the body.
      assert.doesNotMatch(head, /<(?:img|iframe|div|p)\b/i, filename);
      const canonicals = Array.from(head.matchAll(/<link\s+rel="canonical"\s+href="([^"]+)"/gi), match => match[1]);
      const blocked = /<meta\s+name="(?:robots|googlebot|bingbot)"\s+content="[^"]*\b(?:noindex|none)\b/i.test(head);
      if (file === '404.html') {
        assert.ok(blocked, filename);
        assert.deepEqual(canonicals, [], filename);
        continue;
      }

      const slug = file.slice(0, -5);
      const route = directory === 'blog' ? '/insights/' + slug : slug === 'index' ? '/' : '/' + slug;
      const redirect = config.redirects.find(rule => rule.source === route);
      assert.deepEqual(canonicals, [origin + (redirect?.destination ?? route)], filename);
      if (redirect) {
        assert.ok(redirect.permanent || [301, 308].includes(redirect.statusCode), route);
        continue;
      }
      assert.ok(!blocked, filename);
      if (directory === 'blog') {
        assert.ok(config.rewrites.some(rule => rule.source === route && rule.destination === '/blog/' + slug), route);
      }
      publicUrls.push(canonicals[0]);
    }
  }
  assert.deepEqual([...sitemap].sort(), publicUrls.sort());
});

test('robots advertises the production sitemap and the text guide links directly to current resources', () => {
  const robots = read('robots.txt');
  assert.match(robots, /^User-agent:\s*\*\s*$/im);
  assert.doesNotMatch(robots, /^Disallow:\s*\/\s*$/im);
  assert.deepEqual(Array.from(robots.matchAll(/^Sitemap:\s*(\S+)/gim), match => match[1]), [origin + '/sitemap.xml']);
  for (const match of read('llms.txt').matchAll(/\]\((https?:\/\/[^)]+)\)/g)) {
    const url = new URL(match[1]);
    if (url.origin !== origin) continue;
    if (url.pathname.endsWith('.txt')) assert.ok(fs.existsSync(path.join(root, url.pathname)), match[1]);
    else assert.ok(sitemap.includes(url.href), match[1]);
  }
});
