// Templates for the Stitch 목표 screens ("목표 (보기)", "목표 (수정)", "목표 (상태 모음)", confirmed 2026-12-28).
// js/app.js loads and saves the goals; the two edit forms live in index.html (#page-goals).
(function(global){
  'use strict';
  const esc=global.HaruDiaryUI.esc;
  const CARD='bg-white border border-[#F0EFEA] rounded-2xl shadow-[0_1px_2px_rgba(26,28,26,0.03)]';
  const CALENDAR='<svg class="w-4 h-4 text-[#424844] shrink-0" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/></svg>';
  const LINE='<hr class="my-3.5 border-t border-[#F0EFEA]">';
  const chip=(text,strong)=>`<span class="inline-flex items-center px-2.5 py-1 rounded-full ${strong?'bg-[#1E3A2F] text-white':'bg-[#E8F1EC] text-[#1E3A2F]'} text-xs font-medium whitespace-nowrap">${text}</span>`;
  const parseDay=value=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(value||''));return m?new Date(+m[1],+m[2]-1,+m[3]):null};
  const monthLabel=period=>`${Number(String(period).slice(5,7))}월 목표`;
  const previousMonth=period=>{const [y,m]=String(period).split('-').map(Number);return m===1?`${y-1}-12`:`${y}-${String(m-1).padStart(2,'0')}`};
  const filled=goal=>!!goal?.title?.trim();
  // D-184 · D-Day · 8일 지남
  function dday(deadline,today){
    const to=parseDay(deadline),from=parseDay(today);if(!to||!from)return null;
    const days=Math.round((to-from)/86400000);
    return{date:`${to.getFullYear()}년 ${to.getMonth()+1}월 ${to.getDate()}일`,label:days>0?`D-${days}`:days===0?'D-Day':`${-days}일 지남`,past:days<0};
  }
  // Splits the rows into the final goal, this month's, last month's and every earlier month (newest first).
  function split(rows,period){
    const monthly=(rows||[]).filter(g=>g.kind==='monthly'),before=previousMonth(period);
    const past=monthly.filter(g=>filled(g)&&g.period_key<period).sort((a,b)=>b.period_key.localeCompare(a.period_key));
    return{final:(rows||[]).find(g=>g.kind==='final')||null,monthly:monthly.find(g=>g.period_key===period)||null,last:past.find(g=>g.period_key===before)||null,past};
  }
  const head=(label,strong,kind)=>`<div class="flex items-center justify-between gap-2">${chip(label,strong)}<button type="button" class="min-h-[44px] min-w-[44px] px-2 -mr-2 -my-2 inline-flex items-center justify-end text-[13px] font-medium text-[#1E3A2F] whitespace-nowrap" data-goal-edit="${kind}" aria-label="${label} 수정">수정</button></div>`;
  const title=text=>`<h2 class="mt-2.5 text-[18px] font-bold leading-snug text-[#1A1C1A] break-keep break-words">${esc(text)}</h2>`;
  const note=(name,text)=>text?.trim()?`${LINE}<div data-collapsible><p class="text-xs text-[#8E928F]">${name}</p><p class="collapsible-text mt-1.5 text-[15px] leading-relaxed text-[#424844]">${esc(text)}</p><button type="button" class="text-expand hidden mt-1 min-h-[44px] px-1 -ml-1 -mb-2 inline-flex items-center text-[13px] font-medium text-[#1E3A2F]" data-toggle-copy aria-expanded="false">더보기</button></div>`:'';
  const outline='w-full min-h-[44px] rounded-xl bg-white border border-[#E9E8E5] text-sm font-medium';
  function finalCard(goal,today){
    if(!filled(goal))return `<section class="${CARD} p-4 space-y-3">${chip('최종 목표',true)}<p class="text-sm text-[#8E928F]">오래 바라볼 목표를 하나 정해 보세요.</p><button type="button" class="${outline} text-[#1E3A2F]" data-goal-edit="final">최종 목표 정하기</button></section>`;
    const d=dday(goal.deadline,today);
    return `<section class="${CARD} p-4">${head('최종 목표',true,'final')}${title(goal.title)}${d?`<div class="mt-2.5 flex items-center gap-1.5 text-[13px] whitespace-nowrap" data-goal-dday>${CALENDAR}<span class="text-[#424844]">${d.date}</span><span class="${d.past?'font-normal text-[#8E928F]':'font-bold text-[#1E3A2F]'} ml-1">${d.label}</span></div>`:''}${note('이루고 싶은 이유',goal.note)}</section>`;
  }
  function monthlyCard(goal,period,last){
    const label=monthLabel(period);
    if(filled(goal))return `<section class="${CARD} p-4">${head(label,false,'monthly')}${title(goal.title)}${note('구체적인 행동',goal.note)}</section>`;
    const intro=`${chip(label,false)}<p class="text-sm text-[#8E928F]">이번 달에 실천할 일을 하나 정해 보세요.</p>`;
    if(!last)return `<section class="${CARD} p-4 space-y-3">${intro}<button type="button" class="${outline} text-[#1E3A2F]" data-goal-edit="monthly">${label} 정하기</button></section>`;
    return `<section class="${CARD} p-4 space-y-3">${intro}<div class="flex items-center gap-2"><span class="text-xs text-[#8E928F] shrink-0">지난달 목표</span><span class="text-[13px] text-[#424844] truncate min-w-0">${esc(last.title)}</span></div><div class="space-y-2"><button type="button" class="w-full min-h-[44px] rounded-xl bg-[#1E3A2F] text-sm font-medium text-white" data-goal-edit="monthly">${label} 정하기</button><button type="button" class="${outline} text-[#424844]" data-goal-carry>지난달 목표 이어 쓰기</button></div></section>`;
  }
  function pastCard(past,open=false){
    if(!past.length)return'';
    const row=g=>`<div class="py-3 last:pb-0"><p class="text-xs text-[#8E928F]">${Number(g.period_key.slice(0,4))}년 ${Number(g.period_key.slice(5,7))}월</p><p class="mt-1 text-[15px] font-bold text-[#1A1C1A] break-words">${esc(g.title)}</p>${g.note?.trim()?`<p class="mt-1 text-[13px] text-[#424844] whitespace-pre-wrap break-words">${esc(g.note)}</p>`:''}</div>`;
    return `<details class="${CARD} group"${open?' open':''}><summary class="list-none cursor-pointer px-4 min-h-[52px] flex items-center justify-between"><span class="text-sm font-bold text-[#1A1C1A]">지난 목표 ${past.length}개</span><svg class="w-5 h-5 text-[#8E928F] transition-transform group-open:rotate-180" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><div class="px-4 pb-4"><div class="divide-y divide-[#F0EFEA] border-t border-[#F0EFEA]">${past.map(row).join('')}</div></div></details>`;
  }
  global.HaruGoalUI={dday,monthLabel,previousMonth,filled,split,finalCard,monthlyCard,pastCard};
})(typeof window!=='undefined'?window:globalThis);
