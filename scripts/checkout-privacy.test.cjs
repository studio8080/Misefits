const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const marker = 'cs_test_AAAAAA0000SYNTHETICONLY';
const base = 'https://example.invalid/';
for(const route of ['pro-unlock.html','en/pro-unlock.html']){
  const html=fs.readFileSync(path.join(__dirname,'..',route),'utf8');
  const first=html.replace(/<!--[\s\S]*?-->/g,'').match(/<script>([\s\S]*?)<\/script>/)[1];
  const readClaim = (suffix, replaceStateFails=false, activated=false)=>{
    const urls=[];
    const context={
      location:{href:base+route+suffix}, URL,
      history:{replaceState(state,title,url){if(replaceStateFails)throw new Error('Unavailable');urls.push(url);}}
    };
    const claims=vm.runInNewContext(first+'\n'+(activated?'clearCheckoutSessionFromUrl();\n':'')+'[takeCheckoutSession(),takeCheckoutSession()]',context);
    return {urls,claims:Array.from(claims)};
  };
  test(route+' keeps analytics off credential-bearing confirmation',()=>{
    assert.match(html,/<meta name="referrer" content="no-referrer">\s*<script>/);
    assert.doesNotMatch(html,/googletagmanager|google-analytics|gtag\(|dataLayer|trackEvent|transaction_id|PurchaseTracked/);
    assert.match(html,/\/issueLicense\?session_id=' \+ encodeURIComponent\(sessionId\), \{ cache:'no-store', referrerPolicy:'no-referrer' \}/);
    assert.match(html,/\/verifyLicense\?key=/);
  });
  test(route+' preserves legitimate reload recovery before activation and clears after explicit success',()=>{
    const result=readClaim('?safe=keep&session_id='+marker+'#keep');
    assert.deepEqual(result.urls,[]);
    assert.deepEqual(readClaim('?safe=keep&session_id='+marker+'#keep',false,true).urls,['/'+route+'?safe=keep#keep']);
    assert.match(html,/clearCheckoutSessionFromUrl\(\);\s+unlockMsg\.textContent[\s\S]+?location\.replace\(/);
    assert.deepEqual(result.claims,[marker,'']);
    assert.deepEqual(readClaim('?safe=keep').claims,['','']);
    assert.deepEqual(readClaim('?session_id='+marker,true).claims,[marker,'']);
  });
  test(route+' scrubs an invalid or duplicate ID without issuing a claim',()=>{
    for(const bad of ['?session_id=invalid','?session_id='+marker+'&session_id=invalid']){
      const result=readClaim(bad);
      assert.deepEqual(result.urls,['/'+route]);
      assert.deepEqual(result.claims,['','']);
    }
  });
}
