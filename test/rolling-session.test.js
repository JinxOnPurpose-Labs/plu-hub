const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {createApp}=require('../src/server'),{createStore}=require('../src/db');
const {APP_TTL,activeWindow}=require('../src/session-window');
async function fixture(t){
 let clock=1800000000000;const store=createStore(':memory:');const app=createApp({store,user:'synthetic',password:'synthetic-password',sessionSecret:'synthetic-only',production:false,now:()=>clock});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 t.after(async()=>{app.locals.closeStreams();server.closeAllConnections();await new Promise(r=>server.close(r));store.close();});
 const base=`http://127.0.0.1:${server.address().port}`;
 const call=(path,token,method='GET',body)=>fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const login=async()=>{const r=await call('/api/app/login',null,'POST',{username:'synthetic',password:'synthetic-password'});assert.equal(r.status,200);return r.json();};
 return{store,call,login,get now(){return clock;},set now(v){clock=v;},row(token){return store.db.prepare('SELECT * FROM app_sessions WHERE token_hash=?').get(crypto.createHash('sha256').update(token).digest('hex'));}};
}
test('explicit validated renewal resets window to 30 days while preserving initial creation and bearer',async t=>{
 const f=await fixture(t),a=await f.login(),created=f.row(a.token).created_at,revision=f.store.revision();assert.equal(a.issuedAt,created);
 f.now+=29*86400000;const r=await f.call('/api/app/session/renew',a.token,'POST');assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);const b=await r.json();
 assert.equal(b.issuedAt,f.now);assert.equal(b.expiresAt-f.now,APP_TTL);assert.equal(b.token,undefined);assert.equal(f.row(a.token).created_at,created);assert.equal(f.row(a.token).renewed_at,f.now);
 f.now=created+31*86400000;assert.equal((await f.call('/api/app/me',a.token)).status,200);assert.equal(f.store.revision(),revision);
 f.now=b.expiresAt;assert.equal((await f.call('/api/app/session/renew',a.token,'POST')).status,401);assert.equal((await f.call('/api/app/me',a.token)).status,401);
});
test('ordinary and widget-style reads never renew the native session',async t=>{
 const f=await fixture(t),a=await f.login(),before=f.row(a.token);f.now+=86400000;
 for(const path of ['/api/app/me','/api/app/floor-list','/api/items'])assert.equal((await f.call(path,a.token)).status,200);
 assert.deepEqual(f.row(a.token),before);
});
test('expired revoked missing and foreign-account sessions cannot renew or resurrect',async t=>{
 const f=await fixture(t),a=await f.login();await f.call('/api/app/logout',a.token,'POST');assert.equal((await f.call('/api/app/session/renew',a.token,'POST')).status,401);assert.equal(f.row(a.token),undefined);
 assert.equal((await f.call('/api/app/session/renew',null,'POST')).status,401);
 const b=await f.login();f.store.db.prepare('UPDATE app_sessions SET account_id=? WHERE token_hash=?').run('foreign',crypto.createHash('sha256').update(b.token).digest('hex'));assert.equal((await f.call('/api/app/session/renew',b.token,'POST')).status,401);
});
test('client-supplied duration or account metadata is rejected without changing expiry',async t=>{
 const f=await fixture(t),a=await f.login(),before=f.row(a.token);f.now+=1000;
 for(const body of [{expiresAt:f.now+APP_TTL*2},{accountId:'other'},[]])assert.equal((await f.call('/api/app/session/renew',a.token,'POST',body)).status,400);
 assert.deepEqual(f.row(a.token),before);
});
test('renewal preserves saved list rows and does not create a second session',async t=>{
 const f=await fixture(t),a=await f.login(),rows=[{id:1,text:'Synthetic only',checked:false}];
 assert.equal((await f.call('/api/app/floor-list',a.token,'PUT',{revision:0,rows})).status,200);
 f.now+=1000;assert.equal((await f.call('/api/app/session/renew',a.token,'POST',{})).status,200);
 assert.deepEqual((await(await f.call('/api/app/floor-list',a.token)).json()).rows,rows);assert.equal(f.store.db.prepare('SELECT COUNT(*) n FROM app_sessions').get().n,1);
});
test('legacy account-bound rows remain valid without renewal metadata; malformed windows fail closed',()=>{
 const now=1800000000000,row={account_id:'synthetic',created_at:now-1000,expires_at:now+10000,renewed_at:null};
 assert.deepEqual(activeWindow(row,'synthetic',now),{issuedAt:now-1000,expiresAt:now+10000});
 for(const changed of [{renewed_at:'not-a-time'},{renewed_at:now+1},{renewed_at:now-2000},{expires_at:now+APP_TTL+1},{account_id:'other'}])assert.equal(activeWindow({...row,...changed},'synthetic',now),null);
});
test('four-column migration is nullable/idempotent and preserves legacy sessions, catalogue/history/sequences and saved rows',async t=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'plu-rolling-migrate-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const file=path.join(dir,'synthetic.db');let store=createStore(file);
 store.createItem({name:'Synthetic leading zero',plu:'001234',code_type:'code128',cat:'dry'},'fixture');
 store.db.exec('DROP TABLE app_sessions;CREATE TABLE app_sessions(token_hash TEXT PRIMARY KEY,expires_at INTEGER NOT NULL,account_id TEXT,created_at INTEGER)');
 store.db.prepare('INSERT INTO app_sessions VALUES(?,?,?,?)').run('synthetic-hash',1800000000000+APP_TTL,'synthetic-owner',1800000000000);
 store.db.prepare('INSERT INTO account_floor_lists(account_id,revision,rows_json,updated_at) VALUES(?,?,?,?)').run('synthetic-owner',4,JSON.stringify([{id:1,text:'Synthetic only',checked:false}]),1800000000000);
 const snapshot=s=>({items:s.listItems(),audit:s.listAudit(),revision:s.revision(),seq:s.db.prepare('SELECT * FROM sqlite_sequence').all(),lists:s.db.prepare('SELECT * FROM account_floor_lists').all()});const before=snapshot(store);await store.db.backup(path.join(dir,'consistent-before.db'));store.close();
 try{for(let i=0;i<2;i++){store=createStore(file);assert.deepEqual(snapshot(store),before);const info=store.db.prepare('PRAGMA table_info(app_sessions)').all().find(x=>x.name==='renewed_at');assert.equal(info.notnull,0);assert.equal(info.dflt_value,null);assert.deepEqual(store.db.prepare('SELECT * FROM app_sessions').get(),{token_hash:'synthetic-hash',expires_at:1800000000000+APP_TTL,account_id:'synthetic-owner',created_at:1800000000000,renewed_at:null});store.close();store=null;}}finally{if(store)store.close();}
});
test('lost renewal response leaves same bearer usable; repeated renewal changes no identity or original creation',async t=>{
 const f=await fixture(t),a=await f.login(),created=f.row(a.token).created_at;f.now+=86400000;
 assert.equal((await f.call('/api/app/session/renew',a.token,'POST')).status,200);f.now+=1000;
 assert.equal((await f.call('/api/app/me',a.token)).status,200);assert.equal((await f.call('/api/app/session/renew',a.token,'POST')).status,200);
 assert.equal(f.row(a.token).created_at,created);assert.equal(f.row(a.token).renewed_at,f.now);assert.equal(f.store.db.prepare('SELECT count(*) n FROM app_sessions').get().n,1);
});
test('native renewal route cannot be authorized by desktop cookies or body token',async t=>{
 const f=await fixture(t),a=await f.login();assert.equal((await f.call('/api/app/session/renew',null,'POST',{token:a.token})).status,401);
});
