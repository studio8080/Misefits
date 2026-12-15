const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const saved=JSON.stringify({version:1,active:0,sheets:[{name:'Previous plan'}]});
const code=html.slice(html.indexOf('let saveTimer=null,'),html.indexOf('/* ================= その他 ================= */'));
function setup({accept=false,fail=false}={}){
  const buttons=new Map(), writes=[], statuses=[];
  const project={sheets:[],active:-1};
  let confirmChoice=accept, writeFails=fail, raw=saved;
  let timerId=0;
  const timers=new Map();
  const button=id=>{
    if(!buttons.has(id)) buttons.set(id,{id,hidden:false,textContent:'',classList:{toggle(){}}});
    return buttons.get(id);
  };
  const context=vm.createContext({
    project,Number,JSON,localStorage:{
      getItem:()=>raw,
      setItem(k,v){if(writeFails)throw Error('Quota');writes.push([k,v]);raw=v;}
    },document:{getElementById:button,addEventListener(){},hidden:false},window:{addEventListener(){}},
    suppressAutosave:false,projectEditRevision:0,historyPush(){},syncActiveObjects(){},sanitizeMeasures:()=>[],
    t:x=>x,showHint:msg=>statuses.push(msg),confirm:()=>confirmChoice,alert(){},
    loadProjectData(data){project.sheets=data.sheets; project.active=data.active; return Promise.resolve();},
    clearTimeout(id){timers.delete(id)},setTimeout(fn){timers.set(++timerId,fn);return timerId;}
  });
  vm.runInContext(code,context);
  return {project,writes,statuses,buttons,timers,raw:()=>raw,run:s=>vm.runInContext(s,context),accept:()=>{confirmChoice=true},allowWrite:()=>{writeFails=false}};
}
test('skipping restore protects prior working copy from every automatic persist entry',()=>{
  const h=setup();
  h.run('tryRestore()');
  assert.equal(h.project.sheets.length,0);
  h.project.sheets.push({name:'New plan'});
  h.run('autosave(); flushLayout(); persistProject(); persistProject({type:"pagehide"});');
  assert.equal(h.timers.size,0);
  assert.equal(h.raw(),saved);
  assert.equal(h.buttons.get('layoutReplace').hidden,false);
  assert.equal(h.buttons.get('layoutBackup').hidden,false);
  h.run('replaceProtectedLayout()');
  assert.equal(h.raw(),saved);
  h.accept(); h.run('replaceProtectedLayout()');
  assert.equal(JSON.parse(h.raw()).sheets[0].name,'New plan');
  assert.equal(h.buttons.get('layoutReplace').hidden,true);
  h.run('autosave()');
  assert.equal(h.timers.size,2);
});
test('failed explicit replacement leaves the previous plan protected and allows retry',()=>{
  const h=setup({fail:true});
  h.run('tryRestore()');
  h.project.sheets.push({name:'New plan'});
  h.accept(); h.run('replaceProtectedLayout(); autosave(); flushLayout()');
  assert.equal(h.raw(),saved);
  assert.equal(h.buttons.get('layoutReplace').hidden,false);
  h.allowWrite();h.run('replaceProtectedLayout()');
  assert.equal(JSON.parse(h.raw()).sheets[0].name,'New plan');
});
test('choosing restore resumes the original plan without activating the replacement guard',()=>{
  const h=setup({accept:true});
  h.run('tryRestore()');
  assert.equal(h.project.sheets[0].name,'Previous plan');
  h.run('autosave(); flushLayout()');
  assert.equal(JSON.parse(h.raw()).sheets[0].name,'Previous plan');
  assert.equal(h.buttons.get('layoutReplace').hidden,true);
});
test('dimension unit display preserves ASCII/full-width parens and excludes px labels',()=>{
  const src=html.slice(html.indexOf('function lengthLabelForDisplay'),html.indexOf('function renderUnitFields'));
  const context=vm.createContext({displayUnits:'imperial'});
  vm.runInContext(src,context);
  assert.equal(context.lengthLabelForDisplay('宽度 W（mm）'),'宽度 W（ft/in）');
  assert.equal(context.lengthLabelForDisplay('Largeur (mm)'),'Largeur (ft/in)');
  assert.equal(context.lengthLabelForDisplay('Font size (px)'),'Font size (px)');
  context.displayUnits='metric';
  assert.equal(context.lengthLabelForDisplay('寬度 W（ft/in）'),'寬度 W（mm）');
});
