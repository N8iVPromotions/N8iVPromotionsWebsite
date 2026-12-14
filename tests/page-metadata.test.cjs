const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('each HTML document has a unique title and a single, descriptive search snippet', () => {
  const root = path.resolve(__dirname, '..');
  const titles = new Set();
  const descriptions = new Set();
  for (const directory of ['.', 'blog']) {
    const files = fs.readdirSync(path.join(root, directory)).filter(name => name.endsWith('.html'));
    for (const name of files) {
      const file = path.join(directory, name);
      const source = fs.readFileSync(path.join(root, file), 'utf8');
      const head = source.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] || '';
      const titleTags = Array.from(head.matchAll(/<title\b[^>]*>([^<]+)<\/title>/gi));
      const descriptionTags = (head.match(/<meta\b[^>]*>/gi) || [])
        .filter(tag => /\bname\s*=\s*["']description["']/i.test(tag));
      assert.equal(titleTags.length, 1, file);
      assert.equal(descriptionTags.length, 1, file);
      const title = titleTags[0][1].trim();
      const description = descriptionTags[0].match(/\bcontent\s*=\s*(["'])(.*?)\1/i)?.[2]?.trim();
      assert.ok(title && description, file);
      assert.ok(!titles.has(title), `Duplicate title in ${file}`);
      assert.ok(!descriptions.has(description), `Duplicate description in ${file}`);
      assert.doesNotMatch(title + ' ' + description, /\[TODO|lorem ipsum/i, file);
      titles.add(title);
      descriptions.add(description);
    }
  }
});
