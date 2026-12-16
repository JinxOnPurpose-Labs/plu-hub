const {CATEGORIES,TAGS}=require('../shared/catalog');
// Dedicated RAM-only state. Never enters catalogue/recent/favorites/widget arrays.
function createHiddenItems({api,changed=()=>{}}){
 let owner=null,epoch=0,attempt=0,items=[];
 const snapshot=()=>({authenticated:!!owner,items:items.map(x=>({...x}))});
 function clear(){epoch++;attempt++;items=[];changed(snapshot());}
 function auth(state){const next=state?.authenticated&&typeof state.accountId==='string'?state.accountId:null;if(next!==owner||!next){owner=next;clear();}}
 async function refresh(){if(!owner)return;const e=epoch,a=++attempt;try{const result=await api('GET');if(e!==epoch||a!==attempt||!owner)return;items=result.items;changed(snapshot());}catch(error){if(e===epoch){clear();if(error.status===401)auth(null);}throw error;}}
 async function save(data,id=null){if(!owner)throw Error('Sign in to view hidden items.');const e=epoch,a=++attempt;let result;try{result=await api(id?'PATCH':'POST',data,id);}catch(error){if(e===epoch&&error.status===401)auth(null);throw error;}if(e!==epoch||a!==attempt||!owner)return false;await refresh();return result;}
 async function remove(item){if(!owner)return false;const e=epoch,a=++attempt;try{await api('DELETE',{revision:item.revision},item.id);}catch(error){if(e===epoch&&error.status===401)auth(null);throw error;}if(e!==epoch||a!==attempt||!owner)return false;await refresh();return true;}
 return{snapshot,auth,clear,refresh,save,remove};
}
function mountHiddenItems(doc,{request,checkAccount,subscribe,native,mobileBrowser,barcode}){
 const dialog=doc.querySelector('#hidden-items-dialog'),nativeButton=doc.querySelector('#nav-hidden'),webNav=doc.querySelector('#web-hidden-nav'),webButton=doc.querySelector('#web-hidden-button');
 if(!dialog)return;
 const list=dialog.querySelector('[data-private-list]'),form=dialog.querySelector('form'),status=dialog.querySelector('[role=status]'),add=dialog.querySelector('[data-private-add]');let editing=null,uiEpoch=0,checking=false,expiryTimer=null;
 const prefix=native?'/api/app/hidden-items':'/api/hidden-items';
 function button(text,fn){const b=doc.createElement('button');b.type='button';b.className='btn quiet tiny';b.textContent=text;b.onclick=fn;return b;}
 function wipe(){uiEpoch++;editing=null;form.reset();form.hidden=true;list.replaceChildren();status.textContent='';}
 function render(state){list.replaceChildren();for(const item of state.items){const card=doc.createElement('article');card.className='produce-card';const name=doc.createElement('h3');name.textContent=item.name;const code=doc.createElement('p');code.className='plu-number';code.textContent=item.plu;const meta=doc.createElement('p');meta.textContent=[item.es,CATEGORIES[item.cat],item.organic,item.storage,...(item.locations||[]),item.sale_unit,...(item.aliases||[])].filter(Boolean).join(' · ');card.append(name,code,meta);const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');card.append(svg);barcode(svg,item);
 card.append(button('Edit private item',()=>edit(item)),button('Delete private item',async()=>{if(!confirm('Delete this saved private item?'))return;const e=uiEpoch;try{await model.remove(item);if(e===uiEpoch)status.textContent='Private item deleted.';}catch(error){if(e===uiEpoch)status.textContent=error.message;}}));list.append(card);}}
 const model=createHiddenItems({api:(method,data,id)=>request(prefix+(id?'/'+id:''),{method,data}),changed:render});
 function allowed(state){clearTimeout(expiryTimer);const expiry=state?.expiresAt;const yes=!!(state?.authenticated&&state.accountId&&!mobileBrowser&&(!Number.isSafeInteger(expiry)||expiry>Date.now()));if(yes&&Number.isSafeInteger(expiry))expiryTimer=setTimeout(()=>{if(expiry<=Date.now())allowed(null);else verify();},Math.min(expiry-Date.now(),2147483647));nativeButton.hidden=!yes;webNav.hidden=native||!yes;model.auth(yes?state:null);if(!yes){wipe();if(dialog.open)dialog.close();}return yes;}
 async function verify(){if(checking)return false;checking=true;try{return allowed(await checkAccount());}catch{allowed(null);return false;}finally{checking=false;}}
 async function open(){if(!await verify())return;wipe();dialog.showModal();status.textContent='Loading private items…';const e=uiEpoch;try{await model.refresh();if(e===uiEpoch)status.textContent='Only your signed-in account can access these items.';}catch(error){if(e===uiEpoch)status.textContent=error.message;}}
 function edit(item=null){editing=item;form.reset();for(const field of ['name','es','plu','cat','code_type','organic','storage','sale_unit'])form.elements[field].value=item?.[field]??({cat:'fruit',code_type:'plu'}[field]||'');form.elements.aliases.value=(item?.aliases||[]).join(' | ');for(const x of form.querySelectorAll('[name=locations]'))x.checked=(item?.locations||[]).includes(x.value);form.hidden=false;form.elements.name.focus();}
 for(const [field,values]of Object.entries({cat:CATEGORIES,code_type:require('../shared/codes').CODE_TYPES,organic:TAGS.organic,storage:TAGS.storage,sale_unit:TAGS.sale_unit})){
 const select=form.elements[field];if(!['cat','code_type'].includes(field))select.add(new Option('Not set',''));for(const [value,label]of Object.entries(values))select.add(new Option(label,value));
 }
 const locations=form.querySelector('[data-private-locations]');for(const [value,label]of Object.entries(TAGS.locations)){const l=doc.createElement('label'),input=doc.createElement('input');input.type='checkbox';input.name='locations';input.value=value;l.append(input,doc.createTextNode(label));locations.append(l);}
 form.onsubmit=async event=>{event.preventDefault();const e=uiEpoch,identity=editing;const data={};for(const f of ['name','es','plu','cat','code_type','organic','storage','sale_unit'])data[f]=form.elements[f].value;data.aliases=form.elements.aliases.value.split('|').map(x=>x.trim()).filter(Boolean);data.locations=[...form.querySelectorAll('[name=locations]:checked')].map(x=>x.value);if(identity)data.revision=identity.revision;const submit=form.querySelector('[type=submit]');submit.disabled=true;
 try{if(!await verify()||e!==uiEpoch)return;const result=await model.save(data,identity?.id);if(e!==uiEpoch||result===false)return;form.reset();form.hidden=true;editing=null;status.textContent='Private item saved. Not added to the public catalogue.';}catch(error){if(e===uiEpoch)status.textContent=error.message;}finally{submit.disabled=false;}};
 add.onclick=()=>edit();dialog.querySelector('[data-private-cancel]').onclick=()=>{form.reset();form.hidden=true;editing=null;};dialog.querySelector('[data-private-close]').onclick=()=>{wipe();model.clear();dialog.close();};dialog.addEventListener('cancel',()=>{wipe();model.clear();});dialog.addEventListener('close',()=>{wipe();model.clear();});
 nativeButton.onclick=open;webButton.onclick=open;
 const off=subscribe(allowed);verify();
 const poll=setInterval(()=>{if(!doc.hidden)verify();},30000);
 const hide=()=>{if(dialog.open)dialog.close();wipe();model.clear();};
 const visibility=()=>{if(doc.hidden)hide();else verify();};doc.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',hide);
 return{dispose(){off();clearInterval(poll);clearTimeout(expiryTimer);hide();doc.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',hide);}};
}
module.exports={createHiddenItems,mountHiddenItems};
