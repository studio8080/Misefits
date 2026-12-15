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
    ['releaseNotice', 'releaseNoticeLabel', 'releaseNoticeText', 'releaseNoticeDetails', 'releaseNoticeDismiss']
      .map(id => [id, {}])
  );
  const notice = elements.releaseNotice;
  notice.hidden = true;
  notice.addEventListener = (type, handler) => callbacks.set(type, handler);
  notice.getBoundingClientRect = () => ({ width: 375, height: 90, bottom: 90, top: offscreen ? 900 : 60 });
  elements.releaseNoticeDismiss.addEventListener = (type, handler) => callbacks.set(type, handler);
  const document = {
    documentElement: { lang: en ? 'en' : 'ja' },
    visibilityState: hidden ? 'hidden' : 'visible',
    getElementById: id => elements[id],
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
  a.callbacks.get('click')();
  assert.equal(a.notice.hidden, true);
});

test('new version is visible for the same browser; history points to an existing entry', () => {
  const a = setup(); a.paint();
  const b = setup({ values: a.values, next: true, en: true }); b.paint();
  assert.equal(b.notice.hidden, false);
  assert.equal(b.values.size, 2);
  assert.match(b.elements.releaseNoticeText.textContent, /9 new fixtures/);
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
  }
  assert.match(html, /class="release-history only-ja" href="releases.html"/);
  assert.match(html, /class="release-history only-en" href="releases.html"/);
});

test('the notice does not leak keyboard activation to editor shortcuts', () => {
  const a = setup();
  const keys = ['Enter', ' ', 'Tab'];
  assert.deepEqual(keys.map(key => {
    let stopped = false;
    a.callbacks.get('keydown')({ key, stopPropagation: () => { stopped = true; } });
    return stopped;
  }), [true, true, false]);
});
