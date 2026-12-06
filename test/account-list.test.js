const{test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const{createApp}=require('../src/server'),{createStore}=require('../src/db');
const rows=[{id:11,text:'  00042 水菜 🥬 ',checked:true},{id:12,text:'',checked:false}];
const owner=user=>crypto.createHash('sha256').update('plu-account-v1\0'+user).digest('hex');
async function fixture(t,{filename=':memory:',user='synthetic-a',now=()=>Date.now()}={}){
 const store=createStore(filename),app=createApp({store,user,password:'synthetic-password',sessionSecret:'synthetic-only',production:false,now});const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base=`http://127.0.0.1:${server.address().port}`;
 t.after(async()=>{app.locals.closeStreams();server.closeAllConnections();await new Promise(r=>server.close(r));store.close();});
 const call=(url,{token,method='GET',data,headers={}}={})=>fetch(base+url,{method,headers:{'User-Agent':'Synthetic desktop',...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{}),...headers},body:data?JSON.stringify(data):undefined,redirect:'manual'});
 const login=async()=>{const r=await call('/api/app/login',{method:'POST',data:{username:user,password:'synthetic-password'}});assert.equal(r.status,200);return r.json();};return{store,call,login};
}
test('private CAS list preserves Unicode/order/checked; no catalogue/audit change or text leakage',async t=>{
 const f=await fixture(t),auth=await f.login(),revision=f.store.revision(),audit=f.store.listAudit();assert.equal((await f.call('/api/app/floor-list')).status,401);
 let r=await f.call('/api/app/floor-list',{token:auth.token});assert.match(r.headers.get('cache-control'),/no-store/);assert.equal((await r.json()).revision,0);
 r=await f.call('/api/app/floor-list',{token:auth.token,method:'PUT',data:{revision:0,rows}});assert.equal(r.status,200);assert.equal((await r.json()).revision,1);
 r=await f.call('/api/app/floor-list',{token:auth.token,method:'PUT',data:{revision:0,rows:[{id:1,text:'Different client',checked:false}]}});assert.equal(r.status,409);assert.equal((await r.json()).rows,undefined);
 assert.deepEqual((await(await f.call('/api/app/floor-list',{token:auth.token})).json()).rows,rows);assert.equal(f.store.revision(),revision);assert.deepEqual(f.store.listAudit(),audit);assert.equal(JSON.stringify(await(await f.call('/api/items')).json()).includes('水菜'),false);
});
test('ownership cannot be supplied/forged; validation atomic and bounded',async t=>{
 const f=await fixture(t),a=await f.login();for(const data of [{revision:0,rows,owner:'someone'},{revision:-1,rows},{revision:0,rows:[...rows,rows[0]]},{revision:0,rows:[{id:1,text:'x'.repeat(1001),checked:false}]},{revision:0,rows:[{id:1,text:'x',checked:'yes'}]}])assert.equal((await f.call('/api/app/floor-list',{token:a.token,method:'PUT',data})).status,400);
 const foreign=crypto.randomBytes(32).toString('base64url');f.store.db.prepare('INSERT INTO app_sessions(token_hash,expires_at,account_id,created_at) VALUES(?,?,?,?)').run(crypto.createHash('sha256').update(foreign).digest('hex'),Date.now()+100000,owner('synthetic-b'),Date.now());assert.equal((await f.call('/api/app/floor-list',{token:foreign})).status,401);assert.equal((await(await f.call('/api/app/floor-list',{token:a.token})).json()).revision,0);
});
test('30-day absolute expiry, revocation and legacy unbound rejection do not delete saved lists',async t=>{
 let clock=1700000000000;const f=await fixture(t,{now:()=>clock}),a=await f.login();assert.equal(a.expiresAt-clock,30*24*60*60*1000);await f.call('/api/app/floor-list',{token:a.token,method:'PUT',data:{revision:0,rows}});
 clock=a.expiresAt-1;assert.equal((await f.call('/api/app/me',{token:a.token})).status,200);clock++;assert.equal((await f.call('/api/app/me',{token:a.token})).status,401);const b=await f.login();assert.deepEqual((await(await f.call('/api/app/floor-list',{token:b.token})).json()).rows,rows);await f.call('/api/app/logout',{token:b.token,method:'POST'});assert.equal((await f.call('/api/app/me',{token:b.token})).status,401);assert.equal(f.store.db.prepare('SELECT count(*) n FROM account_floor_lists').get().n,1);
 const legacy=crypto.randomBytes(32).toString('base64url');f.store.db.prepare('INSERT INTO app_sessions(token_hash,expires_at) VALUES(?,?)').run(crypto.createHash('sha256').update(legacy).digest('hex'),clock+100000);assert.equal((await f.call('/api/app/me',{token:legacy})).status,401);
});
test('web saved list requires desktop, verified cookie, same origin and CSRF, consistent account owner',async t=>{
 const f=await fixture(t);const response=await f.call('/api/login',{method:'POST',data:{username:'synthetic-a',password:'synthetic-password'}}),cookie=response.headers.get('set-cookie').split(';')[0],csrf=(await response.json()).csrf;
 for(const headers of [{'Cookie':cookie},{Cookie:cookie,'X-CSRF-Token':csrf,Origin:'https://other.invalid'},{Cookie:cookie,'X-CSRF-Token':csrf,'User-Agent':'Android Mobile'}])assert.equal((await f.call('/api/floor-list',{method:'PUT',data:{revision:0,rows},headers})).status,403);
 assert.equal((await f.call('/api/floor-list',{method:'PUT',data:{revision:0,rows},headers:{Cookie:cookie,'X-CSRF-Token':csrf}})).status,200);const auth=await f.login();assert.deepEqual((await(await f.call('/api/app/floor-list',{token:auth.token})).json()).rows,rows);
});
test('additive schema migration keeps catalogue history/sequence and unknown metadata tables; backup/reopen retains account data',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'plu-private-fixture-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const file=path.join(dir,'fixture.db'),s=createStore(file);s.createItem({name:'Synthetic',plu:'4001',cat:'fruit'},'fixture');s.db.exec("DROP TABLE app_sessions;CREATE TABLE app_sessions(token_hash TEXT PRIMARY KEY,expires_at INTEGER NOT NULL);CREATE TABLE custom_metadata(value TEXT);INSERT INTO custom_metadata VALUES('fixture');INSERT INTO app_sessions(token_hash,expires_at) VALUES('legacy',1)");const before={items:s.listItems(),audit:s.listAudit(),revision:s.revision(),seq:s.db.prepare('SELECT * FROM sqlite_sequence').all()};await s.db.backup(path.join(dir,'backup.db'));s.close();const f=await fixture(t,{filename:file});assert.deepEqual({items:f.store.listItems(),audit:f.store.listAudit(),revision:f.store.revision(),seq:f.store.db.prepare('SELECT * FROM sqlite_sequence').all()},before);assert.equal(f.store.db.prepare('SELECT value FROM custom_metadata').get().value,'fixture');const a=await f.login();await f.call('/api/app/floor-list',{token:a.token,method:'PUT',data:{revision:0,rows}});const reader=createStore(file);assert.deepEqual(JSON.parse(reader.db.prepare('SELECT rows_json FROM account_floor_lists WHERE account_id=?').get(owner('synthetic-a')).rows_json),rows);reader.close();
});

