const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const base=path.join(__dirname,'..');
const sourceFiles=[
  ...fs.readdirSync(base).filter(f=>f.endsWith('.html')),
  ...fs.readdirSync(path.join(base,'en')).filter(f=>f.endsWith('.html')).map(f=>'en/'+f),
  'scripts/build-en-fixture-sizes.js'
];
const key='misefitsAnalyticsConsent:v1', old='misefitsAnalyticsOptOut';
function run(code,options={}){
  const storage={...(options.storage||{})},tags=[],listeners={};
  const window={addEventListener(type,fn){listeners[type]=fn;}};
  const context={window,navigator:options.navigator||{},document:{createElement:()=>({}),head:{appendChild:s=>tags.push(s)}},
    location:{origin:'https://misefits.kokokikaku.com', pathname:'/guide.html', search:'?private=fixture'},Intl,
    localStorage:{getItem(k){if(options.blockStorage)throw Error('storage unavailable');return storage[k]||null;}}};
  vm.runInNewContext(code,context);
  return {window,tags,listeners,storage};
}
test('every published Web tag loader and the public-page generator require affirmative consent',()=>{
  let total=0;
  for(const filename of sourceFiles){
    const html=fs.readFileSync(path.join(base,filename),'utf8');
    const loader=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(([,body])=>body.includes('googletagmanager.com/gtag/js'));
    if(!loader)continue;
    total++;
    const body=loader[1];
    const code=body.slice(0,body.indexOf('})();')+5);
    for(const options of [
      {},{storage:{[key]:'bogus'}},{storage:{[key]:'granted',[old]:'1'}},
      {storage:{[key]:'granted'},navigator:{globalPrivacyControl:true}},
      {storage:{[key]:'granted'},navigator:{doNotTrack:'1'}},
      {storage:{[key]:'granted'},blockStorage:true}
    ]) assert.equal(run(code,options).tags.length,0,filename);
    const enabled=run(code,{storage:{[key]:'granted'}});
    assert.equal(enabled.tags.length,1,filename);
    const cfg=Array.from(enabled.window.dataLayer).find(args=>args[0]==='config')[2];
    assert.equal(cfg.page_location,'https://misefits.kokokikaku.com/guide.html',filename);
    assert.equal(cfg.page_referrer,'',filename);
    assert.equal(cfg.allow_google_signals,false,filename);
    const before=enabled.window.dataLayer.length;
    delete enabled.storage[key];
    enabled.listeners.storage({key});
    enabled.window.gtag('event','fixture');
    assert.equal(enabled.window.dataLayer.length,before,filename);
    assert.ok(Object.keys(enabled.window).some(k=>k.startsWith('ga-disable-')&&enabled.window[k]===true),filename);
  }
  assert.equal(total,22,'21 current public pages plus the fixture-size generator');
});
