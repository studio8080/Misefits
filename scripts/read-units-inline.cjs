const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
module.exports=function loadUnits(){
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const marker='<script id="misefits-measurement-units">';
  const start=html.indexOf(marker);
  if(start<0) throw Error('Cannot locate inline measurement units');
  const ctx={module:{exports:{}}};ctx.globalThis=ctx;
  vm.runInNewContext(html.slice(start+marker.length,html.indexOf('</script>',start)),ctx);
  return Object.fromEntries(Object.entries(ctx.module.exports).map(([k,v])=>[k, typeof v==='function'?
    (...args)=>{const out=v(...args);return out&&typeof out==='object'?{...out}:out;}:v]));
};