test('native account sessions and lists survive reinitializing backend against the same SQLite file',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'plu-restart-fixture-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const filename=path.join(dir,'fixture.db'),a=await fixture(t,{filename}),login=await a.login();await a.call('/api/app/floor-list',{token:login.token,method:'PUT',data:{revision:0,rows}});const b=await fixture(t,{filename});assert.equal((await b.call('/api/app/me',{token:login.token})).status,200);assert.deepEqual((await(await b.call('/api/app/floor-list',{token:login.token})).json()).rows,rows);await b.call('/api/app/logout',{token:login.token,method:'POST'});assert.equal((await a.call('/api/app/me',{token:login.token})).status,401);
});
test('native login issuedAt is the exact inserted server timestamp and bounded interval',async t=>{
 let clock=1800000000000;const f=await fixture(t,{now:()=>clock}),a=await f.login();
 const row=f.store.db.prepare('SELECT created_at,expires_at FROM app_sessions WHERE token_hash=?').get(crypto.createHash('sha256').update(a.token).digest('hex'));
 assert.equal(a.issuedAt,row.created_at);assert.equal(a.expiresAt,row.expires_at);assert.equal(a.expiresAt-a.issuedAt,30*24*60*60*1000);
 assert.equal((await f.call('/api/app/me',{token:a.token})).status,200);
});
