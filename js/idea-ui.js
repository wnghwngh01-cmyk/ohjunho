// Templates for the Stitch 아이디어 screens ("아이디어 (목록)", "아이디어 (쓰기)", "아이디어 (수정)", "아이디어 (상태 모음)", confirmed 2026-12-29).
// Escaping comes from js/diary-ui.js; js/app.js keeps the data flow.
(function(global){
  'use strict';
  const esc=global.HaruDiaryUI.esc;
  const DAYS=['일','월','화','수','목','금','토'];
  // Last edit, in this device's time zone: "12월 29일 (화)", with the year once it is not this year.
  function when(v,now=new Date()){const d=new Date(v||NaN);if(Number.isNaN(d.getTime()))return '';return `${d.getFullYear()===now.getFullYear()?'':`${d.getFullYear()}년 `}${d.getMonth()+1}월 ${d.getDate()}일 (${DAYS[d.getDay()]})`}
  const line='viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  const icon={
    more:`<svg class="w-5 h-5" ${line}><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>`,
    x:`<svg class="w-3.5 h-3.5" ${line}><path d="M18 6 6 18M6 6l12 12"/></svg>`,
    plus:`<svg class="w-5 h-5" ${line}><path d="M12 5v14M5 12h14"/></svg>`
  };
  const menuItem='w-full flex items-center px-4 min-h-[44px] text-sm font-medium hover:bg-[#F4F3F0] transition-colors';
  const ordered=media=>[...(media||[])].sort((a,b)=>a.sort_order-b.sort_order);
  function card(i,{urlOf=()=>''}={}){
    const id=esc(i.id),media=ordered(i.idea_media);
    const photos=media.length?`<div class="grid grid-cols-3 gap-2">${media.map((m,n)=>`<button type="button" class="aspect-square rounded-xl overflow-hidden bg-[#F4F3F0]" data-lightbox="${esc(urlOf(m.id))}" aria-label="사진 ${n+1} 크게 보기"><img class="block w-full h-full object-cover" src="${esc(urlOf(m.id))}" alt="${esc(m.original_name||'아이디어 사진')}" loading="lazy"></button>`).join('')}</div>`:'';
    return `<article class="bg-white rounded-2xl border border-[#EFEEEB] p-4 space-y-2.5" data-idea-card="${id}">
<div class="flex items-start justify-between gap-2"><h2 class="idea-title min-w-0 flex-1 pt-2 text-base leading-6 font-bold text-[#1A1C1A]">${esc(i.title)}</h2><details class="relative shrink-0 -mr-2 -mt-1" data-idea-menu><summary class="w-11 h-11 flex items-center justify-center rounded-xl text-[#424844] hover:bg-[#F4F3F0] cursor-pointer list-none transition-colors" aria-label="아이디어 메뉴" aria-expanded="false">${icon.more}</summary><div class="absolute right-0 top-12 z-20 w-28 bg-white border border-[#E3E2E0] rounded-xl shadow-sm overflow-hidden"><button type="button" class="${menuItem} text-[#1A1C1A]" data-edit-idea="${id}">수정</button><button type="button" class="${menuItem} text-[#BA1A1A] border-t border-[#E3E2E0]" data-delete-idea="${id}">삭제</button></div></details></div>
<div class="idea-copy" data-collapsible><p class="collapsible-text text-[15px] leading-6 text-[#424844]${i.body?'':' hidden'}">${esc(i.body||'')}</p><button type="button" class="text-expand hidden min-w-[44px] min-h-[44px] flex items-center justify-start text-sm font-medium text-[#416655]" data-toggle-copy aria-expanded="false">더보기</button></div>
${photos}<p class="text-xs font-medium text-[#727974] tabular-nums">${esc(when(i.updated_at||i.created_at))}</p></article>`;
  }
  // Nothing written yet, nothing matches the search, or the list could not be loaded.
  function empty(kind){
    const box=inner=>`<div class="bg-white rounded-2xl border border-[#EFEEEB] px-5 py-8 text-center">${inner}</div>`,text=t=>`<p class="text-[15px] leading-6 text-[#1A1C1A]">${t}</p>`;
    if(kind==='search')return box(`${text('검색 결과가 없어요.')}<button type="button" class="mt-2 min-h-[44px] px-2 text-sm font-medium text-[#416655] underline underline-offset-4" data-idea-search-reset>검색 초기화</button>`);
    if(kind==='error')return box(`${text('아이디어를 불러오지 못했어요.')}<button type="button" class="mt-3 min-h-[44px] px-5 rounded-xl border border-[#E9E8E5] bg-white text-sm font-medium text-[#1A1C1A]" data-idea-retry>다시 불러오기</button>`);
    return box(`${text('아직 적어 둔 아이디어가 없어요.')}<p class="mt-1.5 text-[13px] leading-5 text-[#727974]">제목 한 줄만 적어도 돼요.</p>`);
  }
  // Composer photos: saved ones first, then newly picked ones, then the 사진 추가 tile until `limit` is reached.
  function thumbs(saved,fresh,{urlOf=()=>'',limit=6,busy=false}={}){
    const tile=(src,alt,attr,label)=>`<div class="relative aspect-square rounded-xl overflow-hidden bg-[#F4F3F0]"><img class="block w-full h-full object-cover" src="${esc(src)}" alt="${esc(alt)}">${busy?'':`<button type="button" class="absolute top-0 right-0 w-11 h-11 flex items-start justify-end p-1.5" ${attr} aria-label="${label}"><span class="w-6 h-6 rounded-full bg-[#1A1C1A]/70 text-white flex items-center justify-center">${icon.x}</span></button>`}</div>`;
    const tiles=ordered(saved).map((m,n)=>tile(urlOf(m.id),`올린 사진 ${n+1}`,`data-remove-idea-photo="${esc(m.id)}"`,'사진 삭제')).concat(fresh.map((x,n)=>tile(x.url,`새 사진 ${n+1}`,`data-remove-new-idea-photo="${n}"`,'사진 제외')));
    if(tiles.length&&tiles.length<limit&&!busy)tiles.push(`<button type="button" class="aspect-square rounded-xl border border-dashed border-[#C1C8C3] bg-[#F4F3F0]/60 flex flex-col items-center justify-center gap-1 text-[#424844]" data-idea-photo-add>${icon.plus}<span class="text-xs font-medium">사진 추가</span></button>`);
    return tiles.join('');
  }
  global.HaruIdeaUI={when,card,empty,thumbs};
})(typeof window!=='undefined'?window:globalThis);
