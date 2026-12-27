// Templates for the Stitch 기록 screens ("기록 (목록)", "기록 (쓰기)", "기록 (수정)", "기록 (상태 모음)", confirmed 2026-12-27).
// Dates and escaping come from js/diary-ui.js so both pages read the same; js/app.js keeps the data flow.
(function(global){
  'use strict';
  const D=global.HaruDiaryUI,esc=D.esc;
  const DAYS=['일','월','화','수','목','금','토'];
  // "12월 27일 (일)": the composer shows the date in half a row, so the year is left out.
  function composerDate(v){const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(v||''));if(!m)return '';const d=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));return `${d.getMonth()+1}월 ${d.getDate()}일 (${DAYS[d.getDay()]})`}
  const line='viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  const icon={
    star:on=>`<svg class="w-4 h-4" viewBox="0 0 24 24" fill="${on?'currentColor':'none'}" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
    more:`<svg class="w-4 h-4" ${line}><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>`,
    x:'<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    left:`<svg class="w-4 h-4" ${line}><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`,
    right:`<svg class="w-4 h-4" ${line}><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`
  };
  const menuItem='w-full min-h-[44px] px-3.5 text-left text-xs font-medium hover:bg-[#FAF9F6] transition-colors';
  const headButton='w-11 h-11 flex items-center justify-center hover:bg-[#FAF9F6] rounded-xl transition-colors';
  const ordered=media=>[...(media||[])].sort((a,b)=>a.sort_order-b.sort_order);
  // One record card. `audience` is the published copy's audience, or '' when it is not in 광장.
  function card(r,{audience='',favorite=false,urlOf=()=>''}={}){
    const id=esc(r.id),media=ordered(r.record_media);
    const body=r.body?`<div class="space-y-1.5" data-collapsible><p class="collapsible-text text-[15px] leading-relaxed text-[#424844]">${esc(r.body)}</p><button type="button" class="text-expand hidden text-xs font-semibold text-[#1E3A2F] min-h-[32px] flex items-center" data-toggle-copy aria-expanded="false">더보기</button></div>`:'';
    const tags=r.tags?.length?`<p class="text-xs font-medium text-[#1E3A2F] leading-relaxed break-words">${r.tags.map(t=>`<span class="inline-block max-w-full">#${esc(t)}</span>`).join(' ')}</p>`:'';
    const photos=media.length?`<div class="grid grid-cols-3 gap-2 pt-1">${media.map((m,i)=>`<button type="button" class="aspect-square rounded-xl overflow-hidden bg-[#F4F3F0] border border-[#E9E8E5]/50" data-lightbox="${esc(urlOf(m.id))}" aria-label="사진 ${i+1} 크게 보기"><img class="block w-full h-full object-cover" src="${esc(urlOf(m.id))}" alt="${esc(m.original_name||'기록 사진')}" loading="lazy"></button>`).join('')}</div>`:'';
    const share=audience
      ?`<button type="button" class="${menuItem} text-[#1A1C1A]" data-publish="record:${id}">공유 업데이트</button><button type="button" class="${menuItem} text-[#1A1C1A]" data-unpublish="record:${id}">공유 취소</button>`
      :`<button type="button" class="${menuItem} text-[#1A1C1A]" data-publish="record:${id}">광장 공유</button>`;
    return `<article class="bg-white rounded-2xl border border-[#F0EFEA] shadow-subtle p-4 space-y-2.5 relative" data-record-card="${id}">
