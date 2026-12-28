// Templates for the Stitch 문의 · 버그 제보 · 후원 screens ("도움 (문의)", "도움 (버그 제보)", "후원", "도움·후원 (상태 모음)", confirmed 2026-12-28).
// The two forms are static in index.html so a half-written message survives a reload of the list. js/app.js owns the data and the sending.
(function(global){
  'use strict';
  const esc=value=>String(value??'').replace(/[&<>'"]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
  const svg=(size,body)=>`<svg class="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const LOCK='<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>';
  const PAPER='<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/>';
  const SENT={contact:'보낸 문의',bug:'보낸 제보'};
  const day=(value,now=new Date())=>{const date=new Date(value);return Number.isNaN(date.getTime())?'':`${date.getFullYear()===now.getFullYear()?'':`${date.getFullYear()}년 `}${date.getMonth()+1}월 ${date.getDate()}일`};
  const card=body=>`<div class="bg-white border border-[#F0EFEA] rounded-2xl py-10 px-4 text-center text-sm text-[#8E928F]">${body}</div>`;
  const retry=(attribute,extra='px-4')=>`<button type="button" ${attribute} class="min-h-[44px] ${extra} shrink-0 text-[13px] font-semibold text-[#1E3A2F]">다시 시도</button>`;
  // entry: undefined while loading, {status:'error'} or {status:'ready',rows,more}
  const replies=entry=>{
    if(!entry||entry.status==='loading')return '<p class="text-[13px] text-[#8E928F]">답변을 불러오는 중이에요.</p>';
    if(entry.status==='error')return `<div class="flex items-center justify-between gap-3"><p class="text-[13px] text-[#8E928F]">답변을 불러오지 못했어요.</p>${retry('data-reply-retry','px-2 -mr-2')}</div>`;
    if(!entry.rows.length)return '<p class="text-[13px] leading-relaxed text-[#8E928F]">아직 답변이 없어요. 답변이 오면 알림함에서 알려 드려요.</p>';
    return entry.rows.map(row=>`<div class="bg-[#F4F3F0] rounded-xl p-3.5 space-y-1.5"><div class="flex items-center justify-between gap-2"><span class="text-xs font-bold text-[#1E3A2F]">운영자 답변</span><span class="text-xs text-[#8E928F]">${esc(day(row.created_at))}</span></div><p class="text-sm leading-relaxed text-[#1A1C1A] whitespace-pre-wrap [overflow-wrap:anywhere]">${esc(row.body)}</p></div>`).join('')+(entry.more?'<button type="button" data-reply-more class="w-full min-h-[44px] rounded-xl border border-[#E9E8E5] bg-white text-[13px] font-medium text-[#424844]">이전 답변 더 보기</button>':'');
  };
  // {kind:'contact'|'bug', status, rows, more, open, replies:{id:entry}}
  const list=({kind,status,rows,more,open,replies:answers})=>{
    if(status==='loading')return card('<p>불러오는 중이에요.</p>');
    if(status==='error')return card(`<p>${SENT[kind]}를 불러오지 못했어요.</p>${retry('data-ticket-reload')}`);
    if(!rows.length)return card(`<p>아직 ${SENT[kind]}가 없어요.</p>`);
    return `<ul class="list-none m-0 p-0 bg-white border border-[#F0EFEA] rounded-2xl divide-y divide-[#F0EFEA] overflow-hidden">${rows.map(row=>{const on=row.id===open;return `<li data-ticket="${esc(row.id)}"><button type="button" data-ticket-toggle aria-expanded="${on}" class="w-full min-h-[44px] px-4 py-3.5 flex items-center justify-between gap-3 text-left"><span class="min-w-0 flex-1"><span class="block text-sm font-bold text-[#1A1C1A] ${on?'[overflow-wrap:anywhere]':'truncate'}">${esc(row.title)}</span><span class="block mt-0.5 text-xs text-[#8E928F]">${kind==='bug'&&row.screen?`${esc(row.screen)} · `:''}${esc(day(row.created_at))}</span></span>${svg('w-5 h-5 text-[#8E928F]',on?'<path d="m18 15-6-6-6 6"/>':'<path d="m6 9 6 6 6-6"/>')}</button>${on?`<div class="px-4 pb-4 space-y-3"><p class="text-sm leading-relaxed text-[#424844] whitespace-pre-wrap [overflow-wrap:anywhere]">${esc(row.body)}</p>${replies(answers[row.id])}</div>`:''}</li>`}).join('')}</ul>${more?'<button type="button" data-ticket-more class="mt-3 w-full min-h-[44px] rounded-xl border border-[#E9E8E5] bg-white text-sm font-medium text-[#1A1C1A]">더 보기</button>':''}`;
  };
  const REWARDS=[{amount:1000,label:'리본 테두리',tier:'spectrum'},{amount:5000,label:'꽃장식 테두리, 무지개 색',tier:'blossom'},{amount:10000,label:'왕관 테두리',tier:'crown'},{amount:30000,label:'개발 의지 서약서'}];
  const won=amount=>`${Number(amount||0).toLocaleString('ko-KR')}원`;
  // status: 'loading' | 'error' | 'ready'. A failed load never reads as "0원".
  const total=(status,amount)=>status==='error'?`<p class="text-[13px] text-[#8E928F]">후원 내역을 불러오지 못했어요.</p>${retry('data-support-retry','px-2 -mr-2')}`:`<span class="text-[13px] text-[#8E928F]">지금까지 후원</span><strong class="text-lg font-bold text-[#1A1C1A] tabular-nums">${status==='ready'?won(amount):''}</strong>`;
  const rewards=({status,amount,certificate,avatar})=>REWARDS.map(row=>{
    const got=row.tier?amount>=row.amount:!!certificate;
    const mark=status!=='ready'?'':!got?`<span class="shrink-0 text-[#8E928F]">${svg('w-4 h-4',LOCK)}<span class="sr-only">아직 못 받음</span></span>`:row.tier?`<span class="flex items-center gap-1 shrink-0 text-[13px] font-medium text-[#1E3A2F]">${svg('w-4 h-4','<path d="M20 6 9 17l-5-5"/>')}받음</span>`:'<button type="button" data-pledge-open class="min-h-[44px] px-3 shrink-0 rounded-xl border border-[#E9E8E5] bg-white text-[13px] font-medium text-[#1A1C1A]">서약서 보기</button>';
    return `<li class="min-h-[72px] px-4 py-3 flex items-center justify-between gap-3"><div class="flex items-center gap-3 min-w-0"><div class="w-12 h-12 shrink-0 flex items-center justify-center${row.tier?'':' rounded-full bg-[#FAF9F6] border border-[#F0EFEA] text-[#424844]'}">${row.tier?avatar(row.tier):svg('w-5 h-5',PAPER)}</div><div class="min-w-0"><p class="text-sm font-semibold text-[#1A1C1A]">${row.label}</p><p class="mt-0.5 text-xs text-[#8E928F] tabular-nums">${won(row.amount)}</p></div></div>${mark}</li>`;
  }).join('');
  global.HaruHelpUI={day,list,replies,total,rewards,REWARDS};
})(typeof window!=='undefined'?window:globalThis);
