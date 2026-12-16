const{test}=require('node:test'),assert=require('node:assert/strict');
const{createHiddenItems}=require('../client/hidden-items');
const gate=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};};
const owner=id=>({authenticated:true,accountId:id});
const rows=[{id:'synthetic-private',name:'Synthetic hidden',plu:'00042',revision:1}];
test('no private requests before authentication and logout/account switch erase RAM immediately',async()=>{
 let calls=0;const c=createHiddenItems({api:async()=>{calls++;return{items:rows};}});await c.refresh();assert.equal(calls,0);await assert.rejects(c.save({}),/Sign in/);c.auth(owner('a'));await c.refresh();assert.equal(c.snapshot().items.length,1);c.auth(owner('b'));assert.deepEqual(c.snapshot().items,[]);await c.refresh();c.auth(null);assert.deepEqual(c.snapshot(),{authenticated:false,items:[]});
});
test('late loads cannot repaint after logout, re-login to same identity or switch',async()=>{
 for(const next of [null,owner('b'),owner('a')]){const g=gate();const c=createHiddenItems({api:()=>g.promise});c.auth(owner('a'));const pending=c.refresh();c.auth(null);if(next)c.auth(next);g.resolve({items:rows});await pending;assert.deepEqual(c.snapshot().items,[]);}
});
test('stale save/delete responses cannot refresh or repaint post-logout',async()=>{
 for(const method of ['save','remove']){let calls=0;const g=gate(),c=createHiddenItems({api:()=>{calls++;return g.promise;}});c.auth(owner('a'));const pending=method==='save'?c.save({name:'Synthetic'}):c.remove(rows[0]);c.auth(null);g.resolve({id:'late'});assert.equal(await pending,false);assert.equal(calls,1);assert.deepEqual(c.snapshot(),{authenticated:false,items:[]});}
});
test('an older load loses to the newest load and network errors clear fetched private contents',async()=>{
 const g=gate();let n=0;const c=createHiddenItems({api:()=>++n===1?g.promise:Promise.resolve({items:rows})});c.auth(owner('a'));const old=c.refresh();await c.refresh();g.resolve({items:[{name:'old'}]});await old;assert.equal(c.snapshot().items[0].name,'Synthetic hidden');
 let fail=false;const d=createHiddenItems({api:async()=>{if(fail)throw Error('offline');return{items:rows};}});d.auth(owner('a'));await d.refresh();fail=true;await assert.rejects(d.refresh());assert.deepEqual(d.snapshot().items,[]);
});
test('401 on private writes clears identity, stale401 never clears a newer account',async()=>{
 const c=createHiddenItems({api:async()=>{throw Object.assign(Error('expired'),{status:401});}});c.auth(owner('a'));await assert.rejects(c.save({}));assert.deepEqual(c.snapshot(),{authenticated:false,items:[]});
 const g=gate(),d=createHiddenItems({api:()=>g.promise});d.auth(owner('a'));const pending=d.save({}).catch(()=>{});d.auth(owner('b'));g.reject(Object.assign(Error('old401'),{status:401}));await pending;assert.equal(d.snapshot().authenticated,true);
});
