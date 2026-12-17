const {createBadgeBrightness}=require('./badge-brightness');
function createBadge({load,createUrl,revokeUrl,changed=()=>{}}){
 let owner=null,epoch=0,attempt=0,url=null,loading=false;
 const snapshot=()=>({authenticated:!!owner,url,loading});
 function clear(){epoch++;attempt++;loading=false;if(url){revokeUrl(url);url=null;}changed(snapshot());}
 function auth(state){const next=state?.authenticated&&state.accountId?state.accountId:null;if(next!==owner||!next){owner=next;clear();}}
 async function open(){if(!owner)return false;clear();const e=epoch,a=++attempt;loading=true;changed(snapshot());
  try{const bytes=await load();if(e!==epoch||a!==attempt||!owner)return false;const created=createUrl(bytes);if(e!==epoch||a!==attempt||!owner){revokeUrl(created);return false;}url=created;loading=false;changed(snapshot());return true;}
  catch(error){if(e===epoch&&a===attempt){clear();if(error.status===401)auth(null);}throw error;}
 }
 return{snapshot,clear,auth,open};
}
function mountBadge(doc,{load,checkAccount,subscribe,native,mobileBrowser,urls=URL,brightnessApi}){
 const dialog=doc.querySelector('#badge-dialog');if(!dialog)return;
 const image=dialog.querySelector('[data-badge-image]'),status=dialog.querySelector('[role=status]'),nativeButton=doc.querySelector('#nav-badge'),webNav=doc.querySelector('#web-badge-nav'),webButton=doc.querySelector('#web-badge-button');let uiEpoch=0,checking=null,expiryTimer=null,account=null;const brightness=createBadgeBrightness(brightnessApi);
 const model=createBadge({load,createUrl:bytes=>urls.createObjectURL(new Blob([bytes],{type:'image/png'})),revokeUrl:url=>urls.revokeObjectURL(url),changed:s=>{if(!s.url){image.removeAttribute('src');image.hidden=true;}else{image.src=s.url;image.hidden=false;}}});
 function clearImage(){uiEpoch++;model.clear();image.removeAttribute('src');image.hidden=true;status.textContent='';}
 function clear(){brightness.close();clearImage();}
 function close(){clear();if(dialog.open)dialog.close();}
 function allowed(state){clearTimeout(expiryTimer);const expiry=state?.expiresAt;const yes=!!(state?.authenticated&&state.accountId&&!mobileBrowser&&(!Number.isSafeInteger(expiry)||expiry>Date.now()));const next=yes?state.accountId:null;if(account&&account!==next)close();account=next;nativeButton.hidden=!yes;webNav.hidden=native||!yes;model.auth(yes?state:null);if(!yes)close();else if(Number.isSafeInteger(expiry))expiryTimer=setTimeout(()=>{if(expiry<=Date.now())allowed(null);else verify();},Math.min(expiry-Date.now(),2147483647));return yes;}
 async function verify(){if(checking)return checking;checking=(async()=>{try{return allowed(await checkAccount());}catch{allowed(null);return false;}})().finally(()=>{checking=null;});return checking;}
 async function display(){const request=++uiEpoch;if(!await verify()||request!==uiEpoch||doc.hidden)return;clearImage();if(!dialog.open)dialog.showModal();brightness.open();const e=uiEpoch;status.textContent='Loading your private badge…';try{const ok=await model.open();if(e===uiEpoch&&ok)status.textContent='Original image. Keep your screen clear and verify with your scanner.';}catch(error){if(e===uiEpoch){brightness.close();status.textContent=error.status===404?'Your badge is not configured.':'Badge unavailable. Reconnect or sign in again.';}}}
 image.addEventListener('error',()=>{const current=model.snapshot().url;if(!current||(image.currentSrc||image.getAttribute('src'))!==current)return;clear();status.textContent='Badge image could not be displayed.';});
 nativeButton.onclick=display;webButton.onclick=display;dialog.querySelector('[data-badge-close]').onclick=close;dialog.querySelector('[data-badge-retry]').onclick=display;
 dialog.addEventListener('cancel',clear);dialog.addEventListener('close',()=>{if(!dialog.open)clear();});
 const off=subscribe(allowed),visibility=()=>{if(doc.hidden)close();else verify();};doc.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',close);const foreground=()=>{close();brightness.background();};window.addEventListener('plu-app-foreground',foreground);window.addEventListener('plu-widget-open',foreground);window.addEventListener('popstate',foreground);window.addEventListener('hashchange',foreground);const poll=setInterval(()=>{if(!doc.hidden)verify();},30000);verify();
 return{dispose(){off();clearInterval(poll);clearTimeout(expiryTimer);close();doc.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',close);window.removeEventListener('plu-app-foreground',foreground);window.removeEventListener('plu-widget-open',foreground);window.removeEventListener('popstate',foreground);window.removeEventListener('hashchange',foreground);brightness.dispose();}};
}
module.exports={createBadge,mountBadge};
