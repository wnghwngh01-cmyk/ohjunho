// 검 강화하기 ("검 강화 (기본)", "(결과 모음)", "(상점)", "(순위와 기록)", "(창 모음)", "(상태 모음)", confirmed 2026-12-29).
// The main view is static in index.html so the picture and its background can animate; lists and sheets are templates here.
// Every rule (odds, prices, rewards, levels) is decided by the server RPCs in js/db.js. This file only shows the result.
(function(global){
  'use strict';
  const Stages=global.HaruForgeStages;
  const $=selector=>document.querySelector(selector),$$=selector=>[...document.querySelectorAll(selector)];
  const esc=value=>String(value??'').replace(/[&<>'"]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
  const count=value=>Math.max(0,Math.round(Number(value)||0)).toLocaleString('ko-KR');
  const money=value=>`${count(value)} P`;
  const svg=(size,body)=>`<svg class="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const reducedMotion=()=>!!global.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // Korean particles follow the last syllable of the sword's name.
  const finalConsonant=word=>{const code=String(word).charCodeAt(String(word).length-1)-0xAC00;return code>=0&&code<11172?code%28:0};
  const withObject=word=>`${word}${finalConsonant(word)?'을':'를'}`;
  const withSubject=word=>`${word}${finalConsonant(word)?'이':'가'}`;
  const withTopic=word=>`${word}${finalConsonant(word)?'은':'는'}`;
  const withTo=word=>{const last=finalConsonant(word);return `${word}${last&&last!==8?'으로':'로'}`};
  const nameOf=level=>Stages.at(level).name;
  const titled=level=>`${Number(level)||0}강 ${nameOf(level)}`;
  const quoted=name=>name?` “${esc(name)}”`:'';

  const ICON={
    flame:'<path d="M12 3c1.5 2.5 4 4.5 4 8a4 4 0 1 1-8 0c0-1.8.8-3.4 2-4.8 0 1.3.7 2.3 1.8 2.8-.3-1.8.2-3.9.2-6z"/>',
    stone:'<rect x="4" y="9" width="16" height="6" rx="2"/><path d="M7 15v2M17 15v2M8 9l2-3h4l2 3"/>',
    shield:'<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/>'
  };
  ICON.shieldCheck=`${ICON.shield}<path d="M9.5 11.5l1.8 1.8 3.2-3.3"/>`;ICON.shieldPlus=`${ICON.shield}<path d="M9 12h6M12 9v6"/>`;
  const SOUND_ON='<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>';
  const SOUND_OFF='<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M22 9l-6 6M16 9l6 6"/>';

  // Prices repeat supabase step34 only to be shown and to grey out what cannot be bought; the server checks them again.
  const SHOP=[
    {key:'stamina_1',icon:'flame',title:'풀무 기운 1개',copy:'하루 5번까지',points:120},
    {key:'whetstone_1',icon:'stone',title:'숫돌 1개',copy:'성공률 +2%',points:100},
    {key:'shield_1',icon:'shield',title:'보호권 1장',copy:'파괴를 한 번 막아요',points:200},
    {key:'shield_5',icon:'shieldCheck',title:'보호권 5장',copy:'낱개보다 100 P 싸요',points:900},
    {key:'shield_10',icon:'shieldPlus',title:'보호권 10장',copy:'낱개보다 300 P 싸요',points:1700},
    {key:'sword_10',level:10,points:300},{key:'sword_15',level:15,points:1000},{key:'sword_20',level:20,points:3000},
    {key:'shard_stamina',icon:'flame',title:'풀무 기운 1개',shards:5},
    {key:'shard_whetstone',icon:'stone',title:'숫돌 1개',shards:10},
    {key:'shard_shield',icon:'shield',title:'보호권 1장',shards:25}
  ];
  const GUIDE=[
    ['버리지 못한 고철검','두드리면 전혀 다른 무기로 자라요. 30강까지 가면 무엇이 기다릴까요?'],
    ['가운데에서 멈추면 더 잘 돼요','풀무질을 완벽하게 멈추면 성공률이 2% 올라요. 귀찮으면 건너뛰어도 돼요.'],
    ['실패해도 단계는 안 내려가요','대신 3강부터는 검이 부서질 수 있어요. 보호권을 켜면 한 번 막아 주고, 결과와 상관없이 1장을 써요.'],
    ['팔거나, 기록으로 남기거나','검을 팔면 포인트를 받고, 명예의 전당에 올리면 영원히 남아요.']
  ];
  const OUTCOME={success:['성공','text-[#1E3A2F]'],stay:['유지','text-[#424844]'],protected_destroy:['막음','text-[#7A5F22]'],destroy:['파괴','text-[#B45650]'],downgrade:['하락','text-[#424844]']};
  const TONE={success:'bg-[#E8F1EC] text-[#1E3A2F]',stay:'bg-[#F4F3F0] text-[#424844]',protected_destroy:'bg-[#FBF6E9] text-[#7A5F22]'};

  let host={},state=null,owner='',view='',sheet='',mainScroll=0,busy=false,skipBellows=false,guideIndex=0,initialized=false,audioContext=null,refreshedAt=0;
  let notice=null; // {tone,text} under a sword, or {empty:text} on an empty anvil. Never survives leaving the page.
  const equipped={shield:false,whetstone:false};

  const hasSword=()=>state?.sword?.has_sword!==false;
  const level=()=>Number(state?.sword?.sword_level)||0;
  const toast=message=>host.toast?.(message);
  const failed=(error,fallback)=>toast(error?.message||fallback);

  function bellowsGrade(needle,gauge){const center=(Number(needle.left)+Number(needle.right))/2,ratio=(center-Number(gauge.left))/Math.max(1,Number(gauge.width));return ratio>=.44&&ratio<=.56?'perfect':ratio>=.28&&ratio<=.72?'good':'normal'}
  // The same limits as attempt_forge: a bonus never eats into the destroy odds.
  function shownRates(rates,whetstone){const bonus=whetstone?2:0,destroy=Number(rates?.destroy)||0,round=value=>Number(value.toFixed(2));return{success:round(Math.min(100-destroy,(Number(rates?.success)||0)+bonus)),stay:round(Math.max(0,(Number(rates?.stay)||0)-bonus)),destroy}}
  function clock(seconds){return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`}
  function when(value,now=new Date()){const date=new Date(value);if(!value||Number.isNaN(date.getTime()))return'';return date.toDateString()===now.toDateString()?new Intl.DateTimeFormat('ko-KR',{hour:'numeric',minute:'2-digit'}).format(date):`${date.getFullYear()===now.getFullYear()?'':`${date.getFullYear()}년 `}${date.getMonth()+1}월 ${date.getDate()}일`}
  const koreanDate=(now=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(now);

  function picture(lv,extra='',alt=''){return `<img src="${Stages.image(lv)}" alt="${esc(alt)}" width="512" height="512" decoding="async" class="w-full h-full object-contain ${extra}">`}
  function tile(lv,size){return `<span class="forge-tile block ${size} shrink-0 rounded-xl overflow-hidden" data-forge-chapter="${Stages.at(lv).chapter}">${picture(lv)}</span>`}
  function avatar(row){const Frame=global.HaruAvatarFrame,tier=Frame?.safeTier?.(row.avatar_frame_tier)||'none',color=Frame?.safeColor?.(row.avatar_frame_color,tier)||'sage',crown=Frame?.safeCrownColor?.(row.avatar_crown_color)||'',url=row.avatar_path?global.LabStorage?.publicUrl?.(row.avatar_path):'';return `<div class="avatar shrink-0" data-frame-tier="${tier}" data-frame-color="${color}" data-frame-crown-color="${crown}"><span class="avatar-face"><span class="avatar-letter">${esc(String(row.display_name||'하').slice(0,1))}</span>${url?`<img class="avatar-photo" src="${esc(url)}" alt="">`:''}</span>${Frame?.art?.(tier)||''}</div>`}

  // ---- Lists ----
  const CARD='bg-white border border-[#F0EFEA] rounded-2xl overflow-hidden divide-y divide-[#F0EFEA]';
  const OUTLINE='border border-[#E9E8E5] text-[13px] text-[#1A1C1A] min-h-[44px] px-3.5 rounded-xl whitespace-nowrap shrink-0 hover:bg-[#F4F3F0] disabled:opacity-40 disabled:cursor-default';
  const emptyCard=text=>`<div class="bg-white border border-[#F0EFEA] rounded-2xl py-10 px-4 text-center text-sm text-[#8E928F]">${text}</div>`;
  const heading=(title,copy='')=>`<div><h2 class="text-[18px] font-bold text-[#1A1C1A]">${title}</h2>${copy?`<p class="text-[13px] text-[#8E928F] mt-0.5">${copy}</p>`:''}</div>`;

  function ranking(rows=[]){return heading('명예의 전당','각자 올린 최고의 검 20자루예요.')+(rows.length?`<div class="${CARD}">${rows.map(row=>`<div class="min-h-[72px] px-4 py-2 flex items-center gap-3"><span class="text-[16px] font-bold w-6 text-center shrink-0 ${Number(row.rank)===1?'text-[#8A6A2F]':'text-[#1A1C1A]'}">${Number(row.rank)}</span>${avatar(row)}<div class="flex-1 min-w-0"><p class="text-[14px] font-bold text-[#1A1C1A] truncate">${esc(row.display_name||'이름 없음')}</p><p class="text-[12px] text-[#8E928F] mt-0.5 [overflow-wrap:anywhere]">${esc(titled(row.sword_level))}${quoted(row.custom_name)}</p></div>${tile(row.sword_level,'w-14 h-14')}</div>`).join('')}</div>`:emptyCard('아직 올라온 검이 없어요.'))}
  function graveyard(rows=[],me=''){return heading('명검의 묘지','20강부터 부서진 검이 여기 잠들어요.')+(rows.length?`<div class="${CARD}">${rows.map(row=>`<div class="min-h-[64px] px-4 py-2.5 flex items-center justify-between gap-3"><div class="min-w-0"><p class="text-[14px] font-bold text-[#1A1C1A] [overflow-wrap:anywhere]">${esc(titled(row.sword_level))}${quoted(row.custom_name)}</p><p class="text-[12px] text-[#8E928F] mt-0.5">${esc(row.author_name)}, ${count(row.hammer_count)}번 강화</p></div>${row.user_id!==me?'':row.publication_id?'<span class="text-[13px] text-[#8E928F] shrink-0">부고를 알렸어요</span>':`<button type="button" data-forge-obituary="${Number(row.id)}" class="${OUTLINE} font-medium">부고 알리기</button>`}</div>`).join('')}</div>`:emptyCard('아직 잠든 검이 없어요.'))}
  function records(rows=[],now=new Date()){return heading('내 강화 기록','최근 20번이에요.')+(rows.length?`<div class="${CARD}">${rows.slice(0,20).map(row=>{const [label,color]=OUTCOME[row.outcome]||OUTCOME.stay,moved=['success','downgrade'].includes(row.outcome);return `<div class="px-4 py-3.5 flex items-center justify-between gap-3"><div class="min-w-0"><p class="text-[13px] leading-snug"><span class="font-bold ${color}">${label}</span><span class="font-medium text-[#1A1C1A] ml-1.5">${Number(row.level_before)}강${moved?` → ${Number(row.level_after)}강`:''}</span></p><p class="text-[12px] text-[#8E928F] mt-0.5">성공 ${Number(row.success_rate)}%, 유지 ${Number(row.stay_rate)}%, 파괴 ${Number(row.destroy_rate)}%</p></div><time class="text-[12px] text-[#8E928F] shrink-0 whitespace-nowrap">${esc(when(row.created_at,now))}</time></div>`}).join('')}</div>`:emptyCard('아직 강화한 기록이 없어요.'))}
  function stats(data={}){
    const box=(label,value)=>`<div class="bg-white border border-[#F0EFEA] rounded-2xl p-4"><p class="text-[12px] text-[#8E928F]">${label}</p><p class="text-[18px] font-bold text-[#1A1C1A] mt-1 tabular-nums">${value}</p></div>`;
    const top=Object.entries(data?.stage_attempts||{}).sort((a,b)=>Number(b[1])-Number(a[1])).slice(0,5),max=Math.max(1,...top.map(row=>Number(row[1])));
    return heading('전체 통계')+`<div class="grid grid-cols-2 gap-3">${box('전체 강화',`${count(data?.total_enhances)}번`)}${box('부서진 검',`${count(data?.total_destructions)}자루`)}${box('가장 높은 단계',`${Number(data?.highest_level)||0}강`)}${box(nameOf(30),`${count(data?.mythic_created_count)}자루`)}</div>`
      +(top.length?`<div class="bg-white border border-[#F0EFEA] rounded-2xl p-4"><h3 class="text-[14px] font-bold text-[#1A1C1A] mb-3">많이 도전한 단계</h3><div class="space-y-3">${top.map(([lv,n])=>`<div class="flex items-center gap-3"><span class="text-[13px] font-medium text-[#1A1C1A] w-9 shrink-0">${Number(lv)}강</span><span class="block flex-1 bg-[#F4F3F0] h-2.5 rounded-full overflow-hidden"><span class="block bg-[#1E3A2F] h-full rounded-full" data-forge-bar="${Math.round(Number(n)/max*100)}"></span></span><span class="text-[13px] text-[#424844] tabular-nums w-16 text-right shrink-0">${count(n)}번</span></div>`).join('')}</div></div>`:'');
  }
  // Why an item cannot be bought now. An empty reason with blocked=true means "not enough" and only greys the price.
  function shopLock(item,sword,today=koreanDate()){
    if(/stamina/.test(item.key)&&Number(sword.stamina)>=5)return{blocked:true,reason:'풀무가 가득 찼어요'};
    if(item.key==='stamina_1'&&sword.stamina_buys_date===today&&Number(sword.stamina_buys_count)>=5)return{blocked:true,reason:'오늘은 5번 다 샀어요'};
    if(item.level&&sword.has_sword!==false&&Number(sword.sword_level)>=item.level)return{blocked:true,reason:'지금 검보다 높지 않아요'};
    return{blocked:item.shards?Number(sword.shards||0)<item.shards:Number(sword.points||0)<item.points,reason:''};
  }
  const price=item=>item.shards?`파편 ${item.shards}개`:money(item.points);
  function shop(sword={}){
    const row=item=>{const lock=shopLock(item,sword),title=item.level?titled(item.level):item.title,copy=lock.reason||item.copy||'';return `<div class="min-h-[64px] px-4 py-2 flex items-center justify-between gap-3"><div class="flex items-center gap-3 min-w-0">${item.level?tile(item.level,'w-14 h-14'):`<span class="w-10 h-10 rounded-xl bg-[#F4F3F0] flex items-center justify-center shrink-0 text-[#424844]">${svg('w-5 h-5',ICON[item.icon])}</span>`}<div class="min-w-0"><p class="text-[14px] font-bold text-[#1A1C1A]">${esc(title)}</p>${copy?`<p class="text-[12px] text-[#8E928F]">${esc(copy)}</p>`:''}</div></div><button type="button" data-forge-buy="${item.key}" aria-label="${esc(title)}, ${price(item)}" ${lock.blocked?'disabled':''} class="${OUTLINE} font-bold">${price(item)}</button></div>`};
    const group=(title,items,note='')=>`<section class="space-y-1.5"><h3 class="text-[12px] font-bold text-[#8E928F] pl-1">${title}</h3><div class="${CARD}">${items.map(row).join('')}</div>${note?`<p class="text-[12px] text-[#8E928F] pl-1">${note}</p>`:''}</section>`;
    return `<div class="min-h-[36px] px-1 flex items-center justify-between gap-3"><h2 class="text-[18px] font-bold text-[#1A1C1A]">상점</h2><div class="flex items-center gap-3 whitespace-nowrap"><span class="text-[14px] font-bold text-[#1A1C1A]">${money(sword.points)}</span><span class="text-[14px] text-[#424844]">파편 ${count(sword.shards)}개</span></div></div>`
      +group('포인트로 사기',SHOP.filter(item=>item.points&&!item.level))+group('완성된 검 사기',SHOP.filter(item=>item.level),sword.has_sword===false?'':'지금 검은 사라져요.')+group('파편으로 바꾸기',SHOP.filter(item=>item.shards));
  }
  const VIEWS={ranking:()=>ranking(state.leaderboard),shop:()=>shop(state.sword),graveyard:()=>graveyard(state.graveyard,owner),records:()=>records(state.history),stats:()=>stats(state.stats)};

  // ---- Sheets ----
  const FILLED='h-12 px-5 rounded-xl bg-[#1E3A2F] text-white text-[14px] font-medium whitespace-nowrap disabled:opacity-50',PLAIN='h-12 px-4 rounded-xl text-[14px] font-medium text-[#424844]';
  const sheetTitle=text=>`<h2 id="forgeSheetTitle" class="text-[18px] leading-[26px] font-semibold text-[#1A1C1A]">${text}</h2>`;
  const sheetCopy=text=>`<p class="text-[15px] leading-6 text-[#424844]">${text}</p>`;
  const sheetActions=(label,attribute)=>`<div class="flex justify-end items-center gap-2 pt-2"><button type="button" data-forge-close class="${PLAIN}">취소</button><button type="submit" ${attribute} class="${FILLED}">${label}</button></div>`;
  const SHEETS={
    bellows:()=>`${sheetTitle('가운데에서 멈추세요')}<div class="space-y-2.5"><div data-forge-gauge class="relative w-full h-10 rounded-full bg-[#F4F3F0] overflow-hidden"><span class="absolute inset-y-0 left-[28%] w-[44%] bg-[#D9E6DE]"></span><span class="absolute inset-y-0 left-[44%] w-[12%] bg-[#1E3A2F]"></span><span data-forge-needle class="forge-needle absolute inset-y-0 left-0 w-1 bg-[#B45650]"></span></div><div class="flex items-center justify-center gap-4 text-[12px] font-medium text-[#424844]"><span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-[#1E3A2F]"></span>완벽 +2%</span><span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-[#D9E6DE]"></span>좋음 +1%</span><span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-[#F4F3F0] border border-[#E9E8E5]"></span>보통 +0%</span></div></div><div class="space-y-2 pt-1"><button type="submit" data-forge-stop class="w-full h-14 rounded-xl bg-[#1E3A2F] text-white text-[16px] font-bold">멈추기</button><button type="button" data-forge-close class="w-full h-12 text-[14px] font-medium text-[#424844]">취소</button></div>`,
    sell:()=>`<div class="space-y-2">${sheetTitle(`${esc(withObject(nameOf(level())))} 팔까요?`)}${sheetCopy(`${money(state.sword.appraisal)}를 받고 모루가 비어요. 새 검은 풀무 1개로 꺼낼 수 있어요.`)}</div>${sheetActions(`${money(state.sword.appraisal)}에 팔기`,'data-forge-confirm')}`,
    hall:()=>{
      // The hall keeps only each person's best sword, so a lower one would vanish without a trace.
      const mine=(state.leaderboard||[]).find(row=>row.user_id===owner),lower=mine&&Number(mine.appraisal)>=Number(state.sword.appraisal);
      return `<div class="space-y-2">${sheetTitle('명예의 전당에 올릴까요?')}${sheetCopy(lower?`전에 올린 ${esc(titled(mine.sword_level))}보다 높지 않아서 순위에는 남지 않고, 지금 검만 사라져요.`:'검은 영원히 기록되고 모루가 비어요. 포인트는 받지 않아요.')}</div><div class="space-y-1.5"><label for="forgeHallName" class="block text-[12px] font-medium text-[#424844]">검의 별명</label><input id="forgeHallName" type="text" maxlength="12" autocomplete="off" enterkeyhint="done" placeholder="12자까지" value="${esc(state.sword.custom_name||'')}" class="w-full h-12 px-4 bg-[#FAF9F6] border border-[#E9E8E5] rounded-xl text-[15px] text-[#1A1C1A] placeholder-[#8E928F] focus:outline-none focus:border-[#1E3A2F]"><p id="forgeHallError" role="alert" class="hidden text-[12px] text-[#B45650]">별명을 적어 주세요.</p></div>${sheetActions('올리기','data-forge-confirm')}`;
    },
    buy:item=>`${sheetTitle(`${esc(withTo(titled(item.level)))} 바꿀까요?`)}<div class="flex items-center gap-4">${tile(item.level,'w-[72px] h-[72px]')}${sheetCopy(`${money(item.points)}를 쓰고, ${hasSword()?`지금 검 ${esc(withTopic(nameOf(level())))} 사라져요.`:'빈 모루에 바로 올려요.'}`)}</div>${sheetActions(`${money(item.points)}로 바꾸기`,'data-forge-confirm')}`,
    share:()=>`<div class="space-y-2">${sheetTitle('광장에 자랑할까요?')}${sheetCopy(`내 이름과 ${esc(withSubject(titled(level())))} 모두에게 보여요.${host.publicProfile?.()?'':' 공개 프로필도 함께 켜져요.'}`)}</div>${sheetActions('자랑하기','data-forge-confirm')}`,
    obituary:grave=>`<div class="space-y-2">${sheetTitle('광장에 부고를 알릴까요?')}${sheetCopy(`내 이름과 ${esc(withSubject(titled(grave.sword_level)))} 모두에게 보여요.${host.publicProfile?.()?'':' 공개 프로필도 함께 켜져요.'}`)}</div>${sheetActions('알리기','data-forge-confirm')}`,
    guide:()=>{const [title,copy]=GUIDE[guideIndex],last=guideIndex===GUIDE.length-1,gift=!state.sword.tutorial_completed_at;return `<div class="space-y-2"><p class="text-right text-[12px] font-medium text-[#8E928F]">${guideIndex+1} / ${GUIDE.length}</p>${sheetTitle(title)}<div class="min-h-[72px]">${sheetCopy(copy+(last&&gift?' 시작 선물로 100 P와 보호권 1장을 드려요.':''))}</div></div><div class="flex items-center justify-center gap-2" aria-hidden="true">${GUIDE.map((_,index)=>`<span class="w-2 h-2 rounded-full ${index===guideIndex?'bg-[#1E3A2F]':'bg-[#E9E8E5]'}"></span>`).join('')}</div><button type="submit" data-forge-next class="w-full h-12 rounded-xl bg-[#1E3A2F] text-white text-[14px] font-medium disabled:opacity-50">${!last?'다음':gift?'선물 받고 시작하기':'닫기'}</button>`}
  };
  let sheetItem=null;
  function drawSheet(){$('#forgeSheetForm').innerHTML=SHEETS[sheet](sheetItem)}
  function openSheet(name,item=null){sheet=name;sheetItem=item;drawSheet();host.openModal('forgeSheet');($('#forgeSheet [data-forge-stop]')||$('#forgeSheetForm')).focus({preventScroll:true})}
  // Closing goes through the history, which is asynchronous: a second tap must not go back once more and leave the page.
  function closeSheet(){if(!sheet)return;sheet='';host.closeModal('forgeSheet')}

  // ---- Square cards ----
  function publicationCard(publication){
    const meta=publication?.meta||{},lv=Math.max(0,Math.min(30,Number(meta.sword_level)||0)),obituary=['destroy','obituary'].includes(meta.forge_event),name=esc(nameOf(lv)),custom=meta.custom_name?`“${esc(meta.custom_name)}”`:'';
    const art=`<div class="forge-certificate-sword forge-tile" data-forge-chapter="${Stages.at(lv).chapter}"><img src="${Stages.image(lv)}" alt="${esc(Stages.at(lv).alt)}" width="512" height="512" loading="lazy" decoding="async"></div>`,facts=(first,second)=>`<dl><div><dt>${first}</dt><dd>${money(meta.appraisal)}</dd></div><div><dt>${second}</dt><dd>${count(meta.hammer_count)}회</dd></div></dl>`;
    if(obituary)return `<section class="forge-certificate obituary"><div class="forge-flower">🌼</div><small>하루 대장간 · 명검 부고장</small><h3>故 +${lv}강 명검 영면하다</h3>${art}<strong>${custom||name}</strong><p>${custom?`${name}<br>`:''}${esc(publication.body||'수많은 불꽃 속에서 잠들다.')}</p>${facts('생전 감정가','누적 강화')}<i class="forge-petals" aria-hidden="true">✿　✿　✿</i></section>`;
    return `<section class="forge-certificate showcase"><small>HARU MASTERWORK CERTIFICATE</small><h3>명검 감정서</h3>${art}<strong>+${lv}강 ${custom||name}</strong>${custom?`<p>${name}</p>`:''}${facts('감정가','누적 강화')}</section>`;
  }

  // ---- Sound ----
  function primeAudio(){try{audioContext=audioContext||new(global.AudioContext||global.webkitAudioContext)();audioContext.resume?.()}catch{}}
  function sound(kind){if(!state?.sword?.sound_enabled)return;try{primeAudio();const now=audioContext.currentTime,master=audioContext.createGain();master.gain.setValueAtTime(.1,now);master.gain.exponentialRampToValueAtTime(.0001,now+.55);master.connect(audioContext.destination);const notes=kind==='success'?[440,660,880]:kind==='destroy'?[170,105,62]:kind==='protected_destroy'?[520,340]:[210,165];notes.forEach((frequency,index)=>{const oscillator=audioContext.createOscillator();oscillator.type=kind==='success'?'sine':'triangle';oscillator.frequency.value=frequency;oscillator.connect(master);oscillator.start(now+index*.07);oscillator.stop(now+index*.07+.2)})}catch{}}
  function vibrate(kind){try{navigator.vibrate?.(kind==='destroy'?[80,45,150,45,180]:kind==='protected_destroy'?[45,30,45]:kind==='success'?[30,20,70]:[55])}catch{}}

  // ---- Main view ----
  const show=(selector,on)=>$(selector).classList.toggle('hidden',!on);
  const text=(selector,value)=>{const node=$(selector);if(node.textContent!==value)node.textContent=value};
  function secondsLeft(){return Math.max(0,Math.ceil((new Date(state.sword.stamina_next_at).getTime()-Date.now())/1000))}
  function renderStamina(){
    if(!state?.sword)return;const stamina=Number(state.sword.stamina)||0,left=stamina>=5?0:secondsLeft();
    text('#forgeStaminaCount',`풀무 ${stamina}/5`);text('#forgeStaminaCopy',stamina>=5?'가득 찼어요':`${clock(left)} 뒤 1개`);
    if(!hasSword()&&stamina<1&&!busy)text('#forgeEnhance',`${clock(left)} 뒤에 꺼낼 수 있어요`);
  }
  // The server fills the stamina when it is asked, so ask once the countdown ends (at most every 15 seconds).
  function tick(){if(!state?.sword||document.hidden||!$('#page-forge')?.classList.contains('active'))return;renderStamina();if(!busy&&!sheet&&Number(state.sword.stamina)<5&&secondsLeft()===0&&Date.now()-refreshedAt>15000)void refresh()}
  const OPTION='h-[52px] rounded-xl px-3 flex items-center justify-between text-left disabled:opacity-50 disabled:cursor-default ';
  function renderOption(name,selector,amount,unit){
    const button=$(selector),on=equipped[name]&&amount>0;equipped[name]=on;button.disabled=busy||amount<1;button.setAttribute('aria-pressed',String(on));
    button.className=OPTION+(on?'bg-[#E8F1EC] border-[1.5px] border-[#1E3A2F]':'bg-white border border-[#E9E8E5]');
    button.innerHTML=`<span class="flex flex-col leading-tight"><span class="text-[14px] ${on?'font-semibold text-[#1E3A2F]':'font-medium text-[#1A1C1A]'}">${name==='shield'?'보호권':'숫돌 +2%'}</span><span class="text-[12px] ${on?'text-[#1E3A2F]':'text-[#8E928F]'}">${count(amount)}${unit}</span></span>${on?svg('w-5 h-5 text-[#1E3A2F] shrink-0','<polyline points="20 6 9 17 4 12"/>'):''}`;
  }
  function renderButton(){
    const button=$('#forgeEnhance'),sword=hasSword(),done=sword&&level()>=30,out=!sword&&Number(state.sword.stamina)<1,off=busy||done||out;
    button.disabled=off;button.className=`w-full h-[56px] rounded-xl text-base font-bold ${done||(out&&!busy)?'bg-[#F4F3F0] text-[#8E928F]':'bg-[#1E3A2F] text-white disabled:opacity-50'}`;
    button.textContent=busy?(sword?'두드리는 중…':'꺼내는 중…'):done?'마지막 단계예요':sword?'강화하기':'새 고철검 꺼내기';
    show('#forgeEnhanceNote',!sword&&!out);
  }
  function renderRow(selector,label,side,disabled){const row=$(selector);row.disabled=disabled;row.querySelector('[data-label]').textContent=label;row.querySelector('[data-side]').textContent=side;row.querySelector('[data-arrow]').classList.toggle('hidden',disabled)}
  function render(){
    if(!state?.sword)return;
    show('#forgeStatus',false);show('#forgeMain',!view);show('#forgeSub',!!view);
    if(view){$('#forgeSub').innerHTML=VIEWS[view]();$$('#forgeSub [data-forge-bar]').forEach(bar=>{bar.style.width=`${bar.dataset.forgeBar}%`});return}
    const s=state.sword,sword=hasSword(),lv=level(),stage=Stages.at(lv),box=$('#forgeStage'),image=$('#forgeSwordImage');
    text('#forgePoints',money(s.points));
    const soundButton=$('#forgeSoundToggle');soundButton.innerHTML=svg('w-5 h-5',s.sound_enabled?SOUND_ON:SOUND_OFF);soundButton.setAttribute('aria-pressed',String(!!s.sound_enabled));
    // An empty anvil keeps the first chapter's dark drawer colour.
    box.dataset.forgeChapter=sword?stage.chapter:1;box.style.setProperty('--forge-glow-opacity',String(sword?stage.glow:0));
    show('#forgeSwordImage',sword);show('#forgeEmptyIcon',!sword);show('#forgeProgress',sword);
    if(sword){const src=Stages.image(lv);if(image.getAttribute('src')!==src)image.src=src;image.alt=stage.alt}
    text('#forgeLevel',sword?`${lv}강`:'');text('#forgeChapter',sword?Stages.chapterName(lv):'');$('#forgeProgressBar').style.width=`${lv/30*100}%`;
    const out=!sword&&Number(s.stamina)<1;
    text('#forgeSwordName',sword?stage.name:'모루가 비었어요');text('#forgeNickname',sword&&s.custom_name?`“${s.custom_name}”`:'');show('#forgeNickname',!!(sword&&s.custom_name));
    text('#forgeSwordCopy',sword?stage.copy:[notice?.empty,out?'풀무가 모이면 새 검을 꺼낼 수 있어요.':''].filter(Boolean).join(' ')||'새 검을 꺼내면 다시 시작할 수 있어요.');
    const back=sword&&stage.callback!=null;show('#forgeCallback',back);if(back)$('#forgeCallback').innerHTML=`${tile(stage.callback,'w-12 h-12')}<span class="text-[13px] font-medium text-[#424844]">${esc(stage.callbackCopy)}</span>`;
    const line=$('#forgeResultMessage'),said=sword&&notice?.text;line.classList.toggle('hidden',!said);line.className=`${said?'':'hidden '}mt-3 min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-center text-center text-[14px] font-bold ${TONE[notice?.tone]||TONE.stay}`;text('#forgeResultMessage',said||'');
    const playing=sword&&lv<30;show('#forgeRates',playing);show('#forgeOptions',playing);show('#forgeSkipRow',playing);
    if(playing){renderOption('shield','#forgeUseShield',Number(s.shields)||0,'장');renderOption('whetstone','#forgeUseWhetstone',Number(s.whetstones)||0,'개');const rates=shownRates(state.rates,equipped.whetstone);text('#forgeSuccessRate',`${rates.success}%`);text('#forgeStayRate',`${rates.stay}%`);text('#forgeDestroyRate',`${rates.destroy}%`)}
    $('#forgeSkipBellows').setAttribute('aria-checked',String(skipBellows));
    renderRow('#forgeDailySupply',s.daily_supply_claimed?'오늘의 보급':'오늘의 보급 받기',s.daily_supply_claimed?'내일 또 받아요':'보호권 1장, 50 P',busy||!!s.daily_supply_claimed);
    const locked=!sword||lv<1,why=!sword?'검이 없어요':'1강부터';
    renderRow('#forgeSell','검 팔기',locked?why:money(s.appraisal),busy||locked);renderRow('#forgeHallOpen','명예의 전당에 올리기',locked?why:'',busy||locked);renderRow('#forgeShowcase','광장에 자랑하기',locked?why:'',busy||locked);
    renderButton();renderStamina();
    // The next picture (and the old one it calls back) is ready before the next success.
    if(sword&&lv<30){const next=Stages.at(lv+1);[lv+1,next.callback].forEach(n=>{if(n!=null)new Image().src=Stages.image(n)})}
  }
  const replay=(node,name)=>{node.classList.remove(name);void node.offsetWidth;node.classList.add(name)};
  // Success: old picture stays until the new one is decoded, so nothing flashes empty on a slow connection.
  async function ready(lv){const image=new Image();image.src=Stages.image(lv);await Promise.race([image.decode?.().catch(()=>{}),wait(1500)])}
  async function finish(next,before){
    const result=next.result,kind=result.outcome,box=$('#forgeStage'),image=$('#forgeSwordImage');
    if(kind==='success')await ready(result.level_after);
    sound(kind);vibrate(kind);
    if(kind==='destroy'&&!reducedMotion()&&!view){image.classList.add('is-breaking');await wait(450)}
    state=next;
    notice=kind==='success'?{tone:kind,text:`강화 성공! ${result.level_after}강이 됐어요.`}:kind==='protected_destroy'?{tone:kind,text:'보호권이 깨지면서 검을 지켰어요.'}:kind==='destroy'?{empty:`${withSubject(nameOf(before))} 부서졌어요. 위로금 ${money(result.points_gained)}와 파편 ${count(result.shards_gained)}개를 받았어요.`}:{tone:'stay',text:`${result.level_after}강 그대로예요. 다시 두드려 볼까요?`};
    busy=false;
    if(kind==='success'){box.classList.add('is-live');render();replay(image,'is-born');if(Stages.at(result.level_after).ring)replay($('#forgeRing'),'is-spreading');setTimeout(()=>box.classList.remove('is-live'),600)}else render();
    image.classList.remove('is-breaking');
  }
  async function enhance(grade='normal'){
    if(busy)return;busy=true;const before=level();render();
    try{const next=await global.LabDB.attemptForge({useWhetstone:equipped.whetstone,useShield:equipped.shield,bellowsGrade:grade});equipped.shield=false;equipped.whetstone=false;await finish(next,before)}
    // The answer may have been lost after the server decided, so read the real level again.
    catch(error){busy=false;notice=null;failed(error,'강화하지 못했어요.');await refresh();render()}
  }
  // One server action: returns true when it worked.
  async function act(run,fallback){if(busy)return false;busy=true;render();try{state=await run();busy=false;render();return true}catch(error){busy=false;render();failed(error,fallback);return false}}
  async function refresh(){refreshedAt=Date.now();try{const next=await global.LabDB.getForgeState();if(busy)return;state=next;render()}catch{}}
  function press(){
    if(busy||!state)return;
    if(!hasSword()){void act(()=>global.LabDB.drawForgeSword(),'새 검을 꺼내지 못했어요.').then(ok=>{if(ok){notice=null;render()}});return}
    if(level()>=30)return;primeAudio();
    if(skipBellows)void enhance('normal');else openSheet('bellows');
  }
  async function confirmSheet(button){
    const kind=sheet,item=sheetItem;if(!kind)return;
    if(kind==='bellows'){const grade=bellowsGrade($('[data-forge-needle]').getBoundingClientRect(),$('[data-forge-gauge]').getBoundingClientRect());closeSheet();void enhance(grade);return}
    if(kind==='guide'){
      if(guideIndex<GUIDE.length-1){guideIndex++;drawSheet();return}
      if(state.sword.tutorial_completed_at){closeSheet();return}
      button.disabled=true;if(await act(()=>global.LabDB.claimForgeTutorial(),'선물을 받지 못했어요.')){closeSheet();toast('100 P와 보호권 1장을 받았어요.')}else button.disabled=false;return;
    }
    const before=level(),earned=state.sword.appraisal;let nickname='';
    if(kind==='hall'){nickname=$('#forgeHallName').value.trim();show('#forgeHallError',!nickname);if(!nickname){$('#forgeHallName').focus();return}}
    button.disabled=true;
    const done=await({
      sell:()=>act(()=>global.LabDB.sellForgeSword(),'검을 팔지 못했어요.'),
      hall:()=>act(()=>global.LabDB.registerForgeHall(nickname),'명예의 전당에 올리지 못했어요.'),
      buy:()=>act(()=>global.LabDB.buyForgeItem(item.key),'검을 바꾸지 못했어요.'),
      share:()=>act(async()=>{await global.LabDB.publishForgeShowcase();return state},'광장에 자랑하지 못했어요.'),
      obituary:()=>act(async()=>{await global.LabDB.publishForgeObituary(item.id);item.publication_id='shared';return state},'부고를 알리지 못했어요.')
    })[kind]();
    if(!done){button.disabled=false;return}
    if(kind==='buy'){notice=null;equipped.shield=equipped.whetstone=false;
      // Close the sheet and the shop together so the new sword is on screen.
      if(view&&history.state?.haruOverlay==='forgeSheet')history.go(-2);else closeSheet();toast(`${withTo(titled(item.level))} 바꿨어요.`);return}
    closeSheet();
    if(kind==='sell')notice={empty:`${withObject(nameOf(before))} 팔고 ${money(state.transaction?.points??earned)}를 받았어요.`};
    if(kind==='hall')notice={empty:state.transaction?.best_updated===false?`${withSubject(nameOf(before))} 모루를 떠났어요. 전에 올린 더 높은 검이 순위에 남아 있어요.`:`${withObject(nameOf(before))} 명예의 전당에 올렸어요.`};
    if(kind==='share'||kind==='obituary'){host.shared?.();toast(kind==='share'?'광장에 자랑했어요.':'광장에 부고를 알렸어요.')}
    render();
  }
  function openView(name){if(!VIEWS[name]||busy)return;mainScroll=global.scrollY;history.pushState({haruPage:'forge',haruForge:name},'',location.href);showView(name)}
  function showView(name){const next=VIEWS[name]?name:'';if(next===view)return;view=next;render();global.scrollTo({top:view?0:mainScroll,behavior:'instant'})}
  function handleClick(event){
    const target=event.target.closest('button');if(!target||target.disabled)return;const data=target.dataset;
    if('forgeClose'in data)return closeSheet();
    if(data.forgeView)return openView(data.forgeView);
    if('forgeReload'in data)return void open(host);
    if(data.forgeBuy){const item=SHOP.find(row=>row.key===data.forgeBuy);if(busy||!item)return;if(item.level)return openSheet('buy',item);void act(()=>global.LabDB.buyForgeItem(item.key),'사지 못했어요.').then(ok=>{if(ok)toast(item.shards?`${withTo(item.title)} 바꿨어요.`:`${withObject(item.title)} 샀어요.`)});return}
    if(data.forgeObituary){const grave=(state.graveyard||[]).find(row=>Number(row.id)===Number(data.forgeObituary));const show=()=>openSheet('obituary',grave);if(grave&&host.ensureTerms(show))show();return}
    switch(target.id){
      case'forgeEnhance':return press();
      case'forgeUseShield':equipped.shield=!equipped.shield;return render();
      case'forgeUseWhetstone':equipped.whetstone=!equipped.whetstone;return render();
      case'forgeSkipBellows':skipBellows=!skipBellows;return render();
      case'forgeDailySupply':return void act(()=>global.LabDB.claimForgeDailySupply(),'보급을 받지 못했어요.').then(ok=>{if(ok)toast('보호권 1장과 50 P를 받았어요.')});
      case'forgeSoundToggle':return void act(()=>global.LabDB.updateForgePreferences(state.sword.custom_name||'',false,!state.sword.sound_enabled),'소리 설정을 바꾸지 못했어요.');
      case'forgeGuideOpen':guideIndex=0;return openSheet('guide');
      case'forgeSell':return openSheet('sell');
      case'forgeHallOpen':return openSheet('hall');
      case'forgeShowcase':if(host.ensureTerms(()=>openSheet('share')))openSheet('share');
    }
  }
  function init(){
    if(initialized)return;initialized=true;
    $('#page-forge').addEventListener('click',handleClick);$('#forgeSheet').addEventListener('click',handleClick);
    $('#forgeSheetForm').addEventListener('submit',event=>{event.preventDefault();const button=$('#forgeSheetForm [type="submit"]');if(button&&!button.disabled)void confirmSheet(button)});
    // Closing by the back button or the dark area also ends the sheet.
    new MutationObserver(()=>{if(!$('#forgeSheet').classList.contains('show')){sheet='';$('#forgeSheetForm').innerHTML=''}}).observe($('#forgeSheet'),{attributes:true,attributeFilter:['class']});
    setInterval(tick,1000);
  }
  function status(body){show('#forgeMain',false);show('#forgeSub',false);show('#forgeStatus',true);$('#forgeStatus').innerHTML=body}
  // Reached by navigation: shows the current sword without any effect.
  async function open(bridge={},wanted=''){
    host=bridge;init();const me=global.LabDB.user()?.id||'';if(me!==owner){owner=me;state=null}
    notice=null;view=VIEWS[wanted]?wanted:'';if(state)render();else status(emptyCard('불러오는 중이에요.'));
    refreshedAt=Date.now();
    try{const next=await global.LabDB.getForgeState();if(busy)return;state=next;render();if(!state.sword.tutorial_completed_at&&!view&&!sheet&&$('#page-forge').classList.contains('active')){guideIndex=0;openSheet('guide')}}
    catch(error){console.error('검 강화 불러오기',error);if(!state)status('<div class="bg-white border border-[#F0EFEA] rounded-2xl p-6 flex flex-col items-center gap-2 text-center"><p class="text-[14px] font-medium text-[#8E928F]">대장간을 불러오지 못했어요.</p><button type="button" data-forge-reload class="min-h-[44px] px-4 text-[13px] font-semibold text-[#1E3A2F]">다시 시도</button></div>');else failed(error,'대장간을 불러오지 못했어요.')}
  }
  global.HaruForgeUI={open,showView,publicationCard,bellowsGrade,shownRates,shopLock,SHOP,GUIDE,ranking,graveyard,records,stats,shop,when,withObject,withSubject,withTo};
})(window);
