'use strict';
// Offline checks for the public article graph. Intentionally do not fetch user
// content or submit anything to analytics or an indexing service.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const host = 'https://misefits.kokokikaku.com';
const jp = '/layout-classroom.html';
const en = '/en/office-classroom-desk-spacing.html';
const pages = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
const html = route => read(route.slice(1) + (route.endsWith('/') ? 'index.html' : ''));
function alternatives(text) {
  return Object.fromEntries([...text.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map(m => [m[1], m[2]]));
}
function schema(text) {
  return [...text.matchAll(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/g)]
    .flatMap(m => { const data = JSON.parse(m[1]); return data['@graph'] || [data]; });
}

test('the sitemap contains canonical public pages only, with complete metadata', () => {
  assert.equal(new Set(pages).size, pages.length);
  assert.ok(pages.includes(host + en));
  assert.match(read('robots.txt'), /Sitemap: https:\/\/misefits\.kokokikaku\.com\/sitemap\.xml/);
  for (const url of pages) {
    const { origin, pathname } = new URL(url);
    assert.equal(origin, host);
    assert.equal(url, origin + pathname);
    assert.doesNotMatch(pathname, /(?:404|pro-unlock|\/index)\.html|\/(?:functions|mobile|scripts)\//);
    const source = html(pathname);
    assert.equal([...source.matchAll(/<link rel="canonical"/g)].length, 1, url);
    assert.ok(source.includes('<link rel="canonical" href="' + url + '">'), url);
    assert.doesNotMatch(source, /<meta name="robots" content="[^"]*(?:noindex|nosnippet)/);
    assert.match(source, /<title>[^<]+<\/title>/);
    assert.match(source, /<meta name="description" content="[^"]+"/);
    schema(source);
  }
  for (const route of ['/pro-unlock.html', '/en/pro-unlock.html', '/404.html']) {
    assert.match(html(route), /name="robots" content="noindex/);
  }
});

test('localized alternatives are reciprocal, self-referencing and findable without JavaScript', () => {
  for (const url of pages) {
    const source = html(new URL(url).pathname);
    const map = alternatives(source);
    if (Object.keys(map).length === 0) continue;
    const lang = source.match(/<html lang="([^"]+)"/)[1];
    assert.equal(map[lang], url);
    for (const alt of Object.values(map)) {
      assert.ok(pages.includes(alt), alt);
      assert.deepEqual(alternatives(html(new URL(alt).pathname)), map, url);
    }
  }
  assert.deepEqual(alternatives(html(en)), { ja:host + jp, en:host + en, 'x-default':host + en });
  for (const route of ['/en/', '/guide.html', jp, '/en/fixture-sizes.html']) {
    const body = html(route).split('<body')[1].split('<!-- koko-ask-chatgpt -->')[0];
    assert.ok([...body.matchAll(/<a [^>]*?href="([^"]+)"/g)].some(m => new URL(m[1], host + route).href === host + en), route);
  }
});

test('English guide schema, examples, headings and FAQ answers match the visible article', () => {
  const source = html(en);
  const [article, faq, breadcrumbs] = schema(source);
  assert.equal(article.mainEntityOfPage, host + en);
  assert.equal(article.inLanguage, 'en');
  assert.ok(source.includes('<h1>' + article.headline + '</h1>'));
  assert.equal(breadcrumbs.itemListElement.at(-1).item, host + en);
  assert.equal(faq.mainEntity.length, 3);
  for (const question of faq.mainEntity) {
    assert.ok(source.includes('<summary>' + question.name + '</summary><p>' + question.acceptedAnswer.text + '</p>'));
  }
  assert.ok(source.includes('href="../layout-classroom.html"'));
  assert.ok(source.includes('href="../?lang=en"'));
  assert.ok(source.includes('class="koko-brand"'));
  assert.doesNotMatch(source, /a8\.net|data-ad=|ads\.js/);
  assert.ok(source.includes('misefitsAnalyticsOptOut') && source.includes('globalPrivacyControl'));
  for (const m of source.matchAll(/<a [^>]*?href="([^"]+)"/g)) {
    const url = new URL(m[1], host + en);
    if (url.origin !== host) continue;
    assert.ok(pages.includes(host + url.pathname), url.href);
    if (url.hash) assert.ok(html(url.pathname).includes('id="' + url.hash.slice(1) + '"'), url.href);
  }
});

test('both catalogues distinguish fixtures, Pro parts and the three drawing tools', () => {
  execFileSync(process.execPath, ['scripts/build-ja-fixture-sizes.cjs', '--check'], {cwd:root});
  const ja = html('/fixture-sizes.html');
  const english = html('/en/fixture-sizes.html');
  const rows = text => [...text.matchAll(/<tr><td>([^<]+)(?:<span class="pro-tag">PRO<\/span>)?<\/td><td class="num">([^<]+)<\/td>/gi)];
  const jaRows = rows(ja);
  const enRows = rows(english);
  assert.ok(jaRows.length > 0);
  assert.equal(enRows.length, jaRows.length + 3);
  const pro = jaRows.filter(m => m[0].includes('pro-tag')).length;
  assert.ok(ja.includes('無料' + (jaRows.length - pro) + '点／Pro' + pro + '点'));
  assert.ok(english.includes((jaRows.length - pro) + ' free fixtures and ' + pro + ' Pro fixtures'));
  assert.ok(english.includes('The ' + enRows.length + ' entries below also include 3 drawing tools'));
  assert.ok(html('/en/').includes(jaRows.length + ' fixtures across Free and Pro'));
  for (const [i, m] of jaRows.entries()) {
    assert.equal(enRows[i][2],m[2],m[1]);
    assert.equal(enRows[i][0].includes('pro-tag'),m[0].includes('pro-tag'),m[1]);
  }
  const guideRows = [...html(en).matchAll(/<th scope="row">([^<]+)(?:<span class="pro-tag">Pro<\/span>)?<\/th><td class="num">([^<]+)<\/td>/g)];
  assert.equal(guideRows.length, 7);
  for (const row of guideRows) {
    const model = enRows.find(m => m[1].trim() === row[1].trim());
    assert.ok(model, row[1]);
    assert.equal(row[2], model[2]);
    assert.equal(row[0].includes('pro-tag'), model[0].includes('pro-tag'));
  }
  for (const item of ['Desk (1 person)', 'Seminar table']) {
    const depth = Number(enRows.find(m => m[1] === item)[2].split(' × ')[1]);
    assert.ok(html(en).includes('<span>' + depth + ' mm</span><span>' + (1500 - depth).toLocaleString('en-US') + ' mm gap</span>'));
  }
});
