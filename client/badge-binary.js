const MAX=8*1024*1024;
function validateBadgeBytes(data){if(!(data instanceof Uint8Array)||data.length<45||data.length>MAX||[137,80,78,71,13,10,26,10].some((x,i)=>data[i]!==x))throw Error('Invalid private badge response.');return data;}
function decodeBadgeBase64(value,decode=atob){if(typeof value!=='string'||value.length>MAX*1.5)throw Error('Invalid private badge response.');const compact=value.replace(/\s/g,'');if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(compact))throw Error('Invalid private badge response.');let raw;try{raw=decode(compact);}catch{throw Error('Invalid private badge response.');}return validateBadgeBytes(Uint8Array.from(raw,c=>c.charCodeAt(0)));}
module.exports={validateBadgeBytes,decodeBadgeBase64};
