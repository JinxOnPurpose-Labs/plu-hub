const{test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const{createApp}=require('../src/server'),{createStore}=require('../src/db');
const item={name:'Synthetic private only <img src=x onerror=alert(1)>',es:'Nombre privado sintético',plu:'000042',code_type:'code128',cat:'dry',organic:'',storage:'ambient',locations:['counter'],sale_unit:'each',aliases:['Synthetic alias']};
async function fixture(t){let clock=1800000000000;const store=createStore(':memory:'),app=createApp({store,user:'fixture-owner',password:'synthetic-password',sessionSecret:'test-only',production:false,now:()=>clock}),server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(async()=>{app.locals.closeStreams();server.closeAllConnections();await new Promise(r=>server.close(r));store.close();});const base=`http://127.0.0.1:${server.address().port}`;
 const call=(path,{method='GET',data,token,headers={},raw}={})=>fetch(base+path,{method,headers:{'User-Agent':'Synthetic Desktop',...(token?{Authorization:'Bearer '+token}:{}),...(data!==undefined||raw?{'Content-Type':'application/json'}:{}),...headers},body:raw??(data===undefined?undefined:JSON.stringify(data))});
 const login=async()=>{const r=await call('/api/app/login',{method:'POST',data:{username:'fixture-owner',password:'synthetic-password'}});return r.json();};return{store,call,login,setClock:x=>clock=x};}
test('hidden CRUD is independently owned, exact-code and CAS bounded without any public side effects',async t=>{
 const f=await fixture(t),a=await f.login();f.store.createItem({name:'Synthetic public',plu:'000042',code_type:'code128',cat:'dry'});const before={items:f.store.listItems(),revision:f.store.revision(),audit:f.store.listAudit(),seq:f.store.db.prepare('SELECT * FROM sqlite_sequence').all()};
 let r=await f.call('/api/app/hidden-items',{token:a.token,method:'POST',data:item});assert.equal(r.status,201);assert.match(r.headers.get('cache-control'),/no-store.*private/);const saved=await r.json();assert.equal(saved.plu,'000042');assert.equal(saved.es,item.es);assert.equal(saved.account_id,undefined);assert.equal(saved.revision,1);
 assert.equal((await f.call('/api/app/hidden-items',{token:a.token,method:'POST',data:item})).status,409);
 r=await f.call('/api/app/hidden-items/'+saved.id,{token:a.token,method:'PATCH',data:{...item,name:'Synthetic changed',revision:1}});assert.equal(r.status,200);assert.equal((await r.json()).revision,2);
 assert.equal((await f.call('/api/app/hidden-items/'+saved.id,{token:a.token,method:'PATCH',data:{...item,revision:1}})).status,409);
 assert.equal((await f.call('/api/app/hidden-items/'+saved.id,{token:a.token,method:'DELETE',data:{revision:1}})).status,409);
 assert.equal((await(await f.call('/api/app/hidden-items',{token:a.token})).json()).items.length,1);
 assert.deepEqual({items:f.store.listItems(),revision:f.store.revision(),audit:f.store.listAudit(),seq:f.store.db.prepare('SELECT * FROM sqlite_sequence').all()},before);
 for(const path of ['/api/items','/api/health','/api/app/audit']){const r=await f.call(path,{token:a.token});assert.equal((await r.text()).includes('Synthetic changed'),false);}
 assert.equal((await f.call('/api/app/hidden-items/'+saved.id,{token:a.token,method:'DELETE',data:{revision:2}})).status,200);assert.deepEqual((await(await f.call('/api/app/hidden-items',{token:a.token})).json()).items,[]);
});
test('unauthenticated/malformed/unknown private paths never cache, private body fields cannot supply owner/photo/revision/id',async t=>{
 const f=await fixture(t),a=await f.login();for(const prefix of ['/api/hidden-items','/api/app/hidden-items'])for(const method of ['GET','POST','PATCH','DELETE']){const r=await f.call(prefix+(method==='PATCH'||method==='DELETE'?'/00000000-0000-4000-8000-000000000000':''),{method,data:method==='GET'?undefined:item});assert.ok([401,404].includes(r.status));assert.match(r.headers.get('cache-control'),/no-store/);}
 for(const bad of [{...item,owner:'x'},{...item,account_id:'x'},{...item,accountId:'x'},{...item,photo:'/photos/foo.png'},{...item,id:1},{...item,revision:1},{...item,aliases:['x'.repeat(41)]},{...item,es:'x'.repeat(121)},{...item,name:'bad\ncontrol'}])assert.equal((await f.call('/api/app/hidden-items',{token:a.token,method:'POST',data:bad})).status,400);
 const malformed=await f.call('/api/hidden-items',{method:'POST',raw:'{broken'});assert.equal(malformed.status,400);assert.match(malformed.headers.get('cache-control'),/no-store, private/);
 assert.deepEqual((await(await f.call('/api/app/hidden-items',{token:a.token})).json()).items,[]);
});
test('foreign native sessions and IDs, expired/revoked and unbound legacy sessions fail closed without deleting private data',async t=>{
 const f=await fixture(t),a=await f.login();const saved=await(await f.call('/api/app/hidden-items',{token:a.token,method:'POST',data:item})).json();
 const foreignOwner=crypto.createHash('sha256').update('plu-account-v1\0different-owner').digest('hex');const id=crypto.randomUUID();f.store.db.prepare('INSERT INTO account_hidden_items(account_id,id,plu,revision,item_json,updated_at) VALUES(?,?,?,1,?,?)').run(foreignOwner,id,'000042',JSON.stringify({...item,name:'Foreign synthetic'}),1800000000000);
 assert.equal((await f.call('/api/app/hidden-items/'+id,{token:a.token,method:'PATCH',data:{...item,revision:1}})).status,404);assert.equal((await f.call('/api/app/hidden-items/'+id,{token:a.token,method:'DELETE',data:{revision:1}})).status,404);
 const foreign=crypto.randomBytes(32).toString('base64url');f.store.db.prepare('INSERT INTO app_sessions(token_hash,expires_at,account_id,created_at) VALUES(?,?,?,?)').run(crypto.createHash('sha256').update(foreign).digest('hex'),1800000100000,foreignOwner,1800000000000);assert.equal((await f.call('/api/app/hidden-items',{token:foreign})).status,401);
 f.setClock(a.expiresAt);assert.equal((await f.call('/api/app/hidden-items',{token:a.token})).status,401);const b=await f.login();assert.equal((await(await f.call('/api/app/hidden-items',{token:b.token})).json()).items[0].id,saved.id);await f.call('/api/app/logout',{token:b.token,method:'POST'});assert.equal((await f.call('/api/app/hidden-items',{token:b.token})).status,401);
 assert.equal(f.store.db.prepare('SELECT count(*) n FROM account_hidden_items').get().n,2);
});
test('web owner private routes enforce cookie/CSRF/origin and existing desktop policy with native/web ownership parity',async t=>{
 const f=await fixture(t);const r=await f.call('/api/login',{method:'POST',data:{username:'fixture-owner',password:'synthetic-password'}}),cookie=r.headers.get('set-cookie').split(';')[0],csrf=(await r.json()).csrf;
 for(const headers of [{Cookie:cookie},{Cookie:cookie,'X-CSRF-Token':csrf,Origin:'https://foreign.invalid'},{Cookie:cookie,'X-CSRF-Token':csrf,'User-Agent':'Android Mobile'}])assert.equal((await f.call('/api/hidden-items',{method:'POST',data:item,headers})).status,403);
 const headers={Cookie:cookie,'X-CSRF-Token':csrf};assert.equal((await f.call('/api/hidden-items',{method:'POST',data:item,headers})).status,201);const a=await f.login();assert.equal((await(await f.call('/api/app/hidden-items',{token:a.token})).json()).items[0].plu,item.plu);
 await f.call('/api/logout',{method:'POST',headers:{Cookie:cookie}});assert.equal((await f.call('/api/hidden-items',{headers})).status,401);
});
test('private mutations never emit catalogue SSE changes or extend native session windows',async t=>{
 const f=await fixture(t),a=await f.login();const stream=await f.call('/api/events'),reader=stream.body.getReader();const initial=await reader.read();assert.match(new TextDecoder().decode(initial.value),/event: catalog/);
 const before=f.store.db.prepare('SELECT expires_at,created_at,renewed_at FROM app_sessions').get();await f.call('/api/app/hidden-items',{token:a.token,method:'POST',data:item});
 const next=reader.read();const result=await Promise.race([next,new Promise(r=>setTimeout(()=>r('no-public-event'),150))]);assert.equal(result,'no-public-event');await reader.cancel();await next;assert.deepEqual(f.store.db.prepare('SELECT expires_at,created_at,renewed_at FROM app_sessions').get(),before);
});
test('private row bound cap and explicit deletion do not alter other owner or public data',async t=>{
 const f=await fixture(t),a=await f.login();const owner=crypto.createHash('sha256').update('plu-account-v1\0fixture-owner').digest('hex');const insert=f.store.db.prepare('INSERT INTO account_hidden_items(account_id,id,plu,revision,item_json,updated_at) VALUES(?,?,?,1,?,?)');f.store.db.transaction(()=>{for(let i=0;i<1000;i++)insert.run(owner,crypto.randomUUID(),String(i),JSON.stringify(item),1800000000000);})();
 assert.equal((await f.call('/api/app/hidden-items',{token:a.token,method:'POST',data:{...item,plu:'009999',code_type:'code128'}})).status,400);assert.equal(f.store.countItems(),0);assert.equal(f.store.listAudit().length,0);
});
test('saved private rows survive protected SQLite backup/reopen without client-selected ownership',async t=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'plu-hidden-synthetic-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const db=path.join(dir,'synthetic.db'),s=createStore(db);const owner='synthetic-owner-derived',id=crypto.randomUUID();s.db.prepare('INSERT INTO account_hidden_items(account_id,id,plu,revision,item_json,updated_at) VALUES(?,?,?,1,?,?)').run(owner,id,item.plu,JSON.stringify(item),1800000000000);await s.db.backup(path.join(dir,'synthetic-backup.db'));s.close();
 const reopened=createStore(db),backup=createStore(path.join(dir,'synthetic-backup.db'));for(const x of [reopened,backup]){const row=x.db.prepare('SELECT item_json FROM account_hidden_items WHERE account_id=? AND id=?').get(owner,id);assert.deepEqual(JSON.parse(row.item_json),item);assert.equal(x.db.prepare('SELECT item_json FROM account_hidden_items WHERE account_id=? AND id=?').get('foreign',id),undefined);assert.equal(x.countItems(),0);x.close();}
 assert.equal(fs.statSync(db).mode&0o077,0);
});
