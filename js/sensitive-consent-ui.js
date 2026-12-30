// 민감정보 동의 창 ("민감정보 동의", "민감정보 설정", "민감정보 (상태 모음)", confirmed 2026-12-30).
// One sheet with three faces. Saving a diary, record, book, workout or protein entry asks once per account.
(function(global){
  'use strict';
  const $=selector=>document.querySelector(selector);
  const CLOSE='<button type="button" class="w-11 h-11 -mr-2 flex items-center justify-center text-[#424844] rounded-full active:bg-[#F4F3F0]" data-close-modal="sensitiveModal" aria-label="닫기"><svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>';
  const head=title=>`<div class="flex items-center justify-between mb-2"><h2 id="sensitiveTitle" class="text-lg leading-[26px] font-bold text-[#1A1C1A]">${title}</h2>${CLOSE}</div>`;
  const row=(name,text,strong)=>`<li class="py-3 first:pt-0 last:pb-0"><p class="mb-1 text-xs text-[#6B6F6B]">${name}</p><p class="${strong?'text-base leading-6 font-bold':'text-sm leading-5'} text-[#1A1C1A]">${text}</p></li>`;
  // The kind of data and how long it is kept must stand out from the rest (개인정보 보호법 시행령 17조).
  const TERMS=`<ul class="rounded-2xl bg-[#FAF9F6] border border-[#F0EFEA] p-4 divide-y divide-[#F0EFEA]">${row('저장하는 내용','내가 적은 건강, 종교·신념, 정치적 견해, 성생활에 관한 내용',true)}${row('쓰는 목적','내 기록을 저장하고 다시 보여 주는 데만 써요.')}${row('보관 기간','기록을 지우거나 계정을 삭제할 때까지',true)}</ul>`;
  const OPTIONAL='<p class="mt-4 text-sm leading-5 text-[#424844]">동의하지 않아도 모든 기능을 쓸 수 있어요. 대신 이런 내용은 빼고 적어 주세요.</p>';
  const ERROR='<p data-sensitive-error class="hidden mt-4 rounded-xl bg-[#FDF0EE] px-4 py-3 text-[13px] leading-5 text-[#B45650]" role="alert"></p>';
  const button=(action,label,primary,gap)=>`<button type="button" data-sensitive="${action}" class="${gap} w-full h-14 rounded-xl text-base font-bold disabled:opacity-40 ${primary?'bg-[#1E3A2F] text-white':'bg-white border border-[#E9E8E5] text-[#1A1C1A]'}">${label}</button>`;
  const dateText=value=>{const d=new Date(value);return value&&!Number.isNaN(d.getTime())?d.toLocaleDateString('ko-KR',{year:'numeric',month:'long',day:'numeric',timeZone:'Asia/Seoul'}):''};
  const views={
    ask:()=>`${head('민감정보를 저장해도 될까요?')}<p class="mb-4 text-sm leading-5 text-[#424844]">건강이나 종교 같은 이야기는 법에서 따로 동의를 받게 한 민감정보예요. 처음 한 번만 물어봐요.</p>${TERMS}${OPTIONAL}${ERROR}${button('agree','동의하고 저장',true,'mt-4')}${button('decline','동의하지 않고 저장',false,'mt-2')}<p class="mt-3 text-center text-xs text-[#6B6F6B]">설정에서 언제든 바꿀 수 있어요.</p>`,
    settings:profile=>{
      const on=profile?.sensitive_consent===true;
      return `${head('민감정보 동의')}<div class="mb-4 min-h-[24px] flex items-center justify-between gap-3"><span class="text-sm font-bold text-[#1A1C1A]">${on?'동의했어요':'동의하지 않았어요'}</span>${on?`<span class="text-xs text-[#6B6F6B]">${dateText(profile.sensitive_consent_at)}</span>`:''}</div>${TERMS}${on?'':OPTIONAL}${ERROR}${on?button('withdraw','동의 거두기',false,'mt-5'):button('agree','동의하기',true,'mt-4')}`;
    },
    withdraw:()=>`${head('동의를 거둘까요?')}<p class="text-sm leading-5 text-[#424844]">앞으로는 이런 내용을 빼고 적어 주세요. 이미 저장한 기록은 자동으로 지워지지 않으니, 민감한 내용이 있는 기록은 직접 지워 주세요.</p>${ERROR}${button('decline','동의 거두기',true,'mt-5')}${button('keep','그대로 두기',false,'mt-2')}`
  };
  const label=profile=>profile?.sensitive_consent===true?'동의함':'동의 안 함';

  function create({DB,toast,openModal,dismissModal,report,getProfile,setProfile}){
    let view='',resolve=null,saving=false;
    const isOpen=()=>$('#sensitiveModal').classList.contains('show');
    function show(name){view=name;$('#sensitiveBody').innerHTML=views[name](getProfile());$('#sensitiveBody').scrollTop=0}
    // Resolves true once the person has chosen. Closing the sheet leaves it pending: nothing is saved and the text stays put.
    function ensure(){
      const profile=getProfile();
      if(!profile||!('sensitive_consent' in profile)||typeof profile.sensitive_consent==='boolean')return Promise.resolve(true);
      if(saving)return new Promise(()=>{});
      show('ask');openModal('sensitiveModal');return new Promise(done=>{resolve=done});
    }
    function openSettings(){if(saving)return;resolve=null;show('settings');openModal('sensitiveModal')}
    async function choose(agreed,pressed){
      if(saving)return;
      const from=view,buttons=[...$('#sensitiveBody').querySelectorAll('[data-sensitive]')],text=pressed.textContent,box=$('#sensitiveBody').querySelector('[data-sensitive-error]');
      saving=true;box.classList.add('hidden');buttons.forEach(b=>{b.disabled=true});pressed.textContent='저장하는 중…';
      try{setProfile(await DB.setSensitiveConsent(agreed))}
      catch(error){
        report('민감정보 동의',error);box.textContent=from==='ask'?'저장하지 못했어요. 적은 내용은 그대로 있어요.':'저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.';box.classList.remove('hidden');
        buttons.forEach(b=>{b.disabled=false});pressed.textContent=text;return;
      }finally{saving=false}
      // Closed while saving: the choice stands, but the entry is not saved on its own.
      const next=isOpen()?resolve:null;resolve=null;if(isOpen())dismissModal('sensitiveModal');
      if(from==='ask')next?.(true);else toast(agreed?'민감정보 저장에 동의했어요.':'동의를 거뒀어요.');
    }
    function bind(){
      $('#sensitiveBody').addEventListener('click',event=>{
        const pressed=event.target.closest('[data-sensitive]');if(!pressed||saving)return;
        const action=pressed.dataset.sensitive;
        if(action==='withdraw')show('withdraw');else if(action==='keep')show('settings');else return choose(action==='agree',pressed);
      });
      $('#sensitiveOpen').addEventListener('click',openSettings);
    }
    return{bind,ensure,openSettings};
  }
  global.HaruSensitiveConsent={create,views,label,dateText};
})(typeof window==='undefined'?globalThis:window);
