const{test}=require('node:test'),assert=require('node:assert/strict');
const{createAccountSession}=require('../client/account-session');
const{bindForegroundRenewal}=require('../client/foreground-session');
const TTL=30*86400000,NOW=1800000000000,TOKEN='A'.repeat(43);
const gate=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};};
const tick=()=>new Promise(r=>setImmediate(r));
async function fixture(){
 let gen=0,token=TOKEN,expiry=NOW+TTL,serial=0,pending=null,valid=true,network=null,ack=null,clearCount=0,saveCount=0;
 const changes=[],calls=[],persisted=[];
 const storage={
  async load(){return{generation:gen,token:valid?token:null,expiresAt:expiry};},
  async clear(){gen++;token=null;pending=null;clearCount++;return{generation:gen};},
  async save(d){assert.equal(d.generation,gen);token=d.token;expiry=d.expiresAt;valid=true;saveCount++;return{persisted:true,widgetsUpdated:true};},
  async prepareRenew(d){assert.equal(d.generation,gen);assert.equal(d.token,token);assert.ok(valid);pending={attempt:++serial,generation:gen,token};return{attempt:serial};},
  async abortRenew(d){assert.ok(valid);assert.deepEqual(d,pending);pending=null;return{retained:true};},
  async renew(d){assert.ok(valid);assert.equal(d.generation,gen);assert.equal(d.token,token);assert.equal(d.attempt,pending.attempt);persisted.push(d);if(ack)return ack;
   expiry=d.expiresAt;pending=null;return{persisted:true,widgetsUpdated:true};}
 };
 const send=async(path,opt,bearer)=>{calls.push({path,opt,bearer});if(path.endsWith('/login'))return{token:'B'.repeat(43),issuedAt:NOW+2,expiresAt:NOW+2+TTL,accountId:'b',user:'synthetic-b'};
  if(path.endsWith('/logout'))return{};
  if(path.endsWith('/renew'))return network?network():{ok:true,authenticated:true,accountId:'a',issuedAt:NOW+86400000,expiresAt:NOW+86400000+TTL};
  return{authenticated:true,accountId:token===TOKEN?'a':'b',user:'synthetic',issuedAt:NOW,expiresAt:expiry};
 };
 const session=createAccountSession({native:true,storage,send,onChange:d=>changes.push(d)});await session.me();changes.length=0;calls.length=0;
 return{session,storage,changes,calls,persisted,network:f=>network=f,ack:x=>ack=x,valid:x=>valid=x,clears:()=>clearCount,saves:()=>saveCount,token:()=>token};
}
test('renew uses one existing bearer, native attempt/issuedAt, no body/time invention or auth-notify/draft reset',async()=>{
 const f=await fixture(),n=gate();f.network(()=>n.promise);const a=f.session.renew(),b=f.session.renew();assert.equal(a,b);await tick();assert.equal(f.calls.length,1);assert.deepEqual(f.calls[0],{path:'/api/app/session/renew',opt:{method:'POST'},bearer:TOKEN});
 n.resolve({ok:true,authenticated:true,accountId:'a',issuedAt:NOW+1,expiresAt:NOW+1+TTL});assert.deepEqual(await a,{renewed:true});
 assert.equal(f.persisted.length,1);assert.equal(f.persisted[0].issuedAt,NOW+1);assert.equal(f.persisted[0].attempt,1);assert.equal(f.persisted[0].generation,0);
 assert.equal(f.session.snapshot().expiresAt,NOW+1+TTL);assert.equal(f.changes.length,0);assert.equal(f.clears(),0);assert.equal(f.saves(),0);assert.equal(f.token(),TOKEN);
});
test('lost HTTP response/503 and safely retained native failure keep old encrypted window and identity',async()=>{
 for(const failure of [Error('offline'),Object.assign(Error('service'),{status:503})]){const f=await fixture();f.network(async()=>{throw failure;});assert.deepEqual(await f.session.renew(),{renewed:false,retained:true});assert.equal(f.session.snapshot().expiresAt,NOW+TTL);assert.equal(f.session.snapshot().authenticated,true);assert.equal(f.clears(),0);assert.equal(f.changes.length,0);assert.equal(f.persisted.length,0);}
 const f=await fixture();f.ack({persisted:false,retained:true,widgetsUpdated:false,code:'PLU_SESSION_WRITE'});assert.deepEqual(await f.session.renew(),{renewed:false,retained:true});assert.equal(f.session.snapshot().expiresAt,NOW+TTL);assert.equal(f.changes.length,0);
});
test('renew rejects account/TTL/token/issuedAt spoofing before native commit, preserving only verified prior record',async()=>{
 const base={ok:true,authenticated:true,accountId:'a',issuedAt:NOW+1,expiresAt:NOW+1+TTL};
 for(const mutation of [{accountId:'other'},{issuedAt:undefined},{issuedAt:'1800000000001'},{expiresAt:NOW+2+TTL},{token:'rotated'},{authenticated:false},{expiresAt:NOW}]){
  const f=await fixture();f.network(async()=>({...base,...mutation}));assert.deepEqual(await f.session.renew(),{renewed:false,retained:true});assert.equal(f.persisted.length,0);assert.equal(f.changes.length,0);
 }
});
test('unverifiable native state cannot become RAM auth or false persisted acknowledgement, transient record not wiped',async()=>{
 const f=await fixture();f.storage.renew=async()=>null;f.storage.abortRenew=async()=>{throw{code:'PLU_SESSION_READBACK'};};await assert.rejects(f.session.renew(),/No plaintext fallback/);assert.equal(f.session.snapshot().authenticated,false);assert.equal(f.clears(),0);assert.equal(f.token(),TOKEN);
 const g=await fixture();g.network(async()=>{throw Error('offline');});g.valid(false);await assert.rejects(g.session.renew());assert.equal(g.session.snapshot().authenticated,false);assert.equal(g.clears(),0);
});
test('CURRENT renewed401 clears access, but delayed success/401 after logout/new login cannot touch newer identity',async()=>{
 const f=await fixture();f.network(async()=>{throw Object.assign(Error('revoked'),{status:401});});await assert.rejects(f.session.renew());assert.equal(f.session.snapshot().authenticated,false);assert.equal(f.clears(),1);
 for(const late401 of [false,true]){const g=await fixture(),n=gate();g.network(()=>n.promise);const old=g.session.renew();await tick();await g.session.login('synthetic-b','fixture-only');
  if(late401)n.reject(Object.assign(Error('old denial'),{status:401}));else n.resolve({ok:true,authenticated:true,accountId:'a',issuedAt:NOW+1,expiresAt:NOW+1+TTL});
  assert.equal((await old).cancelled,true);assert.equal(g.session.snapshot().accountId,'b');assert.equal(g.token(),'B'.repeat(43));assert.equal(g.persisted.length,0);assert.equal(g.clears(),1);
 }
});
test('local expiry after a lost server response blocks subsequent bearer requests, reads/me never invoke renewal',async()=>{
 const f=await fixture();await f.session.me();assert.equal(f.calls.filter(x=>x.path.endsWith('/renew')).length,0);f.calls.length=0;
 f.valid(false);await assert.rejects(f.session.request('/api/app/floor-list'));assert.equal(f.calls.length,0);assert.equal(f.session.snapshot().authenticated,false);assert.equal(f.clears(),0);
});
test('fresh password login already opens a window; web/cancelled auth never silently renews',async()=>{
 const f=await fixture();await f.session.login('synthetic-b','fixture');f.calls.length=0;assert.deepEqual(await f.session.renew({initial:true}),{renewed:false});assert.equal(f.calls.length,0);
 await f.session.cancel();assert.deepEqual(await f.session.renew(),{renewed:false});
 const web=createAccountSession({native:false,send:async()=>{throw Error('No web renewal');}});assert.deepEqual(await web.renew(),{renewed:false});
});
class Target{constructor(){this.listeners={};}addEventListener(n,f){(this.listeners[n]??=new Set()).add(f);}removeEventListener(n,f){this.listeners[n]?.delete(f);}emit(n){for(const f of this.listeners[n]||[])f();}}
test('foreground startup/resume/visibility/visible-online coalesce, no hidden/offline/timer/widget renewal',async()=>{
 const win=new Target(),doc=new Target();doc.visibilityState='visible';doc.hidden=false;const network={onLine:true},n=gate();let calls=0,reads=0;
 const account={snapshot:()=>({authenticated:false}),me:async()=>{reads++;return{authenticated:true};},renew:async({initial})=>{calls++;if(initial)await n.promise;}};
 const hook=bindForegroundRenewal({native:true,account,win,doc,network});await tick();win.emit('plu-app-foreground');win.emit('online');doc.emit('visibilitychange');assert.equal(calls,1);assert.equal(reads,1);n.resolve();await hook.initial;
 doc.hidden=true;doc.visibilityState='hidden';win.emit('online');win.emit('plu-app-foreground');await tick();assert.equal(calls,1);
 doc.hidden=false;doc.visibilityState='visible';network.onLine=false;doc.emit('visibilitychange');await tick();assert.equal(calls,1);
 network.onLine=true;win.emit('online');await tick();assert.equal(calls,2);win.emit('plu-app-foreground');await tick();assert.equal(calls,3);
 win.emit('plu-widget-open');await tick();assert.equal(calls,3);hook.dispose();win.emit('online');await tick();assert.equal(calls,3);
});
test('background-at-start/disposal/web never renew; hiding while initial validation pending fences the send',async()=>{
 const win=new Target(),doc=new Target();doc.hidden=false;doc.visibilityState='visible';const n=gate();let calls=0;
 const account={snapshot:()=>({authenticated:false}),me:()=>n.promise,renew:async()=>{calls++;}};
 const hook=bindForegroundRenewal({native:true,account,win,doc,network:{onLine:true}});doc.hidden=true;doc.visibilityState='hidden';n.resolve({authenticated:true});await hook.initial;assert.equal(calls,0);hook.dispose();
 const web=bindForegroundRenewal({native:false,account,win,doc,network:{onLine:true}});await web.initial;assert.equal(calls,0);web.dispose();
});
