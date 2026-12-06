const{test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const java=n=>fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/xyz/xanderxx/pluhub',n+'.java'),'utf8');
test('native renewal binds attempts/identity, retains original authenticated ciphertext and uses existing key only',()=>{
 const store=java('SecureStore'),plugin=java('SecureSessionPlugin'),flow=java('SessionRenewFlow');
 const prepare=store.slice(store.indexOf('static long prepareRenew'),store.indexOf('private static PendingRenew renewal'));
 assert.ok(prepare.includes('readRecord(context)'));assert.ok(prepare.includes('record.token.equals(token)'));assert.ok(prepare.includes('System.currentTimeMillis()'));assert.ok(prepare.includes('++requestSerial'));
 assert.doesNotMatch(prepare,/erase\(|deleteKey\(|writeRecord\(|\.put/);
 assert.ok(store.includes('p.attempt!=attempt'));assert.ok(store.includes('!p.old.token.equals(token)'));assert.ok(store.includes('pendingRenew!=p||generation!=p.generation'));
 const restore=store.slice(store.indexOf('private static void restoreRenew'),store.indexOf('static SessionRenewFlow.Result renew'));
 assert.ok(restore.includes('SessionCipher.open(key(ALIAS,false)'));assert.ok(restore.includes('SessionPostcondition.require(p.old'));assert.ok(restore.includes('putString("iv",p.iv).putString("sealed",p.sealed).commit()'));assert.ok(!restore.includes('SessionCipher.seal'));assert.ok(!restore.includes('SessionRecord.create'));
 assert.ok(store.includes('writeRecord(context,next,false)'));assert.ok(store.includes('verifyRecord(context,next,p.generation)'));assert.ok(store.includes('verifyRecord(context,p.old,p.generation)'));assert.ok(store.includes('expires<p.old.expiresAt||issued<p.old.issuedAt'));
 assert.ok(flow.indexOf('restore.run();verifyOld.run();')<flow.indexOf('new Result(false,false,code)'));
 for(const field of ['generation','attempt','issuedAt','expiresAt'])assert.ok(plugin.includes(`BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("${field}"))`));
 assert.ok(!plugin.includes('error.getMessage()'));assert.ok(!plugin.includes('put("startedAt"'));assert.ok(!plugin.includes('put("deadline"'));
});
test('native real resume and widget local/canonical bounds are wired; widget readers cannot renew',()=>{
 const activity=java('MainActivity'),views=java('WidgetViews'),state=java('WidgetState'),policy=java('WidgetPolicy');
 assert.match(activity,/onResume\(\)[\s\S]*super.onResume\(\)/);assert.ok(activity.includes("window.dispatchEvent(new Event('plu-app-foreground'))"));
 assert.ok(views.includes('scheduleExpiry(context,session.localDeadline)'));assert.ok(state.includes('if(!SecureStore.current(context,session))return null;'));
 assert.ok(state.includes('session.record,data.getLong("fetched")'));assert.ok(policy.includes('session.valid(now)&&snapshotValid('));
 assert.ok(state.includes('me.getLong("expiresAt")!=session.expiresAt'));for(const n of ['WidgetRefresh','WidgetState','WidgetViews'])assert.ok(!java(n).includes('/session/renew'));
});
