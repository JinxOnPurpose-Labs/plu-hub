const {test}=require('node:test');
const assert=require('node:assert/strict');
const {bindSearchSubmit}=require('../client/search-submit');
function event(type,properties={}){return Object.assign(new Event(type,{cancelable:true}),properties);}
function fixture(){
  const win=new EventTarget(),viewport=new EventTarget(),form=new EventTarget(),input=new EventTarget();
  const timers=new Map(),frames=[];let id=0,renders=0,scrolls=0,enabled=true;
  win.setTimeout=(fn,delay)=>{timers.set(++id,{fn,delay});return id;};win.clearTimeout=id=>timers.delete(id);
  win.requestAnimationFrame=fn=>frames.push(fn);win.visualViewport=viewport;
  const doc={activeElement:input};input.value='000123';input.blur=()=>{doc.activeElement=null;};
  const results={focus:options=>{assert.deepEqual(options,{preventScroll:true});doc.activeElement=results;},scrollIntoView:options=>{assert.deepEqual(options,{block:'start',behavior:'auto'});scrolls++;}};
  const dispose=bindSearchSubmit({form,input,results,window:win,document:doc,render:()=>renders++,active:()=>enabled});
  return{win,viewport,form,input,results,doc,dispose,timers,frames,get renders(){return renders;},get scrolls(){return scrolls;},disable(){enabled=false;},flush(delay){for(const [id,t]of [...timers])if(t.delay===delay){timers.delete(id);t.fn();}}};
}
test('reader Enter renders once, dismisses input focus and reveals results without changing query',()=>{
 const f=fixture(),e=event('keydown',{key:'Enter'});f.input.dispatchEvent(e);
 assert.equal(e.defaultPrevented,true);assert.equal(f.renders,1);assert.equal(f.doc.activeElement,f.results);assert.equal(f.input.value,'000123');assert.equal(f.scrolls,1);f.dispose();
});
test('IME form submit works without a keydown, including an empty query',()=>{
 const f=fixture();f.input.value='';const e=event('submit');f.form.dispatchEvent(e);
 assert.equal(e.defaultPrevented,true);assert.equal(f.renders,1);assert.equal(f.doc.activeElement,f.results);assert.equal(f.input.value,'');f.dispose();
});
test('typing and unrelated keys do not dismiss input or submit',()=>{
 const f=fixture();for(const key of ['a','Escape','Tab'])f.input.dispatchEvent(event('keydown',{key}));
 assert.equal(f.renders,0);assert.equal(f.doc.activeElement,f.input);f.dispose();
});
test('composition commit Enter and same-turn implicit submission never dismiss the keyboard',()=>{
 const f=fixture();f.input.dispatchEvent(event('compositionstart'));f.input.dispatchEvent(event('keydown',{key:'Enter'}));f.form.dispatchEvent(event('submit'));
 f.input.dispatchEvent(event('compositionend'));f.form.dispatchEvent(event('submit'));assert.equal(f.renders,0);assert.equal(f.doc.activeElement,f.input);
 f.flush(0);f.input.dispatchEvent(event('keydown',{key:'Enter'}));assert.equal(f.renders,1);f.dispose();
});
test('IME composing and legacy229 key events are ignored',()=>{
 const f=fixture();f.input.dispatchEvent(event('keydown',{key:'Enter',isComposing:true}));f.input.dispatchEvent(event('keydown',{key:'Enter',keyCode:229}));assert.equal(f.renders,0);f.dispose();
});
test('keyboard viewport closing re-aligns results, then stops after the bounded window',()=>{
 const f=fixture();f.form.dispatchEvent(event('submit'));f.viewport.dispatchEvent(event('resize'));assert.equal(f.scrolls,2);
 f.flush(600);f.viewport.dispatchEvent(event('resize'));for(const frame of f.frames)frame();assert.equal(f.scrolls,2);assert.equal(f.timers.size,0);f.dispose();
});
test('later tap, wheel or refocus cancels delayed scrolling rather than stealing user navigation',()=>{
 for(const kind of ['pointerdown','wheel','focus']){const f=fixture();f.form.dispatchEvent(event('submit'));if(kind==='focus'){f.doc.activeElement=f.input;f.input.dispatchEvent(event('focus'));}else f.win.dispatchEvent(event(kind));
 f.viewport.dispatchEvent(event('resize'));for(const frame of f.frames)frame();assert.equal(f.scrolls,1);f.dispose();}
});
test('hidden reader or open dialog guards prevent reader search completion',()=>{
 const f=fixture();f.disable();const e=event('submit');f.form.dispatchEvent(e);assert.equal(e.defaultPrevented,true);assert.equal(f.renders,0);assert.equal(f.doc.activeElement,f.input);f.dispose();
});
test('disposal removes handlers and pending work without affecting any other input',()=>{
 const f=fixture();f.form.dispatchEvent(event('submit'));f.dispose();f.form.dispatchEvent(event('submit'));f.input.dispatchEvent(event('keydown',{key:'Enter'}));assert.equal(f.renders,1);assert.equal(f.timers.size,0);
});
