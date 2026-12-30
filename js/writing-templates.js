(function(global){
  'use strict';
  const templates={free:'',day:'오늘 있었던 일\n\n느낀 점\n\n내일 하고 싶은 일',gratitude:'고마웠던 일\n\n이유',thought:'떠오른 생각\n\n그 이유\n\n다음 행동'};
  function append(body,key,limit=12000){
    if(!Object.hasOwn(templates,key))throw new Error('양식을 다시 선택해 주세요.');
    const text=templates[key];
    if(!text)return{body,changed:false,message:'양식 없이 작성해요.'};
    if(body.includes(text))return{body,changed:false,message:'이미 추가한 양식이에요.'};
    const next=body+(body?'\n\n':'')+text;
    if(next.length>limit)throw new Error(`본문은 ${limit.toLocaleString('ko-KR')}자까지 쓸 수 있어요. 내용을 줄여 주세요.`);
    return{body:next,changed:true,message:'양식을 추가했어요.'};
  }
  function bind({body,button,panel,hint,notify}){
    const close=()=>{panel.hidden=true;button.setAttribute('aria-expanded','false')};
    button.addEventListener('click',()=>{const open=panel.hidden;panel.hidden=!open;button.setAttribute('aria-expanded',String(open));hint.textContent=body.value?'본문 아래에 양식이 추가돼요.':'본문에 양식이 추가돼요.'});
    panel.addEventListener('keydown',e=>{if(e.key==='Escape'){close();button.focus()}});
    panel.querySelectorAll('[data-writing-template]').forEach(choice=>choice.addEventListener('click',()=>{
      if(panel.hidden)return; // Ignore a queued double click after the first selection.
      close();
      try{const result=append(body.value,choice.dataset.writingTemplate,body.maxLength>0?body.maxLength:12000);
        if(result.changed){body.value=result.body;body.dispatchEvent(new Event('input',{bubbles:true}))}
        notify(result.message);body.focus();body.setSelectionRange(body.value.length,body.value.length);
      }catch(error){notify(error.message);button.focus()}
    }));
    return close;
  }
  global.HaruWritingTemplates={append,bind};
})(typeof window!=='undefined'?window:globalThis);
