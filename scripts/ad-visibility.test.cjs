const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const code = fs.readFileSync(path.join(__dirname, '../assets/ads.js'), 'utf8');

function render({navigator = {}, window = {}, storage = {}, pathname = '/layout-classroom.html'} = {}) {
  function node() {
    return {
      children: [], getAttribute: () => 'article-mid', setAttribute() {},
      appendChild(child) { this.children.push(child) },
      removeChild(child) { child.removed = true },
    };
  }
  const slot = node();
  slot.parentNode = node();
  const document = {
    head:node(),getElementById:()=>null,createElement:node,querySelector:()=>null,
    querySelectorAll:q=>q==='[data-ad]'?[slot]:[],
  };
  const localStorage = { getItem(key) {
    if (storage === null) throw Error('unavailable');
    return storage[key] || null;
  }};
  vm.runInNewContext(code, {window, document, navigator, localStorage, location:{pathname}});
  return slot;
}

test('記事の広告にはラベルと掲載先に合う説明を付ける', () => {
  const text = slot => slot.children.map(c=>c.textContent).join(' ');
  assert.match(text(render()), /広告.*通路幅/);
  assert.match(text(render({pathname:'/madori-2d.html'})), /広告.*ソファ/);
});
test('表示対象外なら広告のHTMLを作らない', () => {
  for(const options of [{navigator:{doNotTrack:'1'}}, {navigator:{globalPrivacyControl:true}},
    {window:{doNotTrack:'1'}}, {storage:{misefitsAnalyticsOptOut:'1'}}, {storage:null},
    {storage:{misefitsWebLicense:'test'}}, {window:{MiseFitsNative:{pro:true}}}]) {
    const slot=render(options);
    assert.equal(slot.removed,true);
    assert.equal(slot.children.length,0);
  }
});
