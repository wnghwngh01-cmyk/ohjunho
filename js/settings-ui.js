// Templates for the Stitch 설정 screens ("설정 (목록)", "설정 (프로필 수정)", "설정 (꾸미기)", "설정 (상태 모음)", confirmed 2026-12-28).
// The page frame is static in index.html because the notification module binds to its inputs once. js/app.js owns the data and the saving.
(function(global){
  'use strict';
  const esc=value=>String(value??'').replace(/[&<>'"]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
  const svg=(size,body)=>`<svg class="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const LOCK='<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>';
  const FRAMES={none:'기본',simple:'심플',spectrum:'리본',blossom:'꽃장식',crown:'왕관'};
  const COLORS={sage:['세이지','bg-[#80AD95]'],rose:['장미','bg-[#CE8B91]'],sky:['하늘','bg-[#86B4CF]'],lilac:['라일락','bg-[#A58BC9]'],gold:['샴페인','bg-[#D2B47D]'],rainbow:['무지개','bg-[linear-gradient(90deg,#DBA398,#DFCD93,#A2C5AC,#9FBFD5,#BBA5CF)]']};
  const tone=on=>on?'border-[#1E3A2F] bg-[#E8F1EC] text-[#1E3A2F] font-semibold':'border-[#E7E9E5] bg-white text-[#1A1C1A]';
  // The time zone is only the default for new recurring finance entries.
  const ZONES={'Asia/Seoul':'서울','Asia/Tokyo':'도쿄','Asia/Shanghai':'베이징·상하이','Asia/Hong_Kong':'홍콩','Asia/Taipei':'타이베이','Asia/Manila':'마닐라','Asia/Singapore':'싱가포르','Asia/Ho_Chi_Minh':'호찌민','Asia/Bangkok':'방콕','Asia/Jakarta':'자카르타','Asia/Kolkata':'뉴델리','Asia/Dubai':'두바이','Europe/Istanbul':'이스탄불','Europe/Moscow':'모스크바','Europe/Berlin':'베를린','Europe/Paris':'파리','Europe/London':'런던','America/Sao_Paulo':'상파울루','America/New_York':'뉴욕','America/Toronto':'토론토','America/Chicago':'시카고','America/Denver':'덴버','America/Los_Angeles':'로스앤젤레스','America/Vancouver':'밴쿠버','Pacific/Honolulu':'호놀룰루','Australia/Sydney':'시드니','Pacific/Auckland':'오클랜드'};
  const zoneName=zone=>ZONES[zone]||zone;
  // A zone typed into the old free-text field stays selectable.
  const zoneOptions=current=>[...(ZONES[current]?[]:[current]),...Object.keys(ZONES)].map(zone=>`<option value="${esc(zone)}"${zone===current?' selected':''}>${esc(zoneName(zone))}</option>`).join('');
  // {tiers, owned, tier, cost, avatar(tier)}
  const frames=({tiers,owned,tier,cost,avatar})=>tiers.map(id=>{
    const open=owned.includes(id),on=id===tier;
    return `<button type="button" data-frame-choice="${id}" aria-pressed="${on}"${open?'':' disabled'} class="relative min-w-0 min-h-[44px] rounded-xl px-1 py-3 border flex flex-col items-center justify-start gap-1.5 ${tone(on)} disabled:opacity-60">${open?'':svg('w-3.5 h-3.5 text-[#8E928F] absolute top-2 right-2',LOCK)}${avatar(id)}<span class="text-[13px]${open?'':' text-[#424844]'}">${FRAMES[id]}</span>${open?'':`<span class="text-[11px] text-[#8E928F] leading-tight whitespace-nowrap">누적 ${Number(cost[id]).toLocaleString('ko-KR')}원</span>`}</button>`;
  }).join('');
  // kind: 'frame' (the ring) or 'ornament' (blossoms or crown, which may follow the ring colour)
  const colors=({kind,values,selected,rainbow})=>(kind==='ornament'?`<button type="button" data-ornament-choice="" aria-pressed="${!selected}" class="min-h-[44px] px-3 rounded-xl border text-[13px] ${tone(!selected)}">테두리와 같게</button>`:'')+values.map(id=>{
    const locked=id==='rainbow'&&!rainbow,on=id===selected;
    return `<button type="button" data-${kind==='ornament'?'ornament':'color'}-choice="${id}" aria-pressed="${on}"${locked?' aria-disabled="true"':''} class="min-h-[44px] px-3 rounded-xl border text-[13px] flex items-center gap-2 ${tone(on)}${locked?' opacity-60':''}">${locked?svg('w-3.5 h-3.5 text-[#424844]',LOCK):`<span class="w-4 h-4 rounded-full shrink-0 ${COLORS[id][1]}"></span>`}${COLORS[id][0]}</button>`;
  }).join('');
  // rows: [{code,label}] already earned
  const titles=(rows,selected)=>rows.length?[{code:'',label:'칭호 없음'},...rows].map(row=>`<button type="button" data-title-choice="${row.code}" aria-pressed="${row.code===(selected||'')}" class="min-h-[44px] px-3.5 rounded-xl border text-[13px] ${tone(row.code===(selected||''))}">${esc(row.label)}</button>`).join(''):'<p class="text-[13px] text-[#8E928F] leading-relaxed">아직 받은 칭호가 없어요. 칭호 도감에서 받는 방법을 볼 수 있어요.</p>';
  const bookTabs=(categories,selected)=>[{id:'all',label:'전체'},...categories].map(tab=>`<button type="button" data-title-book-category="${tab.id}" aria-pressed="${tab.id===selected}" class="min-h-[44px] px-4 rounded-xl border text-[13px] font-medium ${tab.id===selected?'border-[#1E3A2F] bg-[#E8F1EC] text-[#1E3A2F]':'border-[#E9E8E5] bg-white text-[#424844]'}">${esc(tab.label)}</button>`).join('');
  // rows: [{label,condition,owned}]; earned ones come first
  const book=rows=>[...rows].sort((a,b)=>Number(b.owned)-Number(a.owned)).map(row=>`<li class="py-3 flex items-center justify-between gap-3"><div class="min-w-0"><p class="text-sm font-medium ${row.owned?'text-[#1A1C1A]':'text-[#8E928F]'}">${esc(row.label)}</p><p class="mt-0.5 text-xs text-[#8E928F]">${esc(row.condition)}</p></div>${row.owned?`<span class="flex items-center gap-1 shrink-0 text-[13px] font-medium text-[#1E3A2F]">${svg('w-4 h-4','<path d="M20 6 9 17l-5-5"/>')}획득</span>`:`<span class="shrink-0 text-[#8E928F]">${svg('w-4 h-4',LOCK)}<span class="sr-only">아직 못 받음</span></span>`}</li>`).join('');
  // rows: null when the list could not be loaded
  const blocked=(rows,avatar)=>rows===null?'<div class="py-4 text-center text-[13px] text-[#8E928F]"><p>차단한 사용자를 불러오지 못했어요.</p><button type="button" data-blocked-retry class="min-h-[44px] px-4 font-medium text-[#1E3A2F]">다시 시도</button></div>':rows.length?`<ul class="list-none m-0 p-0 divide-y divide-[#F0EFEA]">${rows.map(row=>`<li class="py-2.5 flex items-center justify-between gap-3"><div class="flex items-center gap-3 min-w-0">${avatar(row)}<span class="truncate text-sm font-medium text-[#1A1C1A]">${esc(row.display_name||'사용자')}</span></div><button type="button" data-unblock-user="${esc(row.id)}" class="min-h-[44px] px-3 shrink-0 rounded-xl border border-[#E9E8E5] text-[13px] text-[#424844] active:bg-[#F4F3F0]">차단 해제</button></li>`).join('')}</ul>`:'<p class="py-4 text-center text-[13px] text-[#8E928F]">차단한 사용자가 없어요.</p>';
  const message=status=>status==='ready'?'':`<div class="bg-white border border-[#F0EFEA] rounded-2xl py-10 px-4 text-center text-sm text-[#8E928F]"><p>${status==='error'?'설정을 불러오지 못했어요.':'불러오는 중이에요.'}</p>${status==='error'?'<button type="button" data-settings-retry class="mt-1 min-h-[44px] px-4 text-[13px] font-medium text-[#1E3A2F]">다시 시도</button>':''}</div>`;
  // The server turns other characters into "-", so check first and never save an address the user did not type.
  const slugOk=value=>/^[a-z0-9]+(-[a-z0-9]+)*$/.test(value)&&value.length>=3&&value.length<=40;
  global.HaruSettingsUI={zoneName,zoneOptions,frames,colors,titles,bookTabs,book,blocked,message,slugOk};
})(typeof window!=='undefined'?window:globalThis);
