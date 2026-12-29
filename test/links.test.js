import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeUrl, selectLinks, slugify } from '../src/links.js';

test('normalizeUrl drops fragments and tracking parameters but keeps real ones', () => {
  assert.equal(normalizeUrl('https://a.com/p?id=1&utm_source=x&gclid=y#top'), 'https://a.com/p?id=1');
});

test('normalizeUrl resolves relative URLs and rejects non-http schemes', () => {
  assert.equal(normalizeUrl('/x', 'https://a.com/y'), 'https://a.com/x');
  for (const url of ['javascript:void(0)', 'mailto:a@b.c', 'file:///etc/passwd', 'not a url']) {
    assert.equal(normalizeUrl(url), null);
  }
});

const links = [
  { url: 'https://www.a.com/dp/1', text: 'One' },
  { url: 'https://a.com/dp/1#reviews', text: 'One again' },
  { url: 'https://a.com/help', text: 'Help' },
  { url: 'https://b.com/dp/2', text: 'Two' },
];

test('selectLinks stays on the same site by default and ignores www', () => {
  const urls = selectLinks(links, { from: 'https://a.com/' }).map((l) => l.url);
  assert.deepEqual(urls, ['https://www.a.com/dp/1', 'https://a.com/dp/1', 'https://a.com/help']);
});

test('selectLinks can cross sites and filter by URL or text', () => {
  const pick = (match) =>
    selectLinks(links, { from: 'https://a.com/', allSites: true, match }).map((l) => l.url);
  assert.ok(pick(/\/dp\//).includes('https://b.com/dp/2'));
  assert.deepEqual(pick(/^help$/i), ['https://a.com/help']);
});

test('selectLinks removes duplicates after normalization', () => {
  const dup = [{ url: 'https://a.com/1#a', text: '' }, { url: 'https://a.com/1#b', text: '' }];
  assert.equal(selectLinks(dup, { from: 'https://a.com/' }).length, 1);
});

test('slugify produces a safe bounded file name', () => {
  assert.equal(slugify('https://www.a.com/Foo/../Bar?x=1'), 'a-com-bar-x-1');
  assert.ok(slugify('https://a.com/' + 'x'.repeat(300)).length <= 80);
});
