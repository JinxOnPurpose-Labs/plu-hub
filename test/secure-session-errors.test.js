const {test}=require('node:test'),assert=require('node:assert/strict');
const {secureSessionFailureMessage}=require('../client/secure-session-errors');
const {createAccountSession}=require('../client/account-session');
test('native stage diagnostics expose only fixed allowlisted codes, never raw exception fields',()=>{
 const message=secureSessionFailureMessage({code:'PLU_SESSION_ENCRYPT',message:'SYNTHETIC_SECRET_EXCEPTION',stack:'SYNTHETIC_SECRET_STACK'});
 assert.match(message,/PLU_SESSION_ENCRYPT/);assert.match(message,/No plaintext fallback/);assert.doesNotMatch(message,/SYNTHETIC_SECRET/);
 for(const error of [null,{},Error('SYNTHETIC_SECRET'),{code:'SYNTHETIC_SECRET_EXCEPTION'}]){
  const safe=secureSessionFailureMessage(error);assert.match(safe,/PLU_SESSION_UNAVAILABLE/);assert.doesNotMatch(safe,/SYNTHETIC_SECRET/);
 }
 assert.match(secureSessionFailureMessage({code:'UNIMPLEMENTED'}),/PLU_SESSION_BRIDGE/);
});
test('coded storage failure still revokes issued session and cannot authenticate or persist plaintext',async()=>{
 let revocations=0;const storage={clear:async()=>({generation:1}),save:async()=>{throw Object.assign(Error('SYNTHETIC_SECRET_EXCEPTION'),{code:'PLU_SESSION_TIME_RANGE'});}};
 const session=createAccountSession({native:true,storage,send:async path=>{
  if(path.endsWith('/logout')){revocations++;return{ok:true};}
  return{token:'SYNTHETIC_TOKEN_NOT_VALID',expiresAt:1800000000000,accountId:'synthetic'};
 }});
 await assert.rejects(session.login('synthetic','synthetic-password'),error=>/PLU_SESSION_TIME_RANGE/.test(error.message)&&!error.message.includes('SYNTHETIC_SECRET'));
 assert.equal(session.snapshot().authenticated,false);assert.equal(revocations,1);
});
test('optional widget warning can authenticate only with explicit persisted acknowledgement',async()=>{
 let revoked=0;const session=createAccountSession({native:true,storage:{clear:async()=>({generation:1}),save:async()=>({persisted:true,widgetsUpdated:false})},send:async path=>{if(path.endsWith('/logout')){revoked++;return{};}return{token:'SYNTHETIC_TOKEN',accountId:'synthetic',expiresAt:1800000000000};}});
 assert.equal((await session.login('synthetic','synthetic')).authenticated,true);assert.equal(revoked,0);
});
test('null false and malformed persistence acknowledgements revoke without authenticating',async()=>{
 for(const result of [null,undefined,false,{}, {persisted:false,widgetsUpdated:true},{persisted:true,widgetsUpdated:'false'}]){
  let revoked=0;const session=createAccountSession({native:true,storage:{clear:async()=>({generation:1}),save:async()=>result},send:async path=>{if(path.endsWith('/logout')){revoked++;return{};}return{token:'SYNTHETIC_TOKEN',accountId:'synthetic',expiresAt:1800000000000};}});
  await assert.rejects(session.login('synthetic','synthetic'),/PLU_SESSION_READBACK/);assert.equal(session.snapshot().authenticated,false);assert.equal(revoked,1);
 }
});
test('load clear and malformed generation errors show safe code without raw details',async()=>{
 for(const operation of ['load','clear']){
  const storage={load:async()=>({generation:1}),clear:async()=>({generation:1})};storage[operation]=async()=>{throw Object.assign(Error('SYNTHETIC_SECRET'),{code:'PLU_SESSION_KEYSTORE'});};
  const session=createAccountSession({native:true,storage,send:async()=>{throw Error('Network must not start');}});
  await assert.rejects(operation==='load'?session.me():session.login('synthetic','synthetic'),e=>e.message.includes('PLU_SESSION_KEYSTORE')&&!e.message.includes('SYNTHETIC_SECRET'));
 }
 const session=createAccountSession({native:true,storage:{clear:async()=>null},send:async()=>{throw Error('Must not run');}});
 await assert.rejects(session.login('synthetic','synthetic'),/PLU_SESSION_GENERATION/);
});
