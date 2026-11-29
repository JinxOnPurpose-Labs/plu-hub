// Exact lookup only. A cache miss is never proof that a code is unknown.
function createScanFind({scan,cache,fetchCatalogue,known,unknown,status,changed=()=>{}}){
 let generation=0,busy=false;
 const cancel=()=>{const wasBusy=busy;generation++;busy=false;changed(false);return wasBusy;};
 async function find(){
  if(busy)return;const g=++generation;busy=true;changed(true);status('');
  try{
   const code=await scan();if(g!==generation)return;if(!code){status('Scan cancelled. Nothing changed.');return;}
   let items;
   try{items=await fetchCatalogue();if(!Array.isArray(items))throw Error('Incomplete catalogue');}
   catch{if(g!==generation)return;const item=cache().find(item=>item.plu===code.value);if(item){status('Opened from saved catalogue. Connect to verify current details.');known(item);}else status('Not found in saved catalogue. Connect and scan again to check the current catalogue before adding.');return;}
   if(g!==generation)return;const item=items.find(item=>item.plu===code.value);
   if(item)known(item);else unknown(code);
  }catch(error){if(g===generation)status(error.message);}
  finally{if(g===generation){busy=false;changed(false);}}
 }
 return{find,cancel};
}
module.exports={createScanFind};