<div class="flex items-center justify-between min-h-[44px] gap-2"><div class="flex items-center gap-2 flex-wrap min-w-0 flex-1"><span class="text-xs font-bold text-[#1A1C1A] tabular-nums whitespace-nowrap">${esc(D.dateLabel(r.entry_date))}</span>${audience?`<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#C3ECD6] text-[#133E2B] whitespace-nowrap">${audience==='public'?'광장 공개':'팔로워 공개'}</span>`:''}</div>
<div class="flex items-center gap-0.5 shrink-0"><button type="button" class="${headButton} ${favorite?'text-[#1E3A2F]':'text-[#8E928F]'}" data-favorite-record="${id}" aria-pressed="${favorite}" aria-label="즐겨찾기">${icon.star(favorite)}</button><div class="relative"><details data-record-menu><summary class="${headButton} text-[#8E928F] cursor-pointer list-none" aria-label="기록 메뉴" aria-expanded="false">${icon.more}</summary><div class="absolute right-0 top-full mt-1 w-36 bg-white rounded-xl border border-[#F0EFEA] shadow-lg py-1 z-20"><button type="button" class="${menuItem} text-[#1A1C1A]" data-edit-record="${id}">수정</button>${share}<div class="my-1 border-t border-[#F0EFEA]"></div><button type="button" class="${menuItem} text-[#B45650] hover:bg-[#FDF0EE]" data-delete-record="${id}">삭제</button></div></details></div></div></div>
${body}${tags}${photos}</article>`;
  }
  // Empty states: nothing written yet, nothing matches the search, or no favourites.
  function empty(kind){
    const box=inner=>`<div class="bg-white rounded-2xl border border-[#F0EFEA] shadow-subtle p-8 text-center">${inner}</div>`,text=t=>`<p class="text-xs text-[#8E928F]">${t}</p>`;
    if(kind==='search')return box(`${text('검색 결과가 없어요.')}<button type="button" class="mt-2 min-h-[44px] px-2 text-xs font-semibold text-[#1E3A2F]" data-record-search-reset>검색 초기화</button>`);
    if(kind==='favorites')return box(`${text('즐겨찾기한 기록이 없어요.')}<p class="mt-1 text-[11px] text-[#8E928F]">카드의 별을 누르면 여기에 모여요.</p>`);
    return box(text('아직 남긴 기록이 없어요.'));
  }
  // Composer photos: saved ones can be deleted and reordered, newly picked ones only dropped.
  function thumbs(saved,fresh,urlOf){
    const del='absolute -top-1.5 -right-1.5 w-6 h-6 bg-white border border-[#E9E8E5] shadow-sm rounded-full flex items-center justify-center text-[#8E928F] hover:text-[#B45650] transition-colors';
    const tile=(src,alt,button,below='')=>`<div class="space-y-1"><div class="relative aspect-square rounded-xl border border-[#E9E8E5]/60 bg-[#F4F3F0]"><img class="block w-full h-full object-cover rounded-xl" src="${esc(src)}" alt="${esc(alt)}">${button}</div>${below}</div>`;
    const list=ordered(saved);
    const move=(m,i)=>{const b=(dir,label,off,svg)=>`<button type="button" class="min-h-[44px] flex items-center justify-center rounded-lg bg-[#FAF9F6] border border-[#F0EFEA] text-[#424844]" data-move-media="${esc(m.id)}" data-direction="${dir}" aria-label="${label}"${off?' disabled':''}>${svg}</button>`;return list.length<2?'':`<div class="grid grid-cols-2 gap-1">${b('up',`사진 ${i+1} 앞으로`,i===0,icon.left)}${b('down',`사진 ${i+1} 뒤로`,i===list.length-1,icon.right)}</div>`};
    return list.map((m,i)=>tile(urlOf(m.id),`올린 사진 ${i+1}`,`<button type="button" class="${del}" data-remove-existing-photo="${esc(m.id)}" aria-label="사진 삭제">${icon.x}</button>`,move(m,i)))
      .concat(fresh.map((x,i)=>tile(x.url,`새 사진 ${i+1}`,`<button type="button" class="${del}" data-remove-new-photo="${i}" aria-label="사진 제외">${icon.x}</button>`))).join('');
  }
  const segOn=['bg-white','text-[#1A1C1A]','font-bold','shadow-subtle'],segOff=['text-[#8E928F]','font-medium'];
  // 전체 | 즐겨찾기 mirrors the hidden #recordFilter select.
  function syncFilter(select,host){if(!select||!host)return;host.querySelectorAll('[data-record-filter]').forEach(b=>{const on=b.dataset.recordFilter===select.value;b.setAttribute('aria-pressed',String(on));segOn.forEach(c=>b.classList.toggle(c,on));segOff.forEach(c=>b.classList.toggle(c,!on))})}
  global.HaruRecordUI={composerDate,card,empty,thumbs,syncFilter};
})(typeof window!=='undefined'?window:globalThis);
