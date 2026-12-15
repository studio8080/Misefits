const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const source=html.slice(html.indexOf('/* 表示言語。'),html.indexOf('</script>',html.indexOf('/* 表示言語。')));
function start({query='',saved,app=false,demo=false,blocked=false}={}){
  const values=new Map(),writes=[];
  const key=app?'misefitsUiLanguage':'misefitsLang';
  if(saved!==undefined) values.set(key,saved);
  const storage={ getItem(k){ if(blocked) throw Error();return values.get(k); },
    setItem(k,v){if(blocked) throw Error();values.set(k,v);writes.push([k,v]);} };
  const root={lang:'ja',hasAttribute:name=>app&&name==='data-fits-play'};
  const env={document:{documentElement:root},navigator:{language:'en-US'},URLSearchParams,
    location:{search:query,origin:demo?'https://demo.appassets.androidplatform.net':'https://example.test'},
    localStorage:demo?null:storage,sessionStorage:demo?storage:null};
  vm.runInNewContext(source,env);
  return {lang:root.lang,writes,mode:env.MF_LANG};
}
test('Web: no auto-detection; named links override preferences; old preferences survive',()=>{
  assert.equal(start().lang,'ja');
  assert.equal(start({saved:'en'}).lang,'en');
  assert.deepEqual(start({query:'?lang=ja',saved:'en'}).writes,[['misefitsLang','ja']]);
  assert.equal(start({query:'?lang=unknown',saved:'not-a-language'}).lang,'ja');
  assert.equal(start({query:'?lang=en',blocked:true}).lang,'en');
});
test('Android: existing launch query is a fallback; explicit selection persists; demo is session only',()=>{
  for(const demo of [true,false]){
    assert.equal(start({app:true,demo,query:'?lang=en'}).lang,'en');
    assert.equal(start({app:true,demo,query:'?lang=en',saved:'ja'}).lang,'ja');
    assert.equal(start({app:true,demo,query:'?lang=ja',saved:'en'}).lang,'en');
    assert.equal(start({app:true,demo,query:'?lang=en',blocked:true}).lang,'en');
    assert.deepEqual(start({app:true,demo,query:'?lang=en'}).writes,[]);
  }
});
test('selector is outside the collapsed guide nav; switching never reloads or serializes the plan',()=>{
  const header=html.match(/<header class="page-top">([\s\S]*?)<\/header>/)[1];
  assert.match(header,/<\/nav>\s*<label class="ui-language"[\s\S]*?aria-label="言語 \/ Language"/);
  const handler=html.slice(html.indexOf("uiChoice.addEventListener('change'"),html.indexOf('/* ================= autosave (localStorage)'));
  assert.match(handler,/renderUiLabels\(\)/);
  assert.doesNotMatch(handler,/location\.(assign|replace|reload)|location\.href\s*=|saveProject\(|persistProject\(|loadProjectData\(|serializeProject\(|autosave\(|switchSheet\(|goHome\(/);
  assert.doesNotMatch(html,/href="\?lang=en"/);
});

test('editor keys, placeholders and supported markup are available in French and Italian',()=>{
  const objects=html.slice(html.indexOf('const PRO_PRICE_EN ='),html.indexOf('function t(s, v){'));
  const ctx={};vm.runInNewContext(objects+'\nthis.pairs=I18N_FR_IT;this.en=I18N_EN;this.extra=I18N_OTHER_LABELS;',ctx);
  const syntax=s=>(s.match(/\{\w+\}|<[^>]+>/g)||[]).sort();
  assert.deepEqual(Object.keys(ctx.pairs).sort(),Object.keys(ctx.en).sort());
  assert.ok(Object.keys(ctx.pairs).length>=591);
  for(const [key,translations] of [...Object.entries(ctx.pairs),...Object.entries(ctx.extra)]){
    assert.equal(translations.length,2);
    for(const text of translations){
      assert.ok(text.length>0);
      assert.deepEqual(syntax(text),syntax(ctx.en[key]??key),key);
      assert.equal((text.match(/%PRICE%/g)||[]).length,((ctx.en[key]??key).match(/US\$19/g)||[]).length);
    }
  }
});
test('both preview locales keep the international regional checks, never create public alternate pages',()=>{
  for(const lang of ['fr','it']){
    assert.equal(start({query:'?lang='+lang}).lang,lang);
    assert.equal(start({query:'?lang='+lang}).mode,'en');
    assert.equal(start({saved:lang,query:'?lang=ja',app:true}).lang,lang);
    assert.doesNotMatch(html,new RegExp('hreflang="'+lang+'"'));
    assert.match(html,new RegExp('<option value="'+lang+'" lang="'+lang+'">'));
  }
  assert.match(html,/editorRobots.content=MF_UI_LANG==='ja'\?originalIndexing:'noindex,follow'/);
  assert.match(html,/if\(MF_LANG!=='en'\) return false;/);
});
