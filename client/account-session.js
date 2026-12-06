// Token is RAM-only here; native adapter encrypts it in Android Keystore storage.
const {secureSessionFailureMessage}=require('./secure-session-errors');
const TTL=30*24*60*60*1000;
function createAccountSession({native,storage,send,onChange=()=>{}}){
 let token=null,info={authenticated:false},generation=0,epoch=0,loaded=false,loading=null,checking=null,checkingGeneration=-1;
 let renewing=null,renewingGeneration=-1,freshLogin=false;
 const snapshot=()=>({...info});
 const notify=()=>onChange(snapshot());
 async function clearStore(){if(native){try{const result=await storage.clear();if(!Number.isSafeInteger(result?.generation)||result.generation<0)throw{code:'PLU_SESSION_GENERATION'};epoch=result.generation;}catch(error){throw Error(secureSessionFailureMessage(error));}}}
 function invalidate(){generation++;token=null;info={authenticated:false};notify();}
 function dropUnverified(g){if(g!==generation)return;invalidate();loaded=false;}
 async function ready(){if(!native||loaded)return;if(loading)return loading;const g=generation;loading=(async()=>{let data;try{data=await storage.load();if(g!==generation)return;if(!Number.isSafeInteger(data?.generation)||data.generation<0)throw{code:'PLU_SESSION_GENERATION'};}catch(error){if(g!==generation)return;throw Error(secureSessionFailureMessage(error));}epoch=data.generation;token=data.token||null;loaded=true;})().finally(()=>{loading=null;});return loading;}
 async function expire(g){if(g!==generation)return;invalidate();loaded=true;await clearStore();}
 async function verifyLocal(g,captured){
  if(!native||!captured)return;
  try{const data=await storage.load();if(g!==generation)throw Error('Session changed.');
   if(data?.generation!==epoch||data?.token!==captured)throw{code:'PLU_SESSION_READBACK'};
  }catch(error){dropUnverified(g);throw Error(secureSessionFailureMessage(error));}
 }
 async function request(path,options={}){const g=generation,captured=token;try{await verifyLocal(g,captured);return await send(path,options,captured);}catch(error){if(error.status===401&&g===generation&&(captured||!native)&&!path.endsWith('/login'))await expire(g).catch(()=>{});throw error;}}
 async function me(){await ready();if(native&&!token)return snapshot();if(checking&&checkingGeneration===generation)return checking;const g=generation;const operation=(async()=>{const data=await request(native?'/api/app/me':'/api/me');if(g!==generation)return snapshot();info=data;notify();return snapshot();})().finally(()=>{if(checking===operation)checking=null;});checking=operation;checkingGeneration=g;return operation;}
 async function login(username,password){invalidate();loaded=true;const g=generation;await clearStore();if(g!==generation)throw Error('Sign-in cancelled.');const saveEpoch=epoch;
  const data=await send(native?'/api/app/login':'/api/login',{method:'POST',data:{username,password}},null);
  if(g!==generation){if(native&&data.token)send('/api/app/logout',{method:'POST'},data.token).catch(()=>{});throw Error('Sign-in cancelled.');}
  if(native){try{const saved=await storage.save({token:data.token,issuedAt:data.issuedAt,expiresAt:data.expiresAt,generation:saveEpoch});if(saved?.persisted!==true||typeof saved.widgetsUpdated!=='boolean')throw{code:'PLU_SESSION_READBACK'};}catch(error){send('/api/app/logout',{method:'POST'},data.token).catch(()=>{});throw Error(secureSessionFailureMessage(error));}}
  if(g!==generation){if(native)send('/api/app/logout',{method:'POST'},data.token).catch(()=>{});throw Error('Sign-in cancelled.');}token=native?data.token:null;info={...data,authenticated:true};delete info.token;freshLogin=true;notify();return snapshot();
 }
 function renew({initial=false}={}){
  if(!native||!token||!info.authenticated)return Promise.resolve({renewed:false});
  if(initial&&freshLogin){freshLogin=false;return Promise.resolve({renewed:false});}
  if(renewing&&renewingGeneration===generation)return renewing;
  const g=generation,captured=token,saveEpoch=epoch,accountId=info.accountId;let attempt;
  const operation=(async()=>{
   try{
    const prepared=await storage.prepareRenew({generation:saveEpoch,token:captured});
    if(g!==generation)return{renewed:false,cancelled:true};
    if(!Number.isSafeInteger(prepared?.attempt)||prepared.attempt<=0)throw{code:'PLU_SESSION_READBACK'};attempt=prepared.attempt;
    const data=await send('/api/app/session/renew',{method:'POST'},captured);
    if(g!==generation)return{renewed:false,cancelled:true};
    if(data?.ok!==true||data.authenticated!==true||!accountId||data.accountId!==accountId||data.token!==undefined
      ||!Number.isSafeInteger(data.issuedAt)||data.issuedAt<=0||!Number.isSafeInteger(data.expiresAt)
      ||data.expiresAt<=data.issuedAt||data.expiresAt-data.issuedAt>TTL
      ||(Number.isSafeInteger(info.expiresAt)&&data.expiresAt<info.expiresAt))throw{code:'PLU_SESSION_TIME_RANGE'};
    const saved=await storage.renew({token:captured,generation:saveEpoch,attempt,issuedAt:data.issuedAt,expiresAt:data.expiresAt});
    if(g!==generation)return{renewed:false,cancelled:true};
    if(saved?.persisted===false&&saved.retained===true&&saved.widgetsUpdated===false)return{renewed:false,retained:true};
    if(saved?.persisted!==true||typeof saved.widgetsUpdated!=='boolean')throw{code:'PLU_SESSION_READBACK'};
    // Same identity/token, not a new login. Do not reload/erase the floor-list draft.
    info={...info,issuedAt:data.issuedAt,expiresAt:data.expiresAt};return{renewed:true};
   }catch(error){
    if(g!==generation)return{renewed:false,cancelled:true};
    if(error.status===401){await expire(g).catch(()=>{});throw error;}
    if(attempt!==undefined){try{
      const retained=await storage.abortRenew({generation:saveEpoch,token:captured,attempt});
      if(g!==generation)return{renewed:false,cancelled:true};
      if(retained?.retained===true)return{renewed:false,retained:true};
     }catch(ignored){} }
    // Preserve the encrypted record for recovery, but never authorize from RAM when
    // native cannot prove the prior record is still valid. No destructive transient reset.
    dropUnverified(g);throw Error(secureSessionFailureMessage(error));
   }
  })().finally(()=>{if(renewing===operation)renewing=null;});renewing=operation;renewingGeneration=g;return operation;
 }
 async function logout(){const old=token;invalidate();loaded=true;const local=clearStore();const remote=send(native?'/api/app/logout':'/api/logout',{method:'POST'},old).catch(()=>{});await local;await remote;}
 function cancel(){invalidate();loaded=true;return clearStore();}
 return{me,login,logout,request,cancel,snapshot,renew};
}
module.exports={createAccountSession};
