// Templates for the Stitch 일기 screens ("일기 (목록)", "일기 (쓰기)", "일기 (수정)", "일기 (상태 모음)", confirmed 2026-11-28).
// Markup follows the Stitch export class-for-class; js/app.js keeps the data flow (load, save, drafts, publish, delete).
(function(global){
  'use strict';
  const MOODS=['🙂 좋음','😌 평온','😐 보통','😔 슬픔','😤 힘듦'];
  const DAYS=['일','월','화','수','목','금','토'];
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const parse=v=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(v||''));if(!m)return null;const d=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));return Number.isNaN(d.getTime())?null:d};
  // "2026년 11월 27일 (금)" everywhere a diary date is shown.
  function dateLabel(v){const d=parse(v);return d?`${d.getFullYear()}년 ${d.getMonth()+1}월 ${d.getDate()}일 (${DAYS[d.getDay()]})`:''}
  // Short form for the date filter chip: "11월 27일" (no weekday so it fits the 360px chip; user choice 2026-11-28).
  function shortDate(v){const d=parse(v);return d?`${d.getMonth()+1}월 ${d.getDate()}일`:''}
  const icon={
    image:'<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
    more:'<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>',
    x:'<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
  };
  const menuItem='w-full min-h-[44px] px-3.5 text-left text-xs font-medium hover:bg-[#FAF9F6] transition-colors';
  // One diary card. `published` toggles the 광장 공개 badge and the 공유 업데이트/공유 취소 menu items.
  function card(r,{published=false,urlOf=()=>''}={}){
    const media=[...(r.record_media||[])].sort((a,b)=>a.sort_order-b.sort_order);
    const title=r.title?`<h2 class="text-base font-bold text-[#1A1C1A] tracking-tight break-words">${esc(r.title)}</h2>`:'<h2 class="text-base font-bold text-[#8E928F] tracking-tight">오늘의 일기</h2>';
    const body=r.body?`<div class="space-y-1.5" data-collapsible><p class="collapsible-text text-[15px] leading-relaxed text-[#424844]">${esc(r.body)}</p><button type="button" class="text-expand hidden text-xs font-semibold text-[#1E3A2F] min-h-[32px] flex items-center" data-toggle-copy aria-expanded="false">더보기</button></div>`:'';
    const photos=media.length?`<div class="grid grid-cols-3 gap-2 pt-1">${media.map((m,i)=>`<button type="button" class="aspect-square rounded-xl overflow-hidden bg-[#F4F3F0] border border-[#E9E8E5]/50" data-lightbox="${esc(urlOf(m.id))}" aria-label="사진 ${i+1} 크게 보기"><img class="w-full h-full object-cover" src="${esc(urlOf(m.id))}" alt="${esc(m.original_name||'일기 사진')}" loading="lazy"></button>`).join('')}</div>`:'';
    const share=published
      ?`<button type="button" class="${menuItem} text-[#1A1C1A]" data-publish="diary:${esc(r.id)}">공유 업데이트</button><button type="button" class="${menuItem} text-[#1A1C1A]" data-unpublish="diary:${esc(r.id)}">공유 취소</button>`
      :`<button type="button" class="${menuItem} text-[#1A1C1A]" data-publish="diary:${esc(r.id)}">광장 공유</button>`;
    return `<article class="bg-white rounded-2xl border border-[#F0EFEA] shadow-subtle p-4 space-y-3 relative" data-diary-card="${esc(r.id)}">
<div class="flex items-center justify-between min-h-[44px] gap-2"><div class="flex items-center gap-1.5 flex-wrap min-w-0 flex-1"><span class="text-xs font-bold text-[#1A1C1A] tabular-nums whitespace-nowrap">${esc(dateLabel(r.entry_date))}</span>${r.mood?`<span class="text-xs text-[#424844] whitespace-nowrap">${esc(r.mood)}</span>`:''}${published?'<span class="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-[#C3ECD6] text-[#133E2B] whitespace-nowrap">광장 공개</span>':''}</div>
<div class="relative shrink-0"><details data-diary-menu><summary class="w-11 h-11 flex items-center justify-center text-[#8E928F] hover:text-[#1A1C1A] hover:bg-[#FAF9F6] rounded-xl cursor-pointer list-none transition-colors" aria-label="일기 메뉴" aria-expanded="false">${icon.more}</summary><div class="absolute right-0 top-full mt-1 w-32 bg-white rounded-xl border border-[#F0EFEA] shadow-lg py-1 z-20"><button type="button" class="${menuItem} text-[#1A1C1A]" data-edit-diary="${esc(r.id)}">수정</button>${share}<div class="my-1 border-t border-[#F0EFEA]"></div><button type="button" class="${menuItem} text-[#B45650] hover:bg-[#FDF0EE]" data-delete-simple-record="${esc(r.id)}" data-return-page="diary">삭제</button></div></details></div></div>
${title}${body}${photos}</article>`;
  }
  // Empty states: no diary at all, or nothing matches the search.
  function empty(kind){
    return kind==='search'
      ?'<div class="bg-white rounded-2xl border border-[#F0EFEA] shadow-subtle p-8 text-center"><p class="text-xs text-[#8E928F]">조건에 맞는 일기가 없습니다.</p><button type="button" class="mt-2 min-h-[44px] px-2 text-xs font-semibold text-[#1E3A2F]" data-diary-search-reset>검색 초기화</button></div>'
      :'<div class="bg-white rounded-2xl border border-[#F0EFEA] shadow-subtle p-8 text-center"><p class="text-xs text-[#8E928F]">아직 작성한 일기가 없습니다.</p></div>';
  }
  // Composer photo thumbnails: saved photos (× deletes from the diary) then newly picked ones (× drops them).
  function thumbs(existing,fresh,urlOf){
    const del='absolute -top-1.5 -right-1.5 w-6 h-6 bg-white border border-[#E9E8E5] shadow-sm rounded-full flex items-center justify-center text-[#8E928F] hover:text-[#B45650] transition-colors';
    const tile=(src,alt,btn)=>`<div class="relative aspect-square rounded-xl border border-[#E9E8E5]/60 bg-[#F4F3F0]"><img class="block w-full h-full object-cover rounded-xl" src="${esc(src)}" alt="${esc(alt)}">${btn}</div>`;
    return existing.map((m,i)=>tile(urlOf(m.id),`기존 사진 ${i+1}`,`<button type="button" class="${del}" data-remove-diary-media="${esc(m.id)}" aria-label="사진 삭제">${icon.x}</button>`))
      .concat(fresh.map((x,i)=>tile(x.url,`새 사진 ${i+1}`,`<button type="button" class="${del}" data-remove-new-diary-photo="${i}" aria-label="사진 제외">${icon.x}</button>`))).join('');
  }
  const chipOff=['bg-[#FAF9F6]','border-[#E9E8E5]','text-[#424844]','font-medium'],chipOn=['bg-[#E8F1EC]','border-[#1E3A2F]','text-[#1E3A2F]','font-semibold'];
  // Mood chips mirror the hidden #diaryMood select (the value stored in records.mood stays "🙂 좋음" etc.).
  function syncMood(select,host){if(!select||!host)return;host.querySelectorAll('[data-diary-mood]').forEach(chip=>{const on=chip.dataset.diaryMood===select.value;chip.setAttribute('aria-pressed',String(on));chipOn.forEach(c=>chip.classList.toggle(c,on));chipOff.forEach(c=>chip.classList.toggle(c,!on))})}
  // Tapping the chosen mood again clears it (= 선택 안 함).
  function pickMood(select,value){if(!select)return;select.value=select.value===value?'':value;select.dispatchEvent(new Event('input',{bubbles:true}))}
  global.HaruDiaryUI={MOODS,dateLabel,shortDate,card,empty,thumbs,syncMood,pickMood,esc};
})(typeof window!=='undefined'?window:globalThis);
