const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').replaceAll('\r\n','\n');
const imported=html.slice(html.indexOf('let projectImportEpoch='),html.indexOf('// 現在のシート（図面'));
function harness(){
 const project={sheets:[{name:'Existing',image:'data:image/png;base64,good',objects:[]}],active:0};
 const c=vm.createContext({project,Image:class{set src(value){this.naturalWidth=value.endsWith('good')?800:0;queueMicrotask(()=>this.naturalWidth?this.onload():this.onerror())}},
  setTimeout,clearTimeout,Error,Number,Promise,sanitizeSheet:s=>s,flushLayout(){},cancelSheetLoad(){},autosaveFailed:false,layoutStatus(){},renderSheetList(){},
  switchSheet(i){project.active=i},persistProject(){},canvas:{},updateWorkStatus(){},updateScaleBox(){},showHint(){},t:v=>v,
  fabric:{util:{enlivenObjects(objects,done){if(objects.some(o=>o.type==='unknown'))throw Error('Unknown fixture');done(objects)}}}});
 vm.runInContext(imported,c);return{project,c,run:json=>{c.incoming=json;return vm.runInContext('loadProjectData(incoming)',c)}};
}
test('wrong, empty and unreadable imports preserve the open document',async()=>{
 for(const incoming of [{wrong:true},{sheets:[]},{sheets:[{image:'data:image/png;base64,bad',objects:[]}]},{sheets:[{image:'data:image/png;base64,good',objects:[{type:'unknown'}]}]}]){
  const h=harness();await assert.rejects(h.run(incoming));assert.equal(h.project.sheets[0].name,'Existing');assert.equal(h.project.active,0);
 }
});
test('a readable import replaces the document only after validation succeeds',async()=>{
 const h=harness();await h.run({active:0,sheets:[{name:'Incoming',image:'data:image/png;base64,good',objects:[]}]});assert.equal(h.project.sheets[0].name,'Incoming');
});
test('continuous edits reach a durable save within the maximum delay',()=>{
 const timers=new Map(), stored=new Map();let next=0,now=0;const written=[];
 const c=vm.createContext({setTimeout(fn,delay){timers.set(++next,{at:now+delay,fn});return next},clearTimeout:id=>timers.delete(id),
  suppressAutosave:false,projectEditRevision:0,historyPush(){},window:{addEventListener(){}},document:{getElementById:()=>({classList:{toggle(){}},textContent:'',hidden:false})},t:v=>v,showHint(){},serializeProject:()=>({edit:now}),localStorage:{getItem(k){return stored.get(k)??null;},setItem(k,v){stored.set(k,v);written.push({now,v})}}});
 const code=html.slice(html.indexOf('let saveTimer=null,'),html.indexOf('// 保存用の素データ'));
 vm.runInContext(code.replace(/document\.addEventListener[^\n]+\n/,'').replace(/window\.addEventListener[^\n]+\n/,''),c);
 for(now=0;now<=1560;now+=130){for(const [id,t]of [...timers])if(t.at<=now){timers.delete(id);t.fn()}vm.runInContext('autosave()',c)}
 assert(written.some(w=>w.now<=1300));vm.runInContext('flushLayout();flushLayout()',c);assert.equal(written.length,2);
});

test('edits made during asynchronous import validation keep the open document',async()=>{
 const h=harness();const pending=h.run({sheets:[{name:'Incoming',image:'data:image/png;base64,good',objects:[]}]});
 vm.runInContext('++projectEditRevision',h.c);
 await assert.rejects(pending);assert.equal(h.project.sheets[0].name,'Existing');
});
