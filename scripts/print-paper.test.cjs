'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const test=require('node:test');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const print=html.slice(html.indexOf('function printLayout(){'),html.indexOf('/* ================= 起動失敗時の案内'));
assert.ok(print.startsWith('function printLayout(){')&&print.trim().endsWith('}'));

function launch(format,w,h,{denom=null,block='',duringRender}={}){
  let written='',printCount=0,hint='',created=0;
  const doc={open(){},write(text){written=text;},close(){},querySelector(){return {complete:true};}};
  const frame={style:{},contentWindow:{document:doc,focus(){},print(){printCount++;}}};
  const page={document:{getElementById:id=>id==='paperSize'&&format!==undefined?{value:format}:null,
    createElement(name){assert.equal(name,'iframe');created++;return frame;}, body:{appendChild(){}}},
    renderComposite(fn){if(duringRender!==undefined)format=duringRender;fn('data:image/png;base64,AAAA',w,h,{mmPerPixel:5,name:'Synthetic layout'});},
    selectedScaleDenom:()=>denom,scaleBlockReason:()=>block,activeSheet:()=>({calibrated:true}),
    escapeHtml:s=>s,showHint:s=>{hint=s;},t:s=>s,setTimeout:fn=>fn()};
  vm.runInNewContext(print+'\nprintLayout()',page);
  return {written,hint,printCount,created};
}
for(const [format, width,height,orientation] of [
  ['a4',840,594,'landscape'],['a4',594,840,'portrait'],
  ['letter',792,612,'landscape'],['letter',612,792,'portrait'],
  ['a3',840,594,'landscape'],['a5',594,840,'portrait']
]) test('print asks for '+format+' '+orientation,()=>{
  const {written,printCount}=launch(format,width,height);
  assert.ok(written.includes('@page{size:'+format+' '+orientation+';margin:8mm}'));
  assert.equal(printCount,1);
});
test('invalid or absent selections request A4, not arbitrary CSS',()=>{
  for(const option of [undefined,'', 'toString', 'letter; color:red']){
    const {written}=launch(option,800,500);
    assert.match(written,/@page\{size:a4 landscape;margin:8mm\}/);
    assert.doesNotMatch(written,/color:red|toString/);
  }
});
test('paper choice is captured on print request, not later during composition',()=>{
  assert.match(launch('letter',900,660,{duringRender:'a4'}).written,/@page\{size:letter landscape/);
});
test('true-scale mm sizing and the calibration warning are preserved',()=>{
  const {written,hint}=launch('letter',360,200,{denom:20});
  assert.match(written,/img\{width:90.00mm;height:50.00mm/);
  assert.match(hint,/100%/);
  const prevented=launch('a4',800,500,{denom:20,block:'no scale'});
  assert.equal(prevented.created,0);assert.equal(prevented.printCount,0);assert.equal(prevented.hint,'no scale');
});

test('fixed-scale layouts do not request a print when they cannot fit the selected sheet',()=>{
  for(const paper of ['a4','letter']){
    const prevented=launch(paper,2000,1200,{denom:20});
    assert.equal(prevented.created,0);assert.equal(prevented.printCount,0);
    assert.match(prevented.hint,/用紙に収まりません/);
  }
});
