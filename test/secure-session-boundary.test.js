const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const native=name=>fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/xyz/xanderxx/pluhub',name+'.java'),'utf8');

test('secure save wires both numeric bridge fields to strict parsing without weakening storage fences',()=>{
 const plugin=native('SecureSessionPlugin'),store=native('SecureStore');
 for(const field of ['generation','expiresAt','issuedAt']){
  assert.ok(plugin.includes(`BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("${field}"))`));
  assert.ok(!plugin.includes(`call.getLong("${field}")`));
 }
 assert.ok(plugin.includes('SecureStore.save(getContext(),call.getString("token"),issued,expires,expected)'));
 assert.ok(plugin.includes('call.reject("Secure session could not be saved",error.code)'));
 assert.ok(plugin.includes('SessionSaveFlow.run('));
 assert.ok(plugin.includes('SecureStore.verifySaved(getContext(),call.getString("token"),issued,expires,expected)'));
 assert.ok(plugin.includes('result.put("persisted",true)'));
 const flow=native('SessionSaveFlow');assert.equal((flow.match(/verify.run\(\)/g)||[]).length,2);
 const readback=store.slice(store.indexOf('static void verifySaved'),store.indexOf('static boolean current'));
 assert.ok(store.includes('SessionCipher.open(key(ALIAS,false)'));
 assert.ok(readback.includes('verifyRecord('));
 assert.ok(store.includes('SessionPostcondition.require('));
 assert.ok(!readback.includes('erase('));assert.ok(!readback.includes('deleteKey('));
 assert.ok(store.includes('expectedGeneration!=generation'));
 assert.ok(native('SessionAnchor').includes('expected!=current||expected!=generation'));
 assert.ok(store.includes('SessionRecord.create(token,issued,expires,start,now)'));
 assert.ok(store.includes('loginAnchor.require(expected,generation,now)'));
 assert.ok(store.includes('loginAnchor.arm(generation,System.currentTimeMillis())'));
 assert.ok(native('SessionRecord').includes('SessionTiming.validSaved('));
 assert.ok(store.includes('key(ALIAS,createKey)'));
 assert.ok(store.includes('loginRecord(token,issued,expires,expected),true)'));
 assert.ok(store.includes('SessionCipher.seal(secret,'));
 assert.ok(store.indexOf('PLU_SESSION_PRIVATE_CLEAR')<store.indexOf('putString("iv"'));
 assert.ok(store.includes('PLU_SESSION_WRITE'));
 assert.ok(!plugin.includes('error.getMessage()'));
 assert.ok(store.includes('ALIAS="plu-session-aes-v1"'));
 assert.ok(native('SessionRecord').includes('data.getLong("expiresAt")')); // JSONObject getter is not PluginCall.getLong.
 const gradle=fs.readFileSync(path.join(__dirname,'../android/app/build.gradle'),'utf8');
 assert.match(gradle,/testImplementation 'org\.json:json:20260814'/);
 assert.doesNotMatch(gradle,/(?<!test)\bimplementation ['"]org\.json:json:/i);
});
