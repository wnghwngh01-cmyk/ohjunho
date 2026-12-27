// Templates for the Stitch 독서록 screens ("독서록 (목록)", "독서록 (쓰기)", "독서록 (수정)", "독서록 (상태 모음)", confirmed 2026-12-27).
// Status, author and rating live in the record's tags (상태:, 저자:, 평점:); js/app.js reads them and keeps the data flow.
(function(global){
  'use strict';
  const esc=global.HaruDiaryUI.esc;
  const STAR='M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z';
  const more='<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>';
  // The sign before each status: filled dot, check, empty ring, grey bar.
  const MARK={
    '읽는 중':['gap-1.5 text-inkSecondary','<span class="w-2 h-2 rounded-full bg-forest inline-block"></span>'],
    '완독':['gap-1 text-forest','<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'],
    '읽고 싶음':['gap-1.5 text-inkSecondary','<span class="w-2 h-2 rounded-full border border-inkMuted inline-block"></span>'],
    '중단':['gap-1.5 text-inkMuted','<span class="w-2.5 h-0.5 bg-inkMuted rounded-full inline-block"></span>']
  };
  function statusLabel(status){const [tone,mark]=MARK[status]||['text-inkSecondary',''];return `<span class="inline-flex items-center ${tone} text-xs font-medium whitespace-nowrap">${mark}<span>${esc(status||'독서')}</span></span>`}
  function stars(rating){
    const n=Math.min(5,Math.max(0,Math.trunc(Number(rating))||0));if(!n)return '';
    return `<div class="flex items-center gap-0.5" role="img" aria-label="별점 ${n}점">${[1,2,3,4,5].map(i=>i<=n?`<svg class="w-4 h-4 text-forest" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${STAR}"/></svg>`:`<svg class="w-4 h-4 text-[#727973]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="${STAR}"/></svg>`).join('')}</div>`;
  }
  const menuItem='w-full min-h-[44px] px-3.5 text-left text-xs font-medium whitespace-nowrap';
  // One book card. `audience` is the published copy's audience, or '' when it is not in 광장.
  function card(r,{author='',status='',rating='',audience=''}={}){
    const id=esc(r.id),plain=`${menuItem} text-ink hover:bg-softBg`;
    const share=audience
      ?`<button type="button" class="${plain}" data-publish="book:${id}">공유 업데이트</button><button type="button" class="${plain}" data-unpublish="book:${id}">공유 취소</button>`
      :`<button type="button" class="${plain}" data-publish="book:${id}">광장 공유</button>`;
    const note=r.body?`<div class="space-y-1" data-collapsible><p class="collapsible-text text-[15px] text-inkSecondary leading-relaxed">${esc(r.body)}</p><button type="button" class="text-expand hidden min-h-[44px] text-xs font-semibold text-forest" data-toggle-copy aria-expanded="false">더보기</button></div>`:'';
    return `<article class="bg-white border border-cardBorder rounded-2xl shadow-subtle p-4 space-y-2.5" data-book-card="${id}">
<div class="flex items-center justify-between gap-2"><div class="flex items-center gap-2 flex-wrap min-w-0">${statusLabel(status)}${audience?`<span class="inline-flex items-center px-2 py-0.5 rounded-full bg-mintBadge text-mintText text-[11px] font-semibold whitespace-nowrap">${audience==='public'?'광장 공개':'팔로워 공개'}</span>`:''}</div>
<details class="relative shrink-0 -mr-2 -my-2" data-book-menu><summary class="list-none cursor-pointer w-11 h-11 flex items-center justify-center rounded-xl text-inkMuted" aria-label="독서록 메뉴" aria-expanded="false">${more}</summary><div class="absolute right-2 top-11 z-20 w-36 bg-white border border-cardBorder rounded-xl shadow-lg py-1"><button type="button" class="${plain}" data-edit-book="${id}">수정</button>${share}<div class="border-t border-cardBorder my-1"></div><button type="button" class="${menuItem} text-coral hover:bg-coralSoft" data-delete-simple-record="${id}" data-return-page="books">삭제</button></div></details></div>
<div class="space-y-1"><h2 class="text-[16px] font-bold text-ink leading-snug line-clamp-2 break-words">${esc(r.title||'제목 없는 책')}</h2><p class="text-[13px] ${author?'text-inkSecondary':'text-inkMuted'} break-words">${esc(author||'저자 미입력')}</p></div>
${stars(rating)}${note}</article>`;
  }
  // Empty states: no books yet, nothing matches the search, or no book in the chosen status.
  function empty(kind){
    const box=(text,button='')=>`<div class="bg-white border border-cardBorder rounded-2xl shadow-subtle px-4 py-10 text-center space-y-2"><p class="text-sm text-inkMuted">${text}</p>${button?`<button type="button" class="min-h-[44px] px-3 text-xs font-semibold text-forest" data-book-search-reset>${button}</button>`:''}</div>`;
    if(kind==='search')return box('검색 결과가 없어요.','검색 초기화');
    if(kind==='status')return box('이 상태의 책이 없어요.','모든 상태 보기');
    return box('아직 남긴 독서록이 없어요.');
  }
  const swap=(el,on,onClasses,offClasses)=>{onClasses.forEach(c=>el.classList.toggle(c,on));offClasses.forEach(c=>el.classList.toggle(c,!on))};
  // The four status buttons mirror the hidden #bookStatus select.
  function syncStatus(select,host){host.querySelectorAll('[data-book-status]').forEach(b=>{const on=b.dataset.bookStatus===select.value;b.setAttribute('aria-pressed',String(on));swap(b,on,['border-forest','bg-forestSoft','font-semibold','text-forest'],['border-inputBorder','bg-ivory','font-medium','text-inkSecondary'])})}
  // The five stars mirror the hidden #bookRating input; 별점 지우기 shows only when there is a rating to clear.
  function syncRating(input,host,clear){
    const n=Number(input.value)||0;
    host.querySelectorAll('[data-book-star]').forEach(b=>{const value=Number(b.dataset.bookStar),on=value<=n,svg=b.querySelector('svg');b.setAttribute('aria-pressed',String(value===n));swap(b,on,['text-forest'],['text-[#727973]']);svg.setAttribute('fill',on?'currentColor':'none');svg.setAttribute('stroke',on?'none':'currentColor')});
    clear.classList.toggle('hidden',!n);
  }
  global.HaruBookUI={card,empty,stars,syncStatus,syncRating};
})(typeof window!=='undefined'?window:globalThis);
