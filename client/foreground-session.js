// Real foreground/online transitions only. No timers, polling or background renewal.
function bindForegroundRenewal({native,account,win,doc,network}){
 if(!native)return{dispose(){},initial:Promise.resolve()};
 let disposed=false,pending=null;
 const visible=()=>!disposed&&doc.visibilityState==='visible'&&!doc.hidden&&network.onLine!==false;
 function run(initial=false){
  if(!visible())return Promise.resolve();if(pending)return pending;
  const operation=(async()=>{
   let state=account.snapshot();if(!state.authenticated)state=await account.me();
   if(visible()&&state.authenticated)await account.renew({initial});
  })().catch(()=>{}).finally(()=>{if(pending===operation)pending=null;});pending=operation;return operation;
 }
 const resume=()=>run(false),visibility=()=>{if(doc.visibilityState==='visible')return run(false);};
 win.addEventListener('plu-app-foreground',resume);win.addEventListener('online',resume);doc.addEventListener('visibilitychange',visibility);
 const initial=run(true);
 return{initial,dispose(){disposed=true;win.removeEventListener('plu-app-foreground',resume);win.removeEventListener('online',resume);doc.removeEventListener('visibilitychange',visibility);}};
}
module.exports={bindForegroundRenewal};
