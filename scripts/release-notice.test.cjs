const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .find(([, body]) => body.includes('misefits-web:seen-release:'))[1];

function setup({ values = new Map(), en = false, hidden = false, offscreen = false,
  native = false, fail = '', next = false } = {}) {
  const callbacks = new Map();
  const frames = [];
  const elements = Object.fromEntries(
    ['releaseNotice', 'releaseNoticeLabel', 'releaseNoticeText', 'releaseNoticeDetails', 'releaseNoticeDismiss',
      'releaseLatest', 'releaseLatestLabel', 'releaseLatestTitle', 'releaseLatestDate', 'releaseLatestLink']
      .map(id => [id, {}])
  );
  const notice = elements.releaseNotice;
  const latest = elements.releaseLatest;
  latest.hidden = notice.hidden = true;
  latest.addEventListener = (type, handler) => callbacks.set('latest:' + type, handler);
  latest.getClientRects = () => latest.hidden || !notice.hidden ? [] : [{}];
  latest.focus = () => { document.activeElement = latest; };
  notice.addEventListener = (type, handler) => callbacks.set(type, handler);
  notice.getBoundingClientRect = () => ({ width: 375, height: 90, bottom: 90, top: offscreen ? 900 : 60 });
  elements.releaseNoticeDismiss.addEventListener = (type, handler) => callbacks.set(type, handler);
  const document = {
    documentElement: { lang: en ? 'en' : 'ja' },
    visibilityState: hidden ? 'hidden' : 'visible',
    getElementById: id => elements[id],
    querySelectorAll: () => [],
    addEventListener: (type, handler) => callbacks.set(type, handler)
  };
  vm.runInNewContext(next ? script.replace(/version: '[^']+'/u, "version: 'test-next'") : script, {
    document, window: { innerHeight: 667, MiseFitsNative: { isApp: native } },
    location: { protocol: 'https:' },
    requestAnimationFrame: callback => frames.push(callback),
    localStorage: {
      getItem(key) { if (fail === 'get') throw Error(); return values.get(key); },
      setItem(key, value) { if (fail === 'set') throw Error(); values.set(key, value); }
    }
  });
  const paint = () => { for (const frame of frames.splice(0)) frame(); };
  return { notice, callbacks, values, document, paint, elements };
}

test('first visible opening records version; same version reload skips without pressing dismiss', () => {
  const a = setup();
  assert.equal(a.notice.hidden, true);
  a.paint();
  assert.equal(a.notice.hidden, false);
  assert.deepEqual([...a.values.values()], ['1']);
  const b = setup({ values: a.values, en: true });
  b.paint();
  assert.equal(b.notice.hidden, true);
  assert.equal(a.elements.releaseLatest.getClientRects().length, 0);
  assert.equal(b.elements.releaseLatest.hidden, false);
  a.callbacks.get('click')();
  assert.equal(a.notice.hidden, true);
  assert.equal(a.document.activeElement, a.elements.releaseLatest);
});

test('new version is visible for the same browser; history points to an existing entry', () => {
  const a = setup(); a.paint();
  const b = setup({ values: a.values, next: true, en: true }); b.paint();
  assert.equal(b.notice.hidden, false);
  assert.equal(b.values.size, 2);
  assert.match(b.elements.releaseNoticeText.textContent, /Brazilian Portuguese, Korean, Simplified Chinese and Traditional Chinese/);
  const [, anchor] = b.elements.releaseNoticeDetails.href.split('#');
  assert.ok(fs.readFileSync(path.join(__dirname, '../releases.html'), 'utf8').includes('id="' + anchor + '"'));
});

test('background load and offscreen notice do not consume the release', () => {
  const a = setup({ hidden: true });
  a.paint();
  assert.equal(a.values.size, 0);
  a.document.visibilityState = 'visible';
  a.callbacks.get('visibilitychange')();
  a.paint();
  assert.equal(a.notice.hidden, false);
  assert.equal(a.values.size, 1);
  const b = setup({ offscreen: true }); b.paint();
  assert.equal(b.notice.hidden, true);
  assert.equal(b.values.size, 0);
});

test('unavailable storage or native mode stays quiet and has static history links', () => {
  for (const config of [{ fail: 'get' }, { fail: 'set' }, { native: true }]) {
    const a = setup(config); a.paint();
    assert.equal(a.notice.hidden, true);
    assert.equal(a.values.size, 0);
    assert.equal(a.elements.releaseLatest.hidden, !!config.native);
  }
  assert.match(html, /class="release-history only-ja" href="releases.html"/);
  assert.match(html, /class="release-history only-en" href="releases.html\?lang=en"/);
});

test('the notice does not leak keyboard activation to editor shortcuts', () => {
  const a = setup();
  const keys = ['Enter', ' ', 'Tab'];
  for (const handler of ['keydown', 'latest:keydown']) {
    assert.deepEqual(keys.map(key => {
      let stopped = false;
      a.callbacks.get(handler)({ key, stopPropagation: () => { stopped = true; } });
      return stopped;
    }), [true, true, false]);
  }
});

test('both home languages and the English landing page match the newest Web history entry', () => {
  const history = fs.readFileSync(path.join(__dirname, '../releases.html'), 'utf8');
  const landing = fs.readFileSync(path.join(__dirname, '../en/index.html'), 'utf8');
  const [, id, date, title] = history.match(/<div class="rel" id="([^"]+)">\s*<div class="rel-head"><span class="rel-date">([^<]+)<\/span><span class="rel-title">([^<]+)/);
  const ja = setup().elements, en = setup({ en: true }).elements;
  for (const [query,elements] of [['',ja],['?lang=en',en]]) {
    assert.equal(elements.releaseLatest.href, 'releases.html' + query + '#' + id);
    assert.equal(elements.releaseNoticeDetails.href, elements.releaseLatest.href);
    assert.ok(elements.releaseNoticeLabel.textContent.includes(elements.releaseLatestDate.textContent));
    assert.ok(elements.releaseLatestTitle.textContent);
    assert.ok(elements.releaseNoticeLabel.textContent.includes(elements.releaseLatestTitle.textContent));
    assert.ok(id.startsWith('r' + elements.releaseLatestDate.dateTime));
  }
  assert.equal(ja.releaseLatestTitle.textContent, title);
  assert.equal(ja.releaseLatestDate.textContent, date);
  assert.match(landing, /<main>\s*<details class="latest-update">/);
  assert.ok(landing.includes('<time datetime="' + en.releaseLatestDate.dateTime + '">' + en.releaseLatestDate.textContent + '</time></span><strong>' + en.releaseLatestTitle.textContent + '</strong>'));
  assert.ok(landing.includes('href="../' + en.releaseLatest.href + '"'));
});
