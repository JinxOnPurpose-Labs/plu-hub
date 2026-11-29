import {registerPlugin} from '@capacitor/core';
import {native} from './api';
const Widgets=registerPlugin('HomeWidgets');
// This bridge accepts PUBLIC catalogue fields only. Private rows never cross it.
export function syncCodesWidget(items,favorites,lastSync,offline){
 if(!native)return;
 return Widgets.syncCodes({items:items.map(({id,name,plu})=>({id,name,plu})),favorites:[...favorites],lastSync:lastSync||0,offline:Boolean(offline)}).catch(()=>{});
}
export function refreshWidgets(){if(native)return Widgets.refresh().catch(()=>{});}
export async function takeWidgetAction(){if(!native)return null;try{return await Widgets.takeAction();}catch{return null;}}
