const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'../',file),'utf8');
test('compatibility and sharing guidance distinguishes recommendations from support promises',()=>{
 const lp=read('en/index.html'),terms=read('en/terms.html'),faq=read('faq.html'),guide=read('guide.html');
 assert.match(lp,/"operatingSystem": "Web"/);
 assert.doesNotMatch(lp,/Any \(web browser\)|The grid is never printed/);
 assert.match(lp,/Test opening plans, placing fixtures, saving JSON and exporting in the free version/);
 assert.match(lp,/The Google Play Android app is separate from the Web planner/);
 assert.match(lp,/use a decimal point, not a comma/);
 assert.match(lp,/A4, A3, A5 and US Letter/);
 assert.match(terms,/Desktop Chrome or Edge is recommended/);
 for(const doc of [faq,guide]){
   assert.match(doc,/最新版 Chrome または Edge/);
   assert.match(doc,/購入前に無料版で読み込み・配置・保存・出力を/);
   assert.match(doc,/Google PlayのAndroid版はWeb版とは別/);
   assert.match(doc,/共有ボタンが出ない場合や送信できない場合/);
   assert.match(doc,/白紙シートの薄い1 mの目安線/);
 }
 assert.match(faq,/フィートやインチでの入力には対応していません/);
});
