'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Stripe = require('stripe');
const verifier = new Stripe('sk_test_misefits_unit_fixture').webhooks;
const signingSecret = 'whsec_misefits_unit_fixture';
const source = fs.readFileSync(path.join(__dirname,'..','index.js'),'utf8');
const normal = { STRIPE_PRICE_ID:'price_DomesticA', STRIPE_PRICE_ID_EN:'price_EnglishOriginal', SMTP_HOST:'smtp.fixture.invalid' };
const paid = (n, overrides={}, type='checkout.session.completed')=>({type,data:{object:{
  id:'cs_test_FixturePurchase'+n, payment_intent:'pi_fixture'+n, mode:'payment', payment_status:'paid',
  customer_details:{email:'buyer@example.invalid',address:{country:'AU'}}, ...overrides
}}});
function harness(config={}) {
  const docs = new Map(), items = new Map(), mails = [];
  let lists = 0, signatureChecks = 0, shouldFailOnList = false, shouldFailOnPrice = false;
  let parent = {id:normal.STRIPE_PRICE_ID_EN, product:'prod_MiseEnglish', type:'one_time'};
  const priceReads = [];
  const params = {...normal,...config};
  const stamp = () => ({toMillis:()=>Date.now()});
  const db = {collection:coll=>({doc:id=>{
    const k=coll+'/'+id;
    return {
      async get(){ const value=docs.get(k); return {exists:!!value,data:()=>value} },
      async create(row){
        if (docs.has(k)) throw Object.assign(new Error('already exists'),{code:6});
        docs.set(k,{...row});
      },
      async set(row){docs.set(k,{...row})},
      async update(row){
        if (!docs.has(k)) throw Object.assign(new Error('not found'),{code:5});
        Object.assign(docs.get(k),row);
      }
    };
  }})};
  const fakes = {
    'crypto':require('node:crypto'),
    'firebase-functions/v2/https':{onRequest:(_opts, fn)=>fn},
    'firebase-functions/params':{
      defineString:(key,o)=>({value:()=>params[key]??o?.default??''}),
      defineSecret:key=>({value:()=>key==='STRIPE_WEBHOOK_SECRET'?signingSecret:'fixture_secret_unused'})
    },
    'firebase-admin/app':{initializeApp(){}},
    'firebase-admin/firestore':{getFirestore:()=>db,FieldValue:{serverTimestamp:stamp,arrayUnion:x=>[x]}},
    stripe:function TestStripe(){
      // Real Stripe SDK for signature validation, never an actual Stripe network call.
      return {webhooks:{constructEvent(...a){signatureChecks++;return verifier.constructEvent(...a)}},
        prices:{async retrieve(id){
          priceReads.push(id);
          if(shouldFailOnPrice) throw Error('synthetic Stripe lookup outage');
          return parent;
        }},
        checkout:{sessions:{async listLineItems(id){
          lists++;
          if (shouldFailOnList) throw Error('synthetic Stripe outage');
          return {data:(items.get(id)||[]).map(x=>({price:typeof x==='string' ?
            {id:x,product:'prod_MiseEnglish',type:'one_time'} : x}))};
        }}}};
    },
    nodemailer:{createTransport:()=>({async sendMail(msg){mails.push(msg)}})},
    './menufits':{}
  };
  const exported={};
  vm.runInNewContext(source,{exports:exported,
    require:n=>{assert(Object.hasOwn(fakes,n),'unexpected module '+n);return fakes[n];},
    console:{warn(){},error(){},log(){}},Date,Buffer}, {filename:'index.js'});
  function response(){
    let status=200,body,headers={};
    return {set(k,v){headers[k]=v;return this},status(s){status=s;return this},send(b){body=b;return this},
      json(b){body=b;return this}, result(){return {status,body,headers}}};
  }
  const purchase=(event,price)=>items.set(event.data.object.id,Array.isArray(price)?price:[price]);
  async function webhook(event,tamper=false) {
    const payload=JSON.stringify(event);
    const header=verifier.generateTestHeaderString({payload,secret:signingSecret});
    const res=response();
    await exported.stripeWebhook({rawBody:Buffer.from(payload+(tamper?' ':'')),headers:{'stripe-signature':header}},res);
    return res.result();
  }
  async function issue(req){
    const res=response();await exported.issueLicense({query:{session_id:req}},res);return res.result();
  }
  const licenses=()=>[...docs].filter(([k])=>k.startsWith('licenses/'));
  return {docs,items,params,purchase,webhook,issue,mails,licenses,lists:()=>lists,
    checks:()=>signatureChecks,failList:x=>{shouldFailOnList=x},priceReads,
    failPrice:x=>{shouldFailOnPrice=x},setParent:x=>{parent=x}};
}

