// Templates for the Stitch 오늘 화면 설정 screens ("오늘 화면 설정 (목록)", "오늘 화면 설정 (상태 모음)", confirmed 2026-12-28).
// js/app.js owns the layout and saves every change right away; js/today-layout.js holds the order rules.
(function(global){
  'use strict';
  const svg=(size,body)=>`<svg class="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  // Names match the block titles on the Today page.
  const BLOCKS={
    quote:['오늘의 한마디','<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'],
    events:['오늘 일정','<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>'],
    todos:['할 일','<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>'],
    habits:['습관','<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M21 21v-5h-5"/>'],
    protein:['단백질 섭취량','<path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/>'],
    budget:['가계부 요약','<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/>'],
    records:['하루 기록','<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/>']
  };
  const label=id=>BLOCKS[id][0];
  const CARD='bg-white border border-[#F0EFEA] rounded-2xl';
  const arrow=(name,index,delta,off)=>`<button type="button" data-layout-move="${index}" data-delta="${delta}" ${off?'disabled':''} aria-label="${name} ${delta<0?'위로':'아래로'}" class="w-11 h-11 flex items-center justify-center rounded-xl text-[#424844] active:bg-[#F4F3F0] disabled:text-[#D6D3CC]">${svg('w-[18px] h-[18px]',delta<0?'<path d="m18 15-6-6-6 6"/>':'<path d="m6 9 6 6 6-6"/>')}</button>`;
  function row(item,index,count,moved){
    const [name,icon]=BLOCKS[item.id],on=item.enabled,tone=on?'text-[#1A1C1A]':'text-[#8E928F]';
    return `<li data-layout-row="${item.id}" class="h-16 px-4 flex items-center transition-colors duration-500 ${moved===item.id?'bg-[#E8F1EC]':''}"><span class="w-9 h-9 rounded-full bg-[#F4F3F0] flex items-center justify-center shrink-0 ${on?'text-[#424844]':'text-[#8E928F]'}">${svg('w-[18px] h-[18px]',icon)}</span><span class="ml-3 flex-1 min-w-0 truncate text-sm font-bold ${tone}">${name}</span><span class="flex shrink-0">${arrow(name,index,-1,index===0)}${arrow(name,index,1,index===count-1)}</span><button type="button" role="switch" data-layout-toggle="${item.id}" aria-checked="${on}" aria-label="${name} 표시" class="ml-1 w-11 h-11 flex items-center shrink-0 rounded-xl"><span class="w-11 h-[26px] p-0.5 flex rounded-full ${on?'bg-[#1E3A2F] justify-end':'bg-[#D6D3CC]'}"><span class="w-[22px] h-[22px] rounded-full bg-white"></span></span></button></li>`;
  }
  const message=(text,button='')=>`<div class="${CARD} py-10 px-4 text-center text-sm text-[#8E928F]"><p>${text}</p>${button}</div>`;
  // {status:'loading'|'error'|'ready', layout, defaults, moved}
  function view({status,layout,defaults,moved}){
    if(status==='loading')return message('불러오는 중이에요.');
    if(status==='error')return message('설정을 불러오지 못했어요.','<button type="button" data-layout-retry class="mt-1 min-h-[44px] px-4 text-[13px] font-medium text-[#1E3A2F]">다시 시도</button>');
    const shown=layout.filter(x=>x.enabled).length,changed=JSON.stringify(layout)!==JSON.stringify(defaults);
    return `<div class="min-h-[44px] flex items-center justify-between gap-2"><p class="text-sm font-bold text-[#1A1C1A] tabular-nums">${shown?`${layout.length}개 중 ${shown}개 표시`:'표시하는 항목 없음'}</p>${changed?'<button type="button" id="todaySettingsReset" class="min-h-[44px] px-3.5 rounded-xl bg-white border border-[#E9E8E5] text-[13px] font-medium text-[#1E3A2F] whitespace-nowrap active:bg-[#F4F3F0]">기본값으로</button>':''}</div><ul class="${CARD} list-none m-0 p-0 divide-y divide-[#F0EFEA] overflow-hidden">${layout.map((x,i)=>row(x,i,layout.length,moved)).join('')}</ul>${shown?'':'<p class="text-center text-[13px] text-[#8E928F]">오늘 화면에는 인사말과 목표만 보여요.</p>'}`;
  }
  global.HaruTodaySettingsUI={view,label};
})(window);
