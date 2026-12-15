const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const load=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const archive=load('releases.html'), home=load('index.html'), landing=load('en/index.html');
const newest=home.match(/history: 'releases\.html#([^']+)'/)[1];
const ids=JSON.parse(archive.match(/const ids = (\[[^\n]+\]);/)[1].replaceAll("'",'"'));
const dictionary=JSON.parse(archive.match(/const copy = (\{[\s\S]+?\});\r?\n/)[1]);
const actual=Array.from(archive.matchAll(/<div class="rel" id="([^"]+)">/g),m=>m[1]);
const languages=['en','fr','it','es','de','pt-BR','ko','zh-Hans','zh-Hant'];

test('the current release and its five most recent notes are translated; old IDs still have a Japanese archive',()=>{
  assert.equal(ids[0], newest, 'Translate and add the newest history entry in all supported UI languages');
  assert.deepEqual(ids,actual.slice(0,ids.length));
  assert.deepEqual(Object.keys(dictionary).sort(),[...languages].sort());
  const baseTitle=home.match(/title: \{ ja: '[^']+', en: '([^']+)' \}/)[1];
  const matrixText=home.split('\n').find(line=>line.trim().startsWith(JSON.stringify(baseTitle)+': '));
  assert.ok(matrixText, 'Latest notice title must use a translated dictionary entry');
  const matrix=JSON.parse(matrixText.trim().slice(JSON.stringify(baseTitle).length+1).replace(/,$/,''));
  for(const [i,lang] of languages.entries())assert.equal(dictionary[lang][12][0][0],i===0?baseTitle:matrix[i-1],lang+' latest title');
  for(const l of languages){
    const [name,title,lead,scope,oldLabel,open,guide,fresh,improvement,fix,note,editorScope,cards]=dictionary[l];
    assert.ok([name,title,lead,scope,oldLabel,open,guide,fresh,improvement,fix,note,editorScope].every(t=>t.trim().length>0));
    assert.equal(cards.length, ids.length);
    for(const [i,card] of cards.entries()){
      assert.ok(card[0].trim()&&card[1].trim());
      if(i!==4)assert.ok(card[2].trim()); // older Nov 24 guide only has one note
      if(i>=3){
        assert.equal(card[1].split('{link}').length,2);
        assert.ok(card[3].trim());
      }
    }
  }
  assert.match(archive, /<section lang="ja" aria-labelledby="historyArchiveLabel">\s*<div class="rel" id="r2026-10-25">/);
  assert.match(archive, /<link rel="canonical" href="https:\/\/misefits\.kokokikaku\.com\/releases\.html">/);
  assert.match(landing, /href="\.\.\/releases\.html\?lang=en#r2026-12-15-display-languages" hreflang="en"/);
});

test('explicit known history locales are read even with no storage and query variants are not indexed',()=>{
  const boot=archive.match(/<script>\s*(\(\(\) => \{[\s\S]+?)<\/script>/)[1];
  for(const [search,lang,robots] of [['','ja','index,follow'],...languages.map(l=>['?lang='+l,l,'noindex,follow']),['?lang=ja','ja','noindex,follow'],['?lang=%3Cscript%3E','ja','noindex,follow']]){
    const root={lang:'ja'},meta={content:'index,follow'};
    vm.runInNewContext(boot,{location:{search},document:{documentElement:root,querySelector:()=>meta},URLSearchParams});
    assert.equal(root.lang,lang);
    assert.equal(meta.content,robots);
  }
});
