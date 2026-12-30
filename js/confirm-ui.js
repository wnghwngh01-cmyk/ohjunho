// 확인 창 ("확인 창 삭제", "확인 창 저장 안 함", "확인 창 (모음)", confirmed 2026-12-30).
// One centered dialog replaces the browser's confirm(). ask() resolves true only when the action button is pressed.
// It adds its own history step, so Back closes the dialog and leaves the page and any open sheet as they were.
(function(global){
  'use strict';
  let layer=null,current=null;

  function build(){
    const make=(tag,className,parent)=>{const el=document.createElement(tag);el.className=className;parent?.appendChild(el);return el};
    layer=make('div','confirm-layer');layer.hidden=true;
    const box=make('div','confirm-box',layer);box.setAttribute('role','alertdialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-labelledby','confirmTitle');
    layer.box=box;layer.heading=make('h2','confirm-title',box);layer.heading.id='confirmTitle';
    layer.copy=make('div','confirm-copy',box);layer.copy.id='confirmCopy';
    const actions=make('div','confirm-actions',box);
    layer.no=make('button','confirm-button',actions);layer.yes=make('button','confirm-button',actions);layer.no.type=layer.yes.type='button';
    layer.no.addEventListener('click',()=>close(false));layer.yes.addEventListener('click',()=>close(true));
    layer.addEventListener('click',event=>{event.stopPropagation();if(event.target===layer)close(false)});
    layer.addEventListener('keydown',event=>{
      event.stopPropagation();
      if(event.key==='Escape'){event.preventDefault();close(false)}
      else if(event.key==='Tab'){event.preventDefault();(document.activeElement===layer.no?layer.yes:layer.no).focus()}
    });
    document.body.appendChild(layer);
  }

  const isOpen=()=>!!current;

  function ask({title,lines=[],ok,cancel='닫기',safe=false}){
    if(current)return Promise.resolve(false);
    if(!layer)build();
    layer.heading.textContent=title;layer.copy.textContent='';
    const texts=lines.filter(Boolean);
    for(const line of texts){const p=document.createElement('p');p.textContent=line;layer.copy.appendChild(p)}
    layer.copy.hidden=!texts.length;
    if(texts.length)layer.box.setAttribute('aria-describedby','confirmCopy');else layer.box.removeAttribute('aria-describedby');
    layer.no.textContent=cancel;layer.yes.textContent=ok;layer.yes.className='confirm-button '+(safe?'confirm-safe':'confirm-danger');
    const from=document.activeElement;layer.hidden=false;
    history.pushState({...history.state,haruRoot:false,haruConfirm:true},'',location.href);
    return new Promise(resolve=>{current={resolve,from,value:false,closing:false};layer.no.focus({preventScroll:true})});
  }

  // The answer is given only after the history step is gone, so the caller can safely move through history itself.
  function close(value){
    if(!current||current.closing)return;
    current.value=value;current.closing=true;layer.hidden=true;
    const mine=current;
    if(history.state?.haruConfirm){history.back();setTimeout(()=>{if(current===mine)settle()},1500)}else settle();
  }
  function settle(){const {resolve,from,value}=current;current=null;layer.hidden=true;if(from?.isConnected)from.focus?.({preventScroll:true});resolve(value)}
  // Called first for every popstate; true when the step belonged to this dialog.
  function pop(){if(!current)return false;settle();return true}

  global.HaruConfirm={ask,close,pop,isOpen};
})(window);
