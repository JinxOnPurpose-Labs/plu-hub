const{test}=require('node:test'),assert=require('node:assert/strict');const{createBadge}=require('../client/my-badge'),{decodeBadgeBase64,validateBadgeBytes}=require('../client/badge-binary');const{syntheticPng}=require('./fixtures/synthetic-png');
const auth=id=>({authenticated:true,accountId:id}),gate=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};};
function fixture(load){const made=[],revoked=[],changes=[];const c=createBadge({load,createUrl:b=>{made.push(b);return'blob:synthetic-'+made.length;},revokeUrl:u=>revoked.push(u),changed:s=>changes.push(s)});return{c,made,revoked,changes};}
test('badge binary adapter preserves synthetic PNG bytes and Android base64 whitespace, rejects non-PNG/bounds',()=>{
 const b=syntheticPng();assert.deepEqual(Buffer.from(decodeBadgeBase64(b.toString('base64').replace(/.{20}/g,'$&\n'))),b);assert.deepEqual(Buffer.from(validateBadgeBytes(new Uint8Array(b))),b);for(const x of ['<svg/>','%%%','AAAA'])assert.throws(()=>decodeBadgeBase64(x),/Invalid private/);assert.throws(()=>validateBadgeBytes(new Uint8Array(8*1024*1024+1)),/Invalid private/);
});
test('guest never fetches, only owner creates RAM object URL and clear synchronously revokes it',async()=>{
 let calls=0;const f=fixture(async()=>{calls++;return syntheticPng();});assert.equal(await f.c.open(),false);assert.equal(calls,0);f.c.auth(auth('a'));assert.equal(await f.c.open(),true);assert.equal(f.c.snapshot().url,'blob:synthetic-1');f.c.clear();assert.equal(f.c.snapshot().url,null);assert.deepEqual(f.revoked,['blob:synthetic-1']);assert.equal(f.c.snapshot().loading,false);
});
test('late binary fetch across close/logout/account switch/same-account re-login cannot create or repaint a URL',async()=>{
 for(const kind of ['close','logout','switch','relogin']){const g=gate(),f=fixture(()=>g.promise);f.c.auth(auth('a'));const p=f.c.open();if(kind==='close')f.c.clear();else{f.c.auth(null);if(kind==='switch')f.c.auth(auth('b'));if(kind==='relogin')f.c.auth(auth('a'));}g.resolve(syntheticPng());assert.equal(await p,false);assert.equal(f.made.length,0);assert.equal(f.c.snapshot().url,null);}
});
test('reload revokes previous object URL and an older response cannot replace the newer generation',async()=>{
 const g=gate();let n=0;const f=fixture(()=>++n===1?g.promise:Promise.resolve(syntheticPng()));f.c.auth(auth('a'));const old=f.c.open();await f.c.open();g.resolve(syntheticPng());await old;assert.equal(f.made.length,1);await f.c.open();assert.deepEqual(f.revoked,['blob:synthetic-1']);assert.equal(f.c.snapshot().url,'blob:synthetic-2');
});
test('401 clears badge identity, stale401 cannot clear new owner, failures never leave prior image cached',async()=>{
 let fail=false;const f=fixture(async()=>{if(fail)throw Object.assign(Error('expired'),{status:401});return syntheticPng();});f.c.auth(auth('a'));await f.c.open();fail=true;await assert.rejects(f.c.open());assert.equal(f.c.snapshot().authenticated,false);assert.equal(f.c.snapshot().url,null);assert.deepEqual(f.revoked,['blob:synthetic-1']);
 const g=gate(),h=fixture(()=>g.promise);h.c.auth(auth('a'));const p=h.c.open().catch(()=>{});h.c.auth(auth('b'));g.reject(Object.assign(Error('old'),{status:401}));await p;assert.equal(h.c.snapshot().authenticated,true);
});
