const crypto=require('node:crypto');
const {validateItem}=require('../shared/catalog');
const FIELDS=['name','es','plu','cat','code_type','organic','storage','locations','sale_unit','aliases'];
function validateHidden(body,{revision=false}={}){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!FIELDS.includes(k)&&!(revision&&k==='revision')))return{error:'Invalid private item fields. Photos and ownership fields are not accepted.'};
 if(revision&&(!Number.isSafeInteger(body.revision)||body.revision<1||body.revision>=2147483647))return{error:'A current private item revision is required.'};
 const item=validateItem(body);if(item.error)return item;
 const es=body.es??'';if(typeof es!=='string'||es.length>120||/[\x00-\x1f]/.test(es))return{error:'Spanish name must be at most120 characters without control characters.'};
 return{...item,es};
}
function mountHiddenItems(app,store,{webRead,webWrite,nativeAuth,now=Date.now}){
 const db=store.db,decode=row=>row?{...JSON.parse(row.item_json),id:row.id,revision:row.revision,updated_at:row.updated_at}:null;
 const get=(owner,id)=>db.prepare('SELECT id,revision,item_json,updated_at FROM account_hidden_items WHERE account_id=? AND id=?').get(owner,id);
 const duplicate=(owner,plu)=>db.prepare('SELECT id FROM account_hidden_items WHERE account_id=? AND plu=?').get(owner,plu);
 const mutate=db.transaction((owner,id,body,kind)=>{
  const old=id?get(owner,id):null;if(id&&!old)return{status:404,error:'Private item not found.'};
  if(id&&old.revision!==body.revision)return{status:409,error:'This private item changed. Reload before trying again.'};
  if(kind==='delete'){db.prepare('DELETE FROM account_hidden_items WHERE account_id=? AND id=? AND revision=?').run(owner,id,body.revision);return{ok:true};}
  const item=validateHidden(body,{revision:!!id});if(item.error)return{status:400,error:item.error};
  const existing=duplicate(owner,item.plu);if(existing&&existing.id!==id)return{status:409,error:'That code already exists in your hidden items.'};
  if(!id){if(db.prepare('SELECT count(*) n FROM account_hidden_items WHERE account_id=?').get(owner).n>=1000)return{status:400,error:'Hidden items are limited to1000 per account.'};id=crypto.randomUUID();db.prepare('INSERT INTO account_hidden_items(account_id,id,plu,revision,item_json,updated_at) VALUES(?,?,?,1,?,?)').run(owner,id,item.plu,JSON.stringify(item),now());}
  else db.prepare('UPDATE account_hidden_items SET plu=?,revision=revision+1,item_json=?,updated_at=? WHERE account_id=? AND id=? AND revision=?').run(item.plu,JSON.stringify(item),now(),owner,id,body.revision);
  return{item:decode(get(owner,id))};
 });
 function routes(prefix,read,write){
  app.get(prefix,...read,(req,res)=>res.json({items:db.prepare('SELECT id,revision,item_json,updated_at FROM account_hidden_items WHERE account_id=? ORDER BY updated_at DESC,id').all(req.accountId).map(decode)}));
  const reply=(req,res,kind)=>{
   const id=req.params.id;
   if(id&&!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id))return res.status(404).json({error:'Private item not found.'});
   if(kind==='delete'&&(!req.body||Object.keys(req.body).join(',')!=='revision'||!Number.isSafeInteger(req.body.revision)||req.body.revision<1||req.body.revision>=2147483647))return res.status(400).json({error:'A current private item revision is required.'});
   // Derive ownership exclusively from validated middleware, never request fields.
   const result=mutate.immediate(req.accountId,id,req.body,kind);
   if(result.error)return res.status(result.status).json({error:result.error});
   res.status(kind==='create'?201:200).json(kind==='delete'?{ok:true}:result.item);
  };
  app.post(prefix,...write,(req,res)=>reply(req,res,'create'));
  app.patch(prefix+'/:id',...write,(req,res)=>reply(req,res,'update'));
  app.delete(prefix+'/:id',...write,(req,res)=>reply(req,res,'delete'));
 }
 routes('/api/hidden-items',webRead,webWrite);routes('/api/app/hidden-items',[nativeAuth],[nativeAuth]);
}
module.exports={mountHiddenItems,validateHidden};
