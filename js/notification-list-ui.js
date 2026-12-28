// Templates for the Stitch 알림함 screens ("알림함 (목록)", "알림함 (댓글이 달린 글)", "알림함 (상태 모음)", confirmed 2026-12-28).
// js/app.js collects the notifications, decides what is read and handles taps; this file only draws.
(function(global){
  'use strict';
  const esc=global.HaruDiaryUI.esc;
  const icon=(cls,inner)=>`<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const ICONS={
    event:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    todos:'<path d="M20 6 9 17l-5-5"/>',
    comment:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    reply:'<path d="m9 14-5-5 5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
    notice:'<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>'
  };
  const CROSS='<path d="M18 6 6 18"/><path d="m6 6 12 12"/>';
  const dayStart=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime();
  // 방금 전 · 10분 전 · 3시간 전 · 어제 · 12월 24일 · 2025년 12월 24일
  function timeLabel(value,now=new Date()){
    const at=new Date(value);if(!value||Number.isNaN(at.getTime()))return'';
    const days=Math.round((dayStart(now)-dayStart(at))/86400000),minutes=Math.floor((now-at)/60000);
    if(days<=0){if(minutes<1)return'방금 전';return minutes<60?`${minutes}분 전`:`${Math.floor(minutes/60)}시간 전`}
    if(minutes<60)return`${Math.max(1,minutes)}분 전`;
    if(days===1)return'어제';
    return`${at.getFullYear()===now.getFullYear()?'':`${at.getFullYear()}년 `}${at.getMonth()+1}월 ${at.getDate()}일`;
  }
  function clockLabel(value){const at=new Date(value);if(!value||Number.isNaN(at.getTime()))return'';return`${at.getMonth()+1}월 ${at.getDate()}일 ${String(at.getHours()).padStart(2,'0')}:${String(at.getMinutes()).padStart(2,'0')}`}
  const ICON_TONE=[['bg-[#E8F1EC]','text-[#1E3A2F]'],['bg-[#F4F3F0]','text-[#424844]']],TITLE_TONE=[['font-semibold','text-[#1A1C1A]'],['font-normal','text-[#424844]']];
  const moreButton='<button type="button" class="text-expand hidden relative z-10 text-[13px] font-medium text-[#1E3A2F] min-h-[44px] px-2 -mr-2 flex items-center -my-3" data-toggle-copy aria-expanded="false">더보기</button>';
  // The title button stretches over the whole row; × and 더보기 sit above it.
  function row(item,now){
    const tone=item.read?1:0,time=timeLabel(item.createdAt,now),longCopy=item.key.startsWith('operator:');
    const foot=time||longCopy?`<div class="flex items-center justify-between pt-0.5"><p class="text-[12px] text-[#8E928F]">${esc(time)}</p>${longCopy?moreButton:''}</div>`:'';
    return `<article class="relative flex items-start gap-3 px-4 py-3.5" data-notification-key="${esc(item.key)}"${longCopy?' data-collapsible':''}>
<div class="w-9 h-9 rounded-full ${ICON_TONE[tone].join(' ')} shrink-0 flex items-center justify-center mt-0.5" data-notification-icon>${icon('w-[18px] h-[18px]',ICONS[item.icon]||ICONS.notice)}</div>
<div class="flex-1 min-w-0 space-y-1"><div class="flex items-center gap-1.5">${item.read?'':'<span class="w-2 h-2 rounded-full bg-[#1E3A2F] shrink-0" data-notification-dot><span class="sr-only">새 알림</span></span>'}<button type="button" class="min-w-0 truncate text-left text-[14px] ${TITLE_TONE[tone].join(' ')} after:absolute after:inset-0 after:content-['']" data-notification-open>${esc(item.title)}</button></div>
<p class="${longCopy?'collapsible-text ':'line-clamp-2 '}text-[13px] text-[#424844] leading-snug break-words">${esc(item.body)}</p>${foot}</div>
<button type="button" class="relative z-10 w-11 h-11 -mr-2 -mt-1 flex items-center justify-center shrink-0 text-[#8E928F]" data-notification-delete aria-label="${esc(item.title)} 알림 삭제">${icon('w-4 h-4',CROSS)}</button></article>`;
  }
  function section(title,items,now){return items.length?`<section class="space-y-2 pt-1"><h2 class="text-[12px] font-medium text-[#8E928F] px-1">${title}</h2><div class="bg-white rounded-2xl border border-[#F0EFEA] divide-y divide-[#F0EFEA] overflow-hidden">${items.map(x=>row(x,now)).join('')}</div></section>`:''}
  function list(items,now=new Date()){
    if(!items.length)return'<div class="bg-white rounded-2xl border border-[#F0EFEA] px-4 py-10 text-center"><p class="text-[14px] text-[#8E928F]">새로운 알림이 없습니다.</p></div>';
    return section('오늘 챙길 일',items.filter(x=>x.group==='today'),now)+section('새로운 소식',items.filter(x=>x.group!=='today'),now);
  }
  const summary=items=>{const n=items.filter(x=>!x.read).length;return n?`새 알림 ${n}개`:'새 알림 없음'};
  // Turns one drawn row into its read look without redrawing the list, so an opened notice stays open.
  function markRead(el){
    if(!el)return;el.querySelector('[data-notification-dot]')?.remove();
    for(const [target,tone] of [[el.querySelector('[data-notification-icon]'),ICON_TONE],[el.querySelector('[data-notification-open]'),TITLE_TONE]]){target?.classList.remove(...tone[0]);target?.classList.add(...tone[1])}
  }
  // One comment in the read-only post window; avatar and badge come ready-made from js/app.js.
  function comment(c,{avatar='',badge='',reply=false}={},now=new Date()){
    return `<div class="${reply?'pl-10 ':''}flex items-start gap-2.5">${avatar}<div class="flex-1 min-w-0 space-y-1"><div class="flex items-center gap-2 flex-wrap"><span class="text-[13px] font-bold text-[#1A1C1A] break-words min-w-0">${esc(c.display_name)}</span>${badge}<span class="text-[12px] text-[#8E928F] whitespace-nowrap">${esc(timeLabel(c.created_at,now))}</span></div><p class="text-[14px] text-[#424844] leading-snug whitespace-pre-wrap break-words">${c.parent_display_name?`<span class="text-[#1E3A2F] font-medium">@${esc(c.parent_display_name)}</span> `:''}${esc(c.body)}</p></div></div>`;
  }
  function post(p,{source='',count=0,comments=''}={}){
    return `<article class="px-5 py-4 space-y-2.5" data-collapsible><span class="inline-block text-[12px] font-medium text-[#1E3A2F] bg-[#E8F1EC] px-2 py-0.5 rounded-md">${esc(source)}</span><h3 class="text-[16px] font-bold text-[#1A1C1A] leading-snug break-words">${esc(p.title||'광장 게시글')}</h3>${p.body?`<p class="collapsible-text text-[15px] text-[#424844] leading-relaxed">${esc(p.body)}</p>`:''}<div class="flex items-center justify-between"><p class="text-[12px] text-[#8E928F]">${esc(clockLabel(p.published_at))}</p>${moreButton}</div></article>
${count?`<section class="border-t border-[#F0EFEA] px-5 pt-4 pb-8 space-y-4"><h4 class="text-[13px] font-bold text-[#1A1C1A]">댓글 ${count}개</h4><div class="space-y-4">${comments}</div></section>`:'<div class="border-t border-[#F0EFEA] py-8 px-5 text-center"><p class="text-[14px] text-[#8E928F]">댓글이 없습니다.</p></div>'}`;
  }
  global.HaruNotificationListUI={timeLabel,clockLabel,list,summary,markRead,comment,post};
})(typeof window!=='undefined'?window:globalThis);
