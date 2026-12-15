const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const load=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const archive=load('releases.html'), home=load('index.html'), landing=load('en/index.html');
const newest=home.match(/history: 'releases\.html#([^']+)'/)[1];
const ids=JSON.parse(archive.match(/const ids = (\[[^\n]+\]);/)[1].replaceAll("'",'"'));
const dictionary=JSON.parse(archive.match(/const copy = (\{[\s\S]+?\});\r?\n/)[1]);
const actual=Array.from(archive.matchAll(/<div class="rel" id="([^"]+)">/g),m=>m[1]);
const languages=['en','fr','it','es','de','pt-BR','ko','zh-Hans','zh-Hant'];

test('the current Web release and seven recent notes are translated; old IDs still have a Japanese archive',()=>{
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
      if(ids[i]!=='r2026-11-24')assert.ok(card[2].trim()); // the November guide only has one note
      if(['r2026-12-15-android-090','r2026-12-13','r2026-11-24'].includes(ids[i])){
        assert.equal(card[1].split('{link}').length,2);
        assert.ok(card[3].trim());
      }
    }
  }
  assert.match(archive, /<section lang="ja" aria-labelledby="historyArchiveLabel">\s*<div class="rel" id="r2026-10-25">/);
  assert.match(archive, /<link rel="canonical" href="https:\/\/misefits\.kokokikaku\.com\/releases\.html">/);
  assert.match(landing, /href="\.\.\/releases\.html\?lang=en#r2026-12-15-save-and-unit-labels" hreflang="en"/);
});

test('Android 0.9.0 has a separate localized history entry without retargeting the Web notice',()=>{
  const android='r2026-12-15-android-090';
  const at=ids.indexOf(android);
  assert.equal(at,2);
  assert.equal(ids[1],'r2026-12-15-measurement-units');
  const section=archive.split('<div class="rel" id="'+android+'">')[1].split('<div class="rel" id=')[0];
  assert.match(section,/Android版 0\.9\.0を公開/);
  assert.match(section,/href="https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.kokokikaku\.misefits"/);
  for(const l of languages){
    const card=dictionary[l][12][at];
    assert.notEqual(card[0],dictionary[l][12][0][0]);
    assert.match(card[0],/Android.*0\.9\.0|0\.9\.0.*Android/,l);
    assert.match(card[2],/4\.5 m.*4,5 m/,l);
    assert.match(card[3],/Google Play/,l);
  }
  assert.equal(home.includes(android),false);
  assert.equal(landing.includes(android),false);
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

test('release notes distinguish Web units and printing from Android updates and recommend a JSON backup',()=>{
  const measurement = 'r2026-12-15-measurement-units';
  const at = ids.indexOf(measurement);
  const newEntry = archive.split('<div class="rel" id="'+measurement+'">')[1].split('<div class="rel" id=')[0];
  const intro = archive.match(/id="historyLead">([^<]+)</)[1];
  assert.match(intro,/Web版に手動の更新操作は不要.*Android版はGoogle Playで更新.*JSONファイルで控え/);
  assert.match(newEntry,/Web版の「寸法の単位」.*Android版 0\.9\.0にはありません/);
  assert.match(newEntry,/用紙サイズをブラウザに指定.*印刷画面でも用紙をご確認/);
  const webIntro = [/Web planner/,/versions web/,/editor web/,/editor web/,/Webplaner/,/editor web/,/웹 편집기/,/网页编辑器/,/網頁版編輯器/];
  const androidBoundary = [/not available in the Android 0\.9\.0/,/pas disponible dans la version 0\.9\.0 pour Android/,/non è disponibile nella versione Android 0\.9\.0/,/no está disponible en Android 0\.9\.0/,/Android-Version 0\.9\.0 nicht verfügbar/,/não está disponível na versão 0\.9\.0 para Android/,/Android 0\.9\.0에서는 .*사용할 수 없습니다/,/Android 0\.9\.0 版没有/,/Android 0\.9\.0 版沒有/];
  const webWords = [/Web planner/,/outil web/,/editor web/,/editor web/,/Webplaner/,/editor web/,/웹 편집기/,/网页编辑器/,/網頁版編輯器/];
  const paperCheck = [/print dialog/,/boîte de dialogue d’impression/,/finestra di stampa/,/cuadro de impresión/,/Druckdialog/,/janela de impressão/,/인쇄 창/,/打印窗口/,/列印視窗/];
  for (const [i,l] of languages.entries()){
    const localized = dictionary[l];
    for(const word of [webIntro[i], /Google Play/, /JSON/]) assert.match(localized[2],word,l);
    assert.match(localized[12][at][1],webWords[i],l);
    assert.match(localized[12][at][1],androidBoundary[i],l);
    assert.match(localized[12][at][2],paperCheck[i],l);
  }
});

test('the new Web notice covers the two actual fixes and contains no Android release claim',()=>{
  const section=archive.split('<div class="rel" id="'+newest+'">')[1].split('<div class="rel" id=')[0];
  assert.match(section,/上書きしません.*JSON.*確認する/);
  assert.match(section,/グリッド間隔.*インチとして扱い.*ミリメートル/);
  assert.doesNotMatch(section,/Android|Google Play/);
  const summary=home.match(/en: '(Skipping restore[^']+)'/)[1];
  const line=home.split('\n').find(l=>l.trim().startsWith(JSON.stringify(summary)+': '));
  const matrix=JSON.parse(line.trim().slice(JSON.stringify(summary).length+1).replace(/,$/,''));
  assert.equal(matrix.length,languages.length-1);
  assert.equal(new Set(matrix).size,matrix.length);
  for(const l of languages){
    const card=dictionary[l][12][0];
    assert.match(card[1],/JSON/);
    assert.doesNotMatch(card.join(' '),/Android|Google Play/);
  }
});