test('default-empty supplemental list leaves current English and domestic exact IDs unchanged',async()=>{
  const h=harness();
  for(const [n,id,lang] of [[1,'price_DomesticA','ja'],[2,'price_EnglishOriginal','en']]){
    const e=paid(n);h.purchase(e,id);assert.equal((await h.webhook(e)).body,'ok');
    assert.equal(h.licenses().at(-1)[1].lang,lang);
    assert.match(h.mails.at(-1).subject,lang==='en'?/Your MiseFits/:/ご案内/);
  }
  const e=paid(3);h.purchase(e,'price_Future1');
  assert.equal((await h.webhook(e)).body,'ignored (unrelated price)');
  assert.equal(h.licenses().length,2);
  assert.deepEqual(h.priceReads,[]);
});
test('additional same-product exact IDs are opt-in, trim and deduplicate',async()=>{
  const h=harness({STRIPE_PRICE_IDS_EN:' price_Future1, price_Future2 , price_Future1 '});
  for(const [n,id,lang] of [[4,'price_Future1','en'],[5,'price_Future2','en'],[6,'price_DomesticA','ja'],[7,'price_EnglishOriginal','en']]){
    const e=paid(n);
    h.purchase(e,n===5 ? {id,product:{id:'prod_MiseEnglish'},type:'one_time'} : id);
    assert.equal((await h.webhook(e)).status,200);
    assert.equal(h.licenses().at(-1)[1].lang,lang);
  }
  for(const [n,id] of [[8,'price_Future10'],[9,'price_MenuFits'],[10,'price_*'],[11,'not-a-price']]){
    const e=paid(n);h.purchase(e,id);assert.equal((await h.webhook(e)).body,'ignored (unrelated price)');
    assert.equal((await h.issue(e.data.object.id)).status,404);
  }
  assert.equal(h.licenses().length,4);
  assert.deepEqual(h.priceReads,[normal.STRIPE_PRICE_ID_EN,normal.STRIPE_PRICE_ID_EN]);
});
test('missing valid IDs fails closed; a real signature is required even for the new price',async()=>{
  const h=harness({STRIPE_PRICE_ID:'',STRIPE_PRICE_ID_EN:'',STRIPE_PRICE_IDS_EN:' invalid, price_* '});
  const e=paid(12);h.purchase(e,'price_Future1');
  assert.equal((await h.webhook(e)).status,500);
  assert.equal(h.lists(),0);
  assert.equal(h.licenses().length,0);
  h.params.STRIPE_PRICE_IDS_EN='price_Future1';
  h.params.STRIPE_PRICE_ID_EN=normal.STRIPE_PRICE_ID_EN;
  const reject=await h.webhook(e,true);
  assert.equal(reject.status,400);assert.match(reject.body,/signature verification failed/);
  assert.equal(h.lists(),0);
  assert.equal(h.checks(),2);
  assert.equal((await h.webhook(e)).body,'ok');
});
test('unpaid or subscription cannot issue the new price; signed asynchronous paid event can',async()=>{
  const h=harness({STRIPE_PRICE_IDS_EN:'price_Future1'});
  let e=paid(13,{payment_status:'unpaid'});h.purchase(e,'price_Future1');
  assert.equal((await h.webhook(e)).body,'ignored (not paid)');
  e=paid(14,{mode:'subscription'});h.purchase(e,'price_Future1');
  assert.equal((await h.webhook(e)).body,'ignored (not a one-time payment)');
  assert.equal(h.lists(),0);assert.equal(h.licenses().length,0);
  e=paid(13,{},'checkout.session.async_payment_succeeded');
  assert.equal((await h.webhook(e)).body,'ok');
  assert.equal(h.licenses()[0][1].lang,'en');
});
test('Stripe fetch outage leaves nothing issued and retry or duplicate keeps one key/email',async()=>{
  const h=harness({STRIPE_PRICE_IDS_EN:'price_Future1'}), e=paid(15);
  h.purchase(e,'price_Future1');h.failList(true);
  await assert.rejects(h.webhook(e),/synthetic Stripe outage/);
  assert.equal(h.docs.size,0);h.failList(false);
  await Promise.all([h.webhook(e),h.webhook(e)]);
  assert.equal((await h.webhook(e)).body,'already processed');
  assert.equal(h.licenses().length,1);
  assert.equal(h.mails.length,1);
});
test('interrupted issuance resumes the reserved key, reissue still honors 30 days, full refund revokes key',async()=>{
  const h=harness({STRIPE_PRICE_IDS_EN:'price_Future1'}), e=paid(16);
  h.purchase(e,'price_Future1');
  const sessionId=e.data.object.id, key='MFPRO-SAFE-TEST-FIXT';
  const session={licenseKey:key,claimedAt:Date.now()-120000,createdAt:{toMillis:()=>Date.now()-120000}};
  h.docs.set('sessions/'+sessionId, session);
  assert.equal((await h.webhook(e)).body,'ok');
  assert.equal(h.licenses()[0][0],'licenses/'+key);
  assert.equal((await h.issue(sessionId)).body.key,key);
  const result=await h.issue(sessionId);assert.equal(result.headers['Cache-Control'],'no-store');
  const refund=(refunded)=>({type:'charge.refunded',data:{object:{payment_intent:e.data.object.payment_intent,refunded}}});
  assert.equal((await h.webhook(refund(false))).status,200);
  assert.equal(h.docs.get('licenses/'+key).revoked,undefined);
  assert.equal((await h.webhook(refund(true))).body,'ok (refund recorded)');
  assert.equal(h.docs.get('licenses/'+key).revoked,true);
  session.createdAt={toMillis:()=>Date.now()-31*24*60*60*1000};
  assert.equal((await h.issue(sessionId)).body.reason,'expired');
});


