const zlib=require('node:zlib');
const MAX_BADGE_BYTES=8*1024*1024;
const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc32(b){let c=0xffffffff;for(const x of b)c=crcTable[(c^x)&255]^(c>>>8);return(c^0xffffffff)>>>0;}
function validatePng(b){
 const invalid=()=>{throw Error('Use a valid bounded static PNG badge image.');};
 if(!Buffer.isBuffer(b)||b.length<45||b.length>MAX_BADGE_BYTES||!b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))invalid();
 let p=8,header=null,palette=false,ended=false,idatClosed=false;const compressed=[];
 while(p<b.length){if(p+12>b.length)invalid();const n=b.readUInt32BE(p),end=p+12+n;if(end>b.length)invalid();const type=b.toString('ascii',p+4,p+8),data=b.subarray(p+8,p+8+n);if(!/^[A-Za-z]{4}$/.test(type)||crc32(b.subarray(p+4,p+8+n))!==b.readUInt32BE(p+8+n))invalid();
  if(!header&&type!=='IHDR')invalid();
  if(type==='IHDR'){if(header||n!==13)invalid();header={w:data.readUInt32BE(0),h:data.readUInt32BE(4),depth:data[8],color:data[9],interlace:data[12]};if(!header.w||!header.h||header.w>8192||header.h>8192||data[10]||data[11]||header.interlace>1)invalid();const depths={0:[1,2,4,8,16],2:[8,16],3:[1,2,4,8],4:[8,16],6:[8,16]};if(!depths[header.color]?.includes(header.depth))invalid();}
  else if(type==='PLTE'){if(palette||compressed.length||!n||n%3||n>768)invalid();palette=true;}
  else if(type==='IDAT'){if(idatClosed||header.color===3&&!palette)invalid();compressed.push(data);}
  else if(type==='IEND'){if(n||!compressed.length||end!==b.length)invalid();ended=true;}
  else{if(type==='acTL'||type==='fcTL'||type==='fdAT'||type[0]===type[0].toUpperCase())invalid();if(compressed.length)idatClosed=true;}
  p=end;
 }
 if(!ended)invalid();
 const channels={0:1,2:3,3:1,4:2,6:4}[header.color],passes=header.interlace?[[0,0,8,8],[4,0,8,8],[0,4,4,8],[2,0,4,4],[0,2,2,4],[1,0,2,2],[0,1,1,2]]:[[0,0,1,1]];let expected=0;const rows=[];
 for(const[x,y,dx,dy]of passes){const w=Math.max(0,Math.ceil((header.w-x)/dx)),h=Math.max(0,Math.ceil((header.h-y)/dy));if(!w||!h)continue;const size=1+Math.ceil(w*channels*header.depth/8);expected+=size*h;rows.push({size,h});}
 if(expected>64*1024*1024)invalid();let raw;try{raw=zlib.inflateSync(Buffer.concat(compressed),{maxOutputLength:expected+1});}catch{invalid();}if(raw.length!==expected)invalid();let at=0;for(const{size,h}of rows)for(let i=0;i<h;i++,at+=size)if(raw[at]>4)invalid();return true;
}
// Private administrative data import only. NOT mounted as an HTTP write route.
function storePrivateBadge(db,accountId,bytes,sourceMarker){
 if(!/^[a-f0-9]{64}$/.test(accountId)||!/^[-_A-Za-z0-9]{1,120}$/.test(sourceMarker))throw Error('Invalid private import binding.');validatePng(bytes);
 return db.transaction(()=>{
  const old=db.prepare('SELECT image_png,source_marker FROM account_badges WHERE account_id=?').get(accountId);
  if(old){if(old.source_marker!==sourceMarker||!old.image_png.equals(bytes))throw Error('Existing badge requires explicit reconciliation; no overwrite performed.');return{verified:true,reconciled:true};}
  db.prepare('INSERT INTO account_badges(account_id,image_png,revision,updated_at,source_marker) VALUES(?,?,1,?,?)').run(accountId,bytes,Date.now(),sourceMarker);
  const saved=db.prepare('SELECT image_png FROM account_badges WHERE account_id=?').get(accountId);if(!saved.image_png.equals(bytes))throw Error('Private import readback failed.');return{verified:true,reconciled:false};
 }).immediate();
}
function mountBadge(app,store,{webRead,nativeAuth}){
 function routes(prefix,guards){
  app.get(prefix,...guards,(req,res)=>{const row=store.db.prepare('SELECT revision FROM account_badges WHERE account_id=?').get(req.accountId);res.json({available:!!row,revision:row?.revision||0});});
  app.get(prefix+'/image',...guards,(req,res)=>{const row=store.db.prepare('SELECT image_png FROM account_badges WHERE account_id=?').get(req.accountId);if(!row)return res.status(404).json({error:'No badge is configured for this account.'});res.set({'Cache-Control':'no-store, private, no-transform','CDN-Cache-Control':'no-store','Cloudflare-CDN-Cache-Control':'no-store','Content-Type':'image/png','Content-Length':String(row.image_png.length),'Content-Security-Policy':"default-src 'none'",'Content-Disposition':'inline; filename="badge.png"'});res.end(row.image_png);});
 }
 routes('/api/my-badge',webRead);routes('/api/app/my-badge',[nativeAuth]);
}
module.exports={validatePng,crc32,MAX_BADGE_BYTES,mountBadge,storePrivateBadge};
