const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const native=name=>fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/xyz/xanderxx/pluhub',name+'.java'),'utf8');

test('secure save wires both numeric bridge fields to strict parsing without weakening storage fences',()=>{
 const plugin=native('SecureSessionPlugin'),store=native('SecureStore');
 for(const field of ['generation','expiresAt']){
  assert.ok(plugin.includes(`BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("${field}"))`));
  assert.ok(!plugin.includes(`call.getLong("${field}")`));
 }
 assert.ok(plugin.includes('SecureStore.save(getContext(),call.getString("token"),expires,expected)'));
 assert.ok(plugin.includes('call.reject("Secure session could not be saved")'));
 assert.ok(store.includes('expected!=generation||!SessionPolicy.valid(token,expires,System.currentTimeMillis())'));
 assert.ok(store.includes('SessionCipher.seal(key(ALIAS,true)'));
 assert.ok(store.includes('ALIAS="plu-session-aes-v1"'));
 assert.ok(store.includes('data.getLong("expiresAt")')); // JSONObject getter is not PluginCall.getLong.
 const gradle=fs.readFileSync(path.join(__dirname,'../android/app/build.gradle'),'utf8');
 assert.match(gradle,/testImplementation 'org\.json:json:20260814'/);
 assert.doesNotMatch(gradle,/(?<!test)\bimplementation ['"]org\.json:json:/i);
});
