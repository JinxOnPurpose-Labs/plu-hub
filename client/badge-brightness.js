// Native window lease only. Missing/failing bridge is nonfatal, never a web brightness claim.
function createBadgeBrightness(api) {
 let epoch=null,sequence=0,lifecycle=0,disposed=false;
 async function refresh(){const life=++lifecycle;epoch=null;try{const s=await api?.state();if(!disposed&&life===lifecycle&&Number.isSafeInteger(s?.epoch)&&s.epoch>=0)epoch=s.epoch;}catch{}}
 function active(value){const order=++sequence,e=epoch;if(disposed||e===null||!api)return Promise.resolve(false);
  try{return Promise.resolve(api.set({epoch:e,sequence:order,active:value})).then(r=>r?.applied===true,()=>false);}catch{return Promise.resolve(false);}}
 const ready=refresh();
 return{ready,open:()=>active(true),close:()=>active(false),background(){active(false);return refresh();},dispose(){active(false);disposed=true;epoch=null;lifecycle++;}};
}
module.exports={createBadgeBrightness};
