const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const parser=html.slice(html.indexOf('// User-entered scale length'),html.indexOf('/* ================= 什器の追加'));
const convert=raw=>vm.runInNewContext(parser+'\nparseMetricLength(input);',{input:raw});
const cal=html.slice(html.indexOf('function calClick(p){'),html.indexOf('function calDot(p)'));
test('scale accepts simple decimal dots and commas, metric units and full-width Japanese input',()=>{
  for(const [raw,expected,unit] of [
    ['4,5 m',4500,'m'],['4.5 m',4500,'m'],['4,50 m',4500,'m'],['4.5000 m',4500,'m'],
    ['1.2 m',1200,'m'],['120 CM',1200,'cm'],['1200',1200,null],[' 1200 mm ',1200,'mm'],
    ['１２００ＭＭ',1200,'mm'],['４，５　ｍ',4500,'m'],['４．５Ｍ',4500,'m'],['１２．５ ｃｍ',125,'cm'],
    ['0,125 m',125,'m'],['0.025 m',25,'m'],['12,55 mm',12.55,'mm'],['12.55 mm',12.55,'mm'],
    ['1 cm',10,'cm'],['4,5 mm',4.5,'mm'],['1.2\u00a0m',1200,'m']
  ]){
    const p=convert(raw);
    assert.equal(p.error,null,raw);assert.equal(p.mm,expected,raw);assert.equal(p.unit,unit,raw);
  }
});

test('grouped or mixed values fail closed rather than guessing across locales',()=>{
  for(const raw of [
    '1,200','1.200','1,200 mm','1.200 m','１，２００mm','4,500 m','4.500 m','120,000','120.000 mm',
    '1,234.5 mm','1.234,5 m','1,000,000 mm','1.000.000 mm','1\u00a0200 mm','1\u202f200 mm',
    '45 00 mm','4、5m','4,5,6','4 .5 m','4, 5 m','4.,5 m'
  ]){
    const p=convert(raw);assert.ok(Number.isNaN(p.mm),raw);assert.equal(p.error,'ambiguous',raw);
  }
});

test('invalid units, fractions, nonpositive values and overflow do not set a scale',()=>{
  for(const raw of ['',' ','-4.5 m','4 ft','2"','4 m 50 cm','1/2 m','1e3 mm','4..7ft','0','0,0 m','.5 m','4,','mm',null,'9'.repeat(315)+' m']){
    const p=convert(raw);assert.ok(Number.isNaN(p.mm),String(raw));assert.equal(p.error,'invalid',String(raw));
  }
});

function calibrate(answer,confirmed=false,displayUnits='metric'){
 const state={points:[],apply:[],hints:[],confirms:[],end:0};
 const sheet={};
 const ctx={calMode:true,activeSheet:()=>sheet,window:{MFUnits:require('./read-units-inline.cjs')()},unitsCopy:()=>[],displayUnits,calP1:{x:0,y:0},calLine:null,calDots:[],calDot:p=>p,canvas:{add(){},requestRenderAll(){},getZoom:()=>1},
  fabric:{Line:function(){}},setTimeout:f=>f(),prompt:()=>answer,t:s=>s,confirm:m=>{state.confirms.push(m);return confirmed;},
  showHint:m=>state.hints.push(m),applyCalibration:mm=>state.apply.push(mm),endCalibration:()=>state.end++};
 vm.runInNewContext(parser+cal+'\ncalClick({x:100,y:0});',ctx);
 return state;
}
test('calibration respects explicit units; only an unsuffixed short length gets the historical metres check',()=>{
 for(const [raw,mm] of [['4,5 m',4500],['1 cm',10],['4.5 mm',4.5],['0,02 m',20],['２５　ＭＭ',25]]){
   const s=calibrate(raw,true);assert.deepEqual(s.apply,[mm/100]);assert.equal(s.confirms.length,0,raw);assert.equal(s.end,1);
 }
 for(const approval of [true,false]){
   const s=calibrate('4.5',approval);assert.deepEqual(s.apply,[approval?45:0.045]);assert.equal(s.confirms.length,1);
 }
});
test('invalid, ambiguous or cancelled input leaves the existing calibration untouched',()=>{
 for(const raw of [null,'1,250 m','1 200 mm','9 yd','-2 in','4 ft 2 mm']){
   const s=calibrate(raw);assert.deepEqual(s.apply,[]);assert.deepEqual(s.confirms,[]);assert.equal(s.end,1);
   if(raw===null)assert.equal(s.hints.length,0);else assert.equal(s.hints.length,1);
   if(raw==='1,250 m')assert.match(s.hints[0],/判別できません/);
 }
});

test('calibration accepts feet and inches without changing the pixel ratio conventions',()=>{
 for(const [raw,mode,mm] of [
  ['12 ft 6 in','metric',3810],['12 ft 6 in','imperial',3810],
  ['150','imperial',3810],['3810 mm','imperial',3810],
  ['2 in','metric',50.8],['0.25 in','imperial',6.35]
 ]){
  const state=calibrate(raw,true,mode);
  assert.deepEqual(state.apply,[mm/100],raw);assert.equal(state.confirms.length,0);
 }
});