test('an explicit other product or recurring price cannot issue even with a valid paid one-time Session',async()=>{
  const h=harness({STRIPE_PRICE_IDS_EN:'price_Future1,price_Future2'});
  const cases=[
    {id:'price_Future1',product:'prod_OtherApp',type:'one_time'},
    {id:'price_Future2',product:'prod_MiseEnglish',type:'recurring'}
  ];
  for(const [i,price] of cases.entries()){
    const e=paid(20+i);h.purchase(e,price);
    assert.equal((await h.webhook(e)).body,'ignored (unrelated price)');
    assert.equal((await h.issue(e.data.object.id)).status,404);
  }
  assert.equal(h.docs.size,0);assert.equal(h.mails.length,0);
  assert.deepEqual(h.priceReads,[normal.STRIPE_PRICE_ID_EN,normal.STRIPE_PRICE_ID_EN]);
});
test('absent parent ID, missing Product or type, or provider failure is retryable without a license',async()=>{
  const e=paid(22);
  for(const setup of [
    h=>{h.params.STRIPE_PRICE_ID_EN='';},
    h=>h.setParent({id:normal.STRIPE_PRICE_ID_EN,type:'one_time'}),
    h=>h.setParent({product:{id:'prod_MiseEnglish',deleted:true}}),
    h=>h.setParent(null),
    h=>h.purchase(e,{id:'price_Future1',type:'one_time'}),
    h=>h.purchase(e,{id:'price_Future1',product:'prod_MiseEnglish'}),
    h=>h.failPrice(true)
  ]){
    const h=harness({STRIPE_PRICE_IDS_EN:'price_Future1'});h.purchase(e,'price_Future1');
    setup(h);const r=await h.webhook(e);
    assert.equal(r.status,503);assert.equal(h.docs.size,0);assert.equal(h.mails.length,0);
  }
});
test('a temporary product lookup outage retries the exact same Session after metadata recovers',async()=>{
  const h=harness({STRIPE_PRICE_IDS_EN:'price_Future1'}),e=paid(23);
  h.purchase(e,'price_Future1');h.failPrice(true);
  assert.equal((await h.webhook(e)).status,503);assert.equal(h.docs.size,0);
  h.failPrice(false);
  assert.equal((await h.webhook(e)).body,'ok');
  assert.equal((await h.webhook(e)).body,'already processed');
  assert.equal(h.licenses().length,1);assert.equal(h.mails.length,1);
});
test('malformed supplemental list and provider outage do not affect old purchases or refunds',async()=>{
  const h=harness({STRIPE_PRICE_IDS_EN:'price_Future1,price_DomesticA,price_*'});
  h.failPrice(true);
  const future=paid(24);h.purchase(future,'price_Future1');
  assert.equal((await h.webhook(future)).body,'ignored (unrelated price)');
  for(const [n,id] of [[25,normal.STRIPE_PRICE_ID_EN],[26,normal.STRIPE_PRICE_ID]]){
    const e=paid(n);h.purchase(e,id);assert.equal((await h.webhook(e)).body,'ok');
    assert.equal((await h.webhook({type:'charge.refunded', data:{object:{
      refunded:true,payment_intent:e.data.object.payment_intent
    }}})).body,'ok (refund recorded)');
  }
  assert.deepEqual(h.priceReads,[]);
  assert.equal(h.licenses().length,2);
  assert(h.licenses().every(([,l])=>l.revoked));
});
