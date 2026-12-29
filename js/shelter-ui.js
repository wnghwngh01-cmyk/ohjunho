'use strict';
/* 하루 쉼터: 1 to 25 game, weekly leaderboard, and title metadata.
   Screens follow Stitch "1 to 25 (첫 화면)", "(게임)", "(결과)", "(상태 모음)", confirmed 2026-12-29. */
(function(global){
  // Keep these thresholds aligned with supabase/step27_shelter_weekly_settlement.sql.
  const SCORE_LIMITS=Object.freeze({master:10000,diamond:13000,gold:17000,silver:22000});
  const TITLES=Object.freeze({
    weekly_1st:{label:'번개의 호흡',condition:'주간 정산 1위',tone:'gold'},weekly_2nd:{label:'질주의 달인',condition:'주간 정산 2위',tone:'silver'},weekly_3rd:{label:'찰나의 마스터',condition:'주간 정산 3위',tone:'bronze'},weekly_top10:{label:'쉼터 랭커',condition:'주간 정산 4~10위',tone:'ranker'},
    master:{label:'신의 손가락',condition:'주간 정산 · 10.00초 미만'},diamond:{label:'눈보다 빠른 손',condition:'주간 정산 · 13.00초 미만'},gold:{label:'경쾌한 리듬',condition:'주간 정산 · 17.00초 미만'},silver:{label:'침착한 집중',condition:'주간 정산 · 22.00초 미만'},bronze:{label:'쉼터 탐험가',condition:'주간 정산 · 1회 완주'},regular:{label:'쉼터 단골손님',condition:'주간 정산 · 누적 50회 완주'},
    forge_apprentice:{label:'대장간 막내',condition:'검 +1강 달성',tone:'forge'},forge_bronze:{label:'망치질을 깨우친 자',condition:'검 +10강 달성',tone:'forge-bronze'},forge_silver:{label:'불꽃을 다루는 장인',condition:'검 +15강 달성',tone:'forge-silver'},forge_gold:{label:'황금빛 도검장',condition:'검 +20강 달성',tone:'forge-gold'},forge_diamond:{label:'강철을 찢는 손',condition:'검 +24강 달성',tone:'forge-diamond'},forge_master:{label:'전설을 벼리는 자',condition:'검 +27강 달성',tone:'forge-master'},forge_mythic:{label:'창세의 대장장이',condition:'검 +30강 달성',tone:'forge-mythic'},forge_destroyer:{label:'불굴의 대장장이',condition:'검 파괴 누적 10회',tone:'forge-destroyer'}
  });
  const TITLE_ORDER=['weekly_1st','weekly_2nd','weekly_3rd','weekly_top10','forge_mythic','forge_master','forge_diamond','forge_gold','forge_silver','forge_bronze','forge_apprentice','forge_destroyer','master','diamond','gold','silver','bronze','regular'];
  const $=selector=>document.querySelector(selector),esc=value=>String(value??'').replace(/[&<>'"]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
  // board: last leaderboard answer. mine: my best, rank and week, also known right after a save. pending: a finished run the server has not confirmed yet.
  let initialized=false,profile=null,board=null,mine=null,status='loading',loadSeq=0,pending=null,titlesOpen=false,running=false,expected=1,startAt=0,raf=0,countdownToken=0;

  function safeTitle(value){return value&&TITLES[value]?value:null}
  function titleLabel(value){return TITLES[safeTitle(value)]?.label||''}
  function titleBadge(value){const code=safeTitle(value),meta=TITLES[code];return meta?`<span class="title-badge title-${meta.tone||code}" data-title-code="${code}">${esc(meta.label)}</span>`:''}
  function formatMs(value){if(value===null||value===undefined||!Number.isFinite(Number(value)))return '--.--초';return `${(Number(value)/1000).toFixed(2).padStart(5,'0')}초`}
  function gradeFor(ms){return ms<SCORE_LIMITS.master?'master':ms<SCORE_LIMITS.diamond?'diamond':ms<SCORE_LIMITS.gold?'gold':ms<SCORE_LIMITS.silver?'silver':'bronze'}
  function rankTitleFor(rank){return rank===1?'weekly_1st':rank===2?'weekly_2nd':rank===3?'weekly_3rd':rank>=4&&rank<=10?'weekly_top10':null}
  function shuffle(values,random=Math.random){const result=[...values];for(let index=result.length-1;index>0;index--){const pick=Math.floor(random()*(index+1));[result[index],result[pick]]=[result[pick],result[index]]}return result}
  function avatar(row){const Frame=global.HaruAvatarFrame,Storage=global.LabStorage,tier=Frame.safeTier(row.avatar_frame_tier),color=Frame.safeColor(row.avatar_frame_color,tier),crown=['crown','blossom'].includes(tier)?Frame.safeCrownColor(row.avatar_crown_color):'',path=row.avatar_path?Storage.publicUrl(row.avatar_path):'';return `<div class="avatar shelter-avatar shrink-0" data-frame-tier="${tier}" data-frame-color="${color}" data-frame-crown-color="${crown}"><span class="avatar-face"><span class="avatar-letter">${esc(String(row.display_name||'하').slice(0,1))}</span>${path?`<img class="avatar-photo" src="${esc(path)}" alt="">`:''}</span>${Frame.art(tier)}</div>`}
  const BADGE={gold:'bg-[#FFF5C8] text-[#785915] border-[#D9B24C]',silver:'bg-[#F2F5F6] text-[#4B5963] border-[#AEB6BD]',bronze:'bg-[#FFF0E5] text-[#7C4629] border-[#BD855F]',ranker:'bg-[#F2EDFB] text-[#59447F] border-[#9C8BC0]',plain:'bg-[#EDF4EE] text-[#214838] border-[#C8D6CD]'};
  const CARD='bg-white border border-[#F0EFEA] rounded-2xl',PRIMARY='w-full h-[56px] bg-[#1E3A2F] hover:bg-[#25483B] active:scale-[0.99] transition-transform text-white text-[16px] font-bold rounded-xl disabled:opacity-50',SECOND='w-full h-[48px] bg-white border border-[#E9E8E5] text-[14px] font-bold text-[#1A1C1A] rounded-xl disabled:opacity-50';
  function badge(code,pad='px-2.5'){const meta=TITLES[safeTitle(code)];return meta?`<span class="rounded-full h-6 ${pad} text-[11px] font-bold border inline-flex items-center whitespace-nowrap ${BADGE[meta.tone]||BADGE.plain}">${esc(meta.label)}</span>`:''}
  const limit=code=>`${(SCORE_LIMITS[code]/1000).toFixed(2)}초보다`;
  // The next record title to aim for. SCORE_LIMITS is ordered fastest first.
  function goalFor(best){
    if(best===null||best===undefined)return {text:'한 번 끝까지 하면',code:'bronze'};
    const code=Object.keys(SCORE_LIMITS).reverse().find(key=>best>=SCORE_LIMITS[key]);
    return code?{text:`${limit(code)} 빠르면`,code}:{text:'가장 높은 기록 칭호예요',code:'master'};
  }
  const rankText=m=>`${m.total}명 중 ${m.rank}등`;
  function mineView(m,state){
    const best=m?.best??null,goal=m?goalFor(best):null,line=m?(best===null?'이번 주 기록이 없어요.':rankText(m)):state==='failed'?'기록을 불러오지 못했어요.':'불러오는 중…';
    return `<div class="${CARD} p-5"><p class="text-[13px] text-[#8E928F]">이번 주 최고 기록</p><p class="mt-1 text-[40px] leading-[1.15] font-bold tabular-nums tracking-tight ${best===null?'text-[#8E928F]':'text-[#1E3A2F]'}">${formatMs(best)}</p><p class="mt-1.5 text-[14px] tabular-nums ${best===null?'text-[#8E928F]':'font-bold text-[#1A1C1A]'}">${line}</p>
<div class="mt-4 pt-4 border-t border-[#F0EFEA]">${goal?`<div class="mb-4 flex items-center justify-between gap-2"><span class="text-[13px] text-[#424844] tabular-nums">${goal.text}</span>${badge(goal.code)}</div>`:''}<button type="button" class="${PRIMARY}" data-shelter-action="start">도전하기</button></div></div>`;
  }
  function rankRow(row,me,apart=false){
    const rank=Number(row.rank),codes=[row.expected_rank_title||rankTitleFor(rank),row.expected_grade||gradeFor(Number(row.best_ms))];
    return `<div class="${me?`-mx-2 px-2 rounded-xl bg-[#E8F1EC]${apart?' mt-3':''}`:'border-t border-[#F0EFEA] first:border-t-0'} min-h-[64px] py-2.5 flex items-center gap-2" data-shelter-rank="${rank}"${me?' data-shelter-me':''}><span class="min-w-[24px] text-center ${rank>99?'text-[13px]':'text-[16px]'} font-bold tabular-nums shrink-0 ${rank===1?'text-[#8A6A2F]':'text-[#1A1C1A]'}">${rank}</span>${avatar(row)}<div class="min-w-0 flex-1"><p class="flex items-baseline gap-1.5 text-[14px] font-bold text-[#1A1C1A]"><span class="truncate">${esc(row.display_name||row.lab_name||'사용자')}</span>${me?'<span class="shrink-0 text-[12px] font-medium text-[#424844]">나</span>':''}</p><div class="mt-1 flex flex-wrap items-center gap-1">${codes.map(code=>badge(code,'px-2')).join('')}</div></div><time class="text-[14px] font-bold text-[#1E3A2F] tabular-nums shrink-0">${formatMs(row.best_ms)}</time></div>`;
  }
  function rankingView(data,state,person){
    const rows=Array.isArray(data?.top10)?data.top10:[],note=text=>`<p class="py-8 text-center text-[14px] text-[#8E928F]">${text}</p>`;
    let body;
    if(state==='failed')body=`<div class="py-6 text-center"><p class="text-[14px] text-[#8E928F]">순위를 불러오지 못했어요.</p><button type="button" class="mt-3 min-h-[44px] px-5 rounded-xl bg-[#FAF9F6] border border-[#E7E9E5] text-[13px] font-semibold text-[#1A1C1A]" data-shelter-action="reload">다시 불러오기</button></div>`;
    else if(!data)body=note('순위를 불러오는 중…');
    else if(!rows.length)body=note('이번 주 첫 기록을 남겨 보세요.');
    else{
      body=rows.map(row=>rankRow(row,!!person?.id&&row.user_id===person.id)).join('');
      if(person?.id&&data.my_rank&&data.my_best_ms&&!rows.some(row=>row.user_id===person.id))body+=rankRow({...person,rank:data.my_rank,best_ms:data.my_best_ms},true,true);
      body=`<div class="mt-3">${body}</div>`;
    }
    return `<div class="${CARD} p-5"><h2 class="text-[16px] font-bold text-[#1A1C1A]">이번 주 순위</h2><p class="mt-1 text-[12px] text-[#8E928F]">매주 월요일 밤 12시에 마감하고 칭호를 드려요.</p>${body}</div>`;
  }
  function titlesView(open){
    const rows=[...Object.keys(SCORE_LIMITS).map(code=>[code,`${limit(code)} 빠르게`]),['bronze','한 번 끝까지'],['regular','모두 합쳐 50번 끝까지']];
    return `<div class="${CARD} px-5"><button type="button" class="w-full min-h-[52px] flex items-center justify-between text-[14px] font-bold text-[#1A1C1A]" data-shelter-action="titles" aria-expanded="${open}"><span>기록별 칭호</span><svg class="w-5 h-5 text-[#424844]${open?' rotate-180':''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>${open?`<div class="pb-2">${rows.map(([code,text])=>`<div class="py-2.5 flex items-center justify-between gap-3 border-t border-[#F0EFEA]">${badge(code)}<span class="text-[13px] text-[#424844] tabular-nums text-right">${text}</span></div>`).join('')}</div>`:''}</div>`;
  }
  // What a confirmed run means against my best before it (null when that was not known).
  function outcome(ms,before,saved){
    const best=Number(saved.my_best_ms);
    if(ms>best)return {text:`이번 주 최고 기록은 ${formatMs(best)}예요.`};
    if(!before)return {badge:'이번 주 최고 기록',text:'기록을 저장했어요.'};
    if(before.week!==saved.week_key||before.best===null)return {badge:'이번 주 첫 기록',text:'좋은 출발이에요.'};
    if(ms===before.best)return {text:'이번 주 최고 기록과 같아요.'};
    const gain=before.best-ms;return {badge:'이번 주 최고 기록',text:gain<10?'조금 더 빨라졌어요.':`${(gain/1000).toFixed(2)}초 빨라졌어요.`};
  }
  function resultView(kind,ms,info={}){
    const time=`<p class="text-[48px] leading-tight font-bold text-[#1E3A2F] tabular-nums">${formatMs(ms)}</p>`,wrap=inner=>`<div class="${CARD} p-6 text-center">${inner}</div>`;
    const buttons=off=>`<button type="button" class="${PRIMARY} mt-5" data-shelter-action="start"${off}>다시 도전하기</button><button type="button" class="${SECOND} mt-2.5" data-shelter-action="ranking"${off}>순위 보기</button>`;
    if(kind==='saving')return wrap(`${time}<p class="mt-1 text-[14px] text-[#8E928F]" role="status">기록 저장 중…</p>${buttons(' disabled')}`);
    if(kind==='failed')return wrap(`${time}<p class="mt-1 text-[13px] leading-5 text-[#B45650]" role="alert">기록을 저장하지 못했어요. 인터넷 연결을 확인해 주세요.</p><button type="button" class="${PRIMARY} mt-5" data-shelter-action="save">다시 저장</button><button type="button" class="w-full min-h-[44px] mt-2 text-[13px] font-medium text-[#8E928F]" data-shelter-action="discard">저장하지 않고 나가기</button>`);
    const saved=info.saved,o=outcome(ms,info.before,saved),row=(name,value)=>`<div class="flex items-center justify-between gap-2"><span class="shrink-0 text-[14px] text-[#424844]">${name}</span>${value}</div>`;
    return wrap(`${o.badge?`<p class="mb-3 inline-flex items-center px-3 py-1 rounded-full bg-[#E8F1EC] text-[#1E3A2F] text-[12px] font-bold">${o.badge}</p>`:'<p class="mb-1 text-[13px] text-[#8E928F]">도전 완료</p>'}${time}<p class="mt-1 text-[14px] text-[#424844] tabular-nums" role="status">${o.text}</p>
<div class="mt-5 pt-5 border-t border-[#F0EFEA] space-y-3">${row('지금 순위',`<span class="text-[14px] font-bold text-[#1A1C1A] tabular-nums">${rankText({total:saved.total_players,rank:saved.my_rank})}</span>`)}${row('마감 때 받을 칭호',`<span class="flex flex-wrap justify-end gap-1">${badge(rankTitleFor(Number(saved.my_rank)))}${badge(gradeFor(Number(saved.my_best_ms)))}</span>`)}</div><p class="mt-4 text-[12px] text-[#8E928F]">월요일 밤 12시까지 순위가 바뀔 수 있어요.</p>${buttons('')}`);
  }
  function renderLobby(){$('#shelterMine').innerHTML=mineView(mine,status);$('#shelterRanking').innerHTML=rankingView(board,status,profile);$('#shelterTitles').innerHTML=titlesView(titlesOpen)}
  // keepMine: a run was just saved, so my own numbers stay valid even when the ranking cannot be loaded.
  async function load(keepMine=false){
    const seq=++loadSeq;if(status==='failed')status='loading';renderLobby();
    try{const next=await global.LabDB.shelterLeaderboard();if(seq!==loadSeq)return board;board=next;mine={best:next.my_best_ms??null,rank:next.my_rank,total:next.total_players,week:next.week_key};status='ready'}
    catch(error){if(seq!==loadSeq)return board;console.error('쉼터 순위 불러오기',error);status='failed';if(!keepMine)mine=null}
    renderLobby();return board;
  }
  function show(view){for(const id of ['shelterLobby','shelterGame','shelterResult'])$(`#${id}`).classList.toggle('hidden',id!==view)}
  function toTop(){global.scrollTo({top:0})}
  function setNext(value){expected=value;$('#shelterNext').textContent=String(value)}
  // The numbers stay out of the grid until the clock starts, so nobody can look ahead during the countdown.
  function renderTiles(numbers){$('#shelterGrid').innerHTML=numbers?numbers.map(number=>`<button type="button" class="shelter-tile" data-shelter-number="${number}" aria-label="숫자 ${number}">${number}</button>`).join(''):'<span class="shelter-tile"></span>'.repeat(25)}
  function wait(ms){return new Promise(resolve=>setTimeout(resolve,ms))}
  async function start(){
    if(running||pending)return;const token=++countdownToken;show('shelterGame');toTop();setNext(1);$('#shelterTimer').textContent='00.00초';renderTiles();$('#shelterCountdown').classList.remove('hidden');
    for(const word of ['3','2','1','START!']){if(token!==countdownToken)return;$('#shelterCountdown').textContent=word;await wait(word==='START!'?380:560)}
    if(token!==countdownToken)return;$('#shelterCountdown').classList.add('hidden');renderTiles(shuffle(Array.from({length:25},(_,index)=>index+1)));running=true;startAt=performance.now();tick();
  }
  function tick(){if(!running)return;$('#shelterTimer').textContent=formatMs(Math.floor((performance.now()-startAt)/10)*10);raf=requestAnimationFrame(tick)}
  function wrong(tile){tile.classList.remove('wrong');void tile.offsetWidth;tile.classList.add('wrong');setTimeout(()=>tile.classList.remove('wrong'),320)}
  function choose(tile){
    if(!running||tile.classList.contains('cleared'))return;const number=Number(tile.dataset.shelterNumber);if(number!==expected){wrong(tile);return}
    tile.classList.add('cleared');tile.disabled=true;
    if(expected<25){setNext(expected+1);return}
    const elapsed=Math.round(performance.now()-startAt);running=false;cancelAnimationFrame(raf);
    pending={ms:elapsed,before:mine&&{best:mine.best,week:mine.week},saving:false};void save();
  }
  function showResult(kind,ms,info){$('#shelterResult').innerHTML=resultView(kind,ms,info);show('shelterResult')}
  // Only a failed record_shelter_1to25 call counts as "not saved". Reloading the ranking afterwards has its own error state.
  async function save(){
    const run=pending;if(!run||run.saving)return;run.saving=true;showResult('saving',run.ms);toTop();
    let saved;try{saved=await global.LabDB.recordShelter(run.ms)}catch(error){console.error('쉼터 기록 저장',error);run.saving=false;if(pending===run)showResult('failed',run.ms);return}
    if(pending!==run)return;pending=null;
    mine={best:saved.my_best_ms,rank:saved.my_rank,total:saved.total_players,week:saved.week_key};showResult('done',run.ms,{before:run.before,saved});await load(true);
  }
  function stopGame(){running=false;cancelAnimationFrame(raf);countdownToken++}
  function lobby(){stopGame();show('shelterLobby');renderLobby()}
  const actions={start,save,discard(){pending=null;lobby();toTop()},ranking(){lobby();$('#shelterRanking').scrollIntoView({block:'start'})},reload(){void load()},titles(){titlesOpen=!titlesOpen;$('#shelterTitles').innerHTML=titlesView(titlesOpen);$('#shelterTitles button').focus({preventScroll:true})},quit(){lobby();toTop()}};
  function renderTitleOptions(available,selected){const owned=new Set(Array.isArray(available)?available:[]),active=safeTitle(selected);return `<button type="button" class="title-option" data-title-choice="" aria-pressed="${!active}"><span class="title-badge title-none">없음</span><small>칭호를 표시하지 않습니다.</small></button>`+TITLE_ORDER.map(code=>{const meta=TITLES[code],enabled=owned.has(code);return `<button type="button" class="title-option ${enabled?'':'locked'}" data-title-choice="${code}" aria-pressed="${active===code}" ${enabled?'':'disabled'}>${titleBadge(code)}<small>${enabled?'획득 완료':`획득 조건 · ${esc(meta.condition)}`}</small></button>`}).join('')}
  function init(){
    if(initialized)return;initialized=true;
    $('#page-shelter').addEventListener('click',event=>{const tile=event.target.closest('[data-shelter-number]');if(tile){choose(tile);return}const button=event.target.closest('[data-shelter-action]');if(button&&!button.disabled)void actions[button.dataset.shelterAction]?.()});
  }
  // A run that is still unsaved comes back with the page. Another account starts clean.
  async function open(currentProfile){
    init();const next=currentProfile||profile;if(next?.id!==profile?.id){board=null;mine=null;pending=null;status='loading'}profile=next;
    if(pending){stopGame();show('shelterResult')}else lobby();
    await load();
  }
  global.HaruShelterUI={SCORE_LIMITS,TITLES,TITLE_ORDER,safeTitle,titleLabel,titleBadge,formatMs,gradeFor,rankTitleFor,shuffle,goalFor,outcome,mineView,rankingView,titlesView,resultView,renderTitleOptions,open,load};
})(window);
