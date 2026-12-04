// Reader-only completion. Does not change queries, filters, account state or floor-list Enter.
function bindSearchSubmit({form,input,results,render,active=()=>true,window:win=window,document:doc=document}) {
  let composing=false,compositionCommit=false,compositionTimer=null,stopAlign=()=>{};
  const stop=()=>stopAlign();
  const startComposition=()=>{composing=true;stop();};
  const endComposition=()=>{
    composing=false;compositionCommit=true;
    win.clearTimeout(compositionTimer);
    // Some IMEs submit during the same turn that commits their composed word.
    compositionTimer=win.setTimeout(()=>{compositionCommit=false;},0);
  };
  function finish(event) {
    event.preventDefault();
    if(composing||compositionCommit||event.isComposing||event.keyCode===229||!active())return;
    stop();render();input.blur();results.focus({preventScroll:true});
    let live=true;
    const align=()=>{if(live&&active()&&doc.activeElement===results)results.scrollIntoView({block:'start',behavior:'auto'});};
    const viewport=win.visualViewport;
    let timer;
    stopAlign=()=>{
      live=false;viewport?.removeEventListener('resize',align);
      win.removeEventListener('pointerdown',stop);win.removeEventListener('wheel',stop);
      win.clearTimeout(timer);stopAlign=()=>{};
    };
    // Re-align during keyboard closing, but never steal a later tap/focus/scroll.
    viewport?.addEventListener('resize',align);
    win.addEventListener('pointerdown',stop,{once:true});win.addEventListener('wheel',stop,{once:true});
    align();win.requestAnimationFrame?.(align);timer=win.setTimeout(stop,600);
  }
  function keydown(event) {
    if(event.defaultPrevented||!['Enter','Search'].includes(event.key))return;
    if(composing||compositionCommit||event.isComposing||event.keyCode===229)return;
    finish(event); // preventDefault avoids a duplicate implicit form submit.
  }
  form.addEventListener('submit',finish);input.addEventListener('keydown',keydown);
  input.addEventListener('compositionstart',startComposition);input.addEventListener('compositionend',endComposition);
  input.addEventListener('focus',stop);win.addEventListener('pagehide',stop);
  return()=>{
    stop();win.clearTimeout(compositionTimer);form.removeEventListener('submit',finish);
    input.removeEventListener('keydown',keydown);input.removeEventListener('compositionstart',startComposition);
    input.removeEventListener('compositionend',endComposition);input.removeEventListener('focus',stop);
    win.removeEventListener('pagehide',stop);
  };
}
module.exports={bindSearchSubmit};
