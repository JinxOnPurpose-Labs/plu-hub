import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
import {createAccountSession} from './account-session';
import {bindForegroundRenewal} from './foreground-session';
import {decodeBadgeBase64,validateBadgeBytes} from './badge-binary';
export const native = Capacitor.isNativePlatform();
const BASE = __PLU_API_BASE__,secureSession=registerPlugin('SecureSession');
let csrf=null;
const listeners=new Set();
export const onAccountChange=fn=>{listeners.add(fn);return()=>listeners.delete(fn);};
export const MOBILE = /Android|iPhone|iPad|iPod|Mobile|IEMobile|Windows Phone|Opera Mini|webOS|Silk|Kindle/i;
export const mobileBrowser = !native && MOBILE.test(navigator.userAgent);
export const adminPath = native ? '/api/app/items' : '/api/items';
export const auditPath = native ? '/api/app/audit' : '/api/audit';
export const floorPath=native?'/api/app/floor-list':'/api/floor-list';
async function send(path,{method='GET',data,binary=false}={},token){
 if(binary&&(method!=='GET'||path!==(native?'/api/app/my-badge/image':'/api/my-badge/image')))throw Error('Invalid private image request.');
 const headers={Accept:binary?'image/png':'application/json'};if(data!==undefined)headers['Content-Type']='application/json';
 if(native&&token)headers.Authorization=`Bearer ${token}`;if(!native&&csrf)headers['X-CSRF-Token']=csrf;
 let status,body;
 if(native){const r=await CapacitorHttp.request({url:BASE+path,method,headers,data,...(binary?{responseType:'arraybuffer'}:{}),connectTimeout:10000,readTimeout:15000,disableRedirects:true});status=r.status;if(binary&&status>=200&&status<300){const type=Object.entries(r.headers||{}).find(([k])=>k.toLowerCase()==='content-type')?.[1]||'';if(!type.toLowerCase().startsWith('image/png'))throw Error('Invalid private badge response.');body=decodeBadgeBase64(r.data);}else try{body=typeof r.data==='string'?JSON.parse(r.data):r.data;}catch{body={};}}
 else{const r=await fetch(path,{method,headers,credentials:'same-origin',body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',redirect:'error'});status=r.status;if(binary&&status>=200&&status<300){if(!(r.headers.get('content-type')||'').toLowerCase().startsWith('image/png'))throw Error('Invalid private badge response.');const size=Number(r.headers.get('content-length'));if(size>8*1024*1024)throw Error('Invalid private badge response.');body=validateBadgeBytes(new Uint8Array(await r.arrayBuffer()));}else body=await r.json().catch(()=>({}));}
 if(status<200||status>=300){const e=new Error(body.error||`Request failed (${status})`);e.status=status;e.details=body.errors;throw e;}
 if(body.csrf)csrf=body.csrf;return body;
}
const account=createAccountSession({native,storage:secureSession,send,onChange:state=>{if(!state.authenticated)csrf=null;for(const fn of listeners)fn(state);}});
bindForegroundRenewal({native,account,win:window,doc:document,network:navigator});
export const request=(path,options)=>account.request(path,options);
export const badgeImage=()=>account.request(native?'/api/app/my-badge/image':'/api/my-badge/image',{binary:true});
export const me=()=>account.me();
export const login=(username,password)=>account.login(username,password);
export const logout=()=>account.logout();
export const cancelLogin=()=>account.cancel();
// No password/token/list localStorage. Only native encrypted session storage.
export const mediaURL=path=>/^\/photos\/[a-f0-9]{64}\.(jpg|png)$/.test(path||'')?(native?BASE:'')+path:'';
