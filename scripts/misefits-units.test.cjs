const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const units=require('./read-units-inline.cjs')();
const {parseImperialLength:parse,formatImperialLength:format,formatSquareFeet}=units;
const close=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e, a+' != '+b+' (tolerance '+e+')');
const measure=(raw,mm,unit,options)=>{
  const got=parse(raw,options);
  assert.equal(got.error,null,raw+' '+got.error);
  assert.equal(got.unit,unit,raw);close(got.mm,mm);
};
const bad=(raw,error='invalid',options)=>{
  const got=parse(raw,options);
  assert.equal(got.error,error,String(raw));assert.equal(got.unit,null);assert.ok(Number.isNaN(got.mm));
};
test('publishes the same dependency-free browser and CommonJS API',()=>{
 const browser={};
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const source=html.match(/<script id="misefits-measurement-units">([\s\S]*?)<\/script>/)[1];
 vm.runInNewContext(source,browser);
 assert.deepEqual(Object.keys(browser.MFUnits),Object.keys(units));
 assert.equal(browser.MFUnits.parseImperialLength('12 ft 6 in').mm,3810);
 assert.equal(browser.MFUnits.formatImperialLength(3810),'12 ft 6 in');
 assert.equal(browser.MFUnits.formatSquareFeet(92903.04),'1 sq ft');
});
test('feet, inches and compound prime notation share the same exact conversions',()=>{
 for(const raw of [
   '12 ft 6 in','12ft6in',"12'6\"",'12′6″','12’ 6”',"12'6''",'12 ft. 6 in.','12 feet 6 inches',' １２ ＦＴ ６ ＩＮ ',
   '12\u202fft\u00a06\u00a0in','１２＇６＂'
 ])measure(raw,3810,'ft-in');
 for(const raw of ['1 ft','1FT','1 foot','1 feet',"1'",'1′']) measure(raw,304.8,'ft');
 for(const raw of ['1 in','1 inch','1 inches','1IN.','1"','1″','1”',"1''"])measure(raw,25.4,'in');
 measure('18 in',457.2,'in');
 measure('1 ft 0 in',304.8,'ft-in');
 measure('0 ft 6 in',152.4,'ft-in');
});
test('accepts a decimal comma or dot, not ambiguous grouping',()=>{
 for(const raw of ['12.5 ft','12,5 ft','１２，５ｆｔ'])measure(raw,3810,'ft');
 for(const raw of ['12 ft 6,5 in','12 ft 6.5 in','12′6,5″'])measure(raw,3822.7,'ft-in');
 measure('0,125 in',3.175,'in');
 for(const raw of ['1,200 ft','1.200 ft','1,234.5 in','1.234,5 in','1 200 ft','1\u202f200 in','1,000,000 ft','12 ft 6.125 in','12 ft 6,125 in','４、５in']){
   bad(raw,'ambiguous');
 }
});
test('rejects mixed units, malformed, signed and compound values rather than guessing',()=>{
 for(const raw of ['12 ft 12 in','12 ft 99 in','12.5 ft 6 in','12.0 ft 6 in'])bad(raw,'compound');
 for(const raw of [
  '',null,{},['12 ft'],'12','12ft6','12 feet 6','12 ft 6 mm','12 mm 6 in','12 in 6 ft','12 ft 6 in 3 in',
  '12 ft -6 in','12 ft 6 in junk','-1 ft','−1 in','+1 in','0 in','0 ft 0 in','4/5 ft','6 1/2 in','12-6',
  '.5 ft','6, in','1e3 ft','Infinity in','NaN in','12 ft 6″″','12″6′'
 ])bad(raw);
});
test('omitted units and zero are allowed only when the caller requests them',()=>{
  bad('12');bad(12);
  measure('12',3657.6,null,{defaultUnit:'ft'});
  measure('12,5',317.5,null,{defaultUnit:'in'});
  measure(12,304.8,null,{defaultUnit:'in'});
  measure('0 in',0,'in',{allowZero:true});
  measure('0 ft 0 in',0,'ft-in',{allowZero:true});
  measure('0',0,null,{defaultUnit:'in',allowZero:true});
  bad(-12,'invalid',{defaultUnit:'in'});
  bad('1,200','ambiguous',{defaultUnit:'in'});
  assert.equal(units.parseLength('12').mm,12);
  assert.equal(units.parseLength('4,5 m').mm,4500);
  assert.equal(units.parseLength('120 ｃｍ').mm,1200);
  assert.equal(units.parseLength('1.200 m').error,'ambiguous');
  assert.equal(units.parseLength('1 200 mm').error,'ambiguous');
  assert.equal(units.parseLength('1 200 in').error,'ambiguous');
  assert.equal(units.parseLength('12 ft 6 in').mm,3810);
});
test('bounds are in millimetres and malformed payloads are finite failures',()=>{
 bad('10000 ft','out-of-range');bad('9'.repeat(160)+' ft','out-of-range');
 bad('1 ft','out-of-range',{maxMm:300});
 measure('1 ft',304.8,'ft',{maxMm:304.8});
 measure('0 in',0,'in',{allowZero:true,maxMm:0});
 bad('20000000 ft','out-of-range',{maxMm:Number.MAX_VALUE});
 assert.equal(format(Infinity),'');assert.equal(format(-1),'');assert.equal(format('3810'),'');
 assert.equal(format(units.DEFAULT_MAX_MM+1),'');
});
test('format preserves zero, covers feet carry, and stays parseable with fractional inches',()=>{
 assert.equal(format(0),'0 in');assert.equal(format(25.4),'1 in');
 assert.equal(format(304.8),'1 ft');assert.equal(format(3810),'12 ft 6 in');
 assert.equal(format(3822.7),'12 ft 6.5 in');
 assert.equal(format(304.79),'1 ft'); // 11.9996 in rounds up, never emits "12 in" as the second part.
 assert.equal(format(155.575,{fractionDigits:3}),'6.1250 in'); // not confused with grouped "6,125"
 close(parse(format(155.575,{fractionDigits:3})).mm,155.575);
 assert.equal(units.formatLength(1.234,{fractionDigits:3}),'1.2340 mm');
 assert.equal(units.formatLength(3810,{system:'imperial'}),'12 ft 6 in');
 assert.equal(units.formatLength(4500),'4500 mm');
 for(const mm of [0,1,10,25.4,101.6,304.79,3810,3822.7,999999.9,1000000]){
   const result=parse(format(mm),{allowZero:true});
   assert.equal(result.error,null,String(mm));close(result.mm,mm,mm>999999?0.254:0.12700001);
 }
});
test('format and parse round-trip a deterministic range of sizes and precisions',()=>{
 for(const digits of [0,1,2,3,6]){
   for(let k=1;k<=1000;k++){
     const mm=k*999.779;
     const value=format(mm,{fractionDigits:digits});
     const result=parse(value,{allowZero:true});
     assert.equal(result.error,null,value);
     close(result.mm,mm,25.4*10**(-digits)/2 + 1e-7);
   }
 }
});
test('area display converts mm² to standard square feet without changing the stored value',()=>{
 assert.equal(formatSquareFeet(92903.04),'1 sq ft');
 assert.equal(formatSquareFeet(1e6),'10.76 sq ft');
 assert.equal(formatSquareFeet(1e6,1),'10.8 sq ft');
 assert.equal(formatSquareFeet(1e6,0),'11 sq ft');
 assert.equal(formatSquareFeet(0),'0 sq ft');
 assert.equal(formatSquareFeet(-1),'');assert.equal(formatSquareFeet(Infinity),'');
 assert.equal(units.formatArea(1e6),'1 m²');
 assert.equal(units.formatArea(1e6,{system:'imperial'}),'10.76 sq ft');
 assert.equal(units.formatArea(1e6,{system:'imperial',fractionDigits:0}),'11 sq ft');
});
