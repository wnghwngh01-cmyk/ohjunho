'use strict';
// 운영실. 모든 권한은 서버(operator_* 함수, 2단계 인증 필요)가 확인하고, 이 파일은 화면과 요청만 맡는다.
// 비공개 기록·일기·독서록·가계부는 서버에도 읽는 함수가 없어 여기에 나타나지 않는다.
(() => {
  const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const cfg=window.LAB_CONFIG,D=window.OperatorData;
  if(!window.supabase){$('#notice').textContent='연결에 필요한 파일을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.';return;}
  // Separate storage key: operator login must not replace the consumer app's session.
  const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY,{auth:{storageKey:'haru-operator-auth',storage:sessionStorage,persistSession:true,detectSessionInUrl:false}});

  const CASES=['reports','contacts','bugs','security','ideas'],QUEUE=[...CASES,'guardians'];
  const MENUS={
    dashboard:['홈','처리할 일과 이용 현황이에요.'],
    reports:['신고','신고된 내용을 확인하고 처리해 주세요.'],contacts:['문의','답변은 보낸 사람의 알림함으로 전달돼요.'],bugs:['버그 제보','답변은 보낸 사람의 알림함으로 전달돼요.'],security:['보안 제보','보낸 사람과 운영자만 볼 수 있어요.'],ideas:['개선 제안','답변은 보낸 사람의 알림함으로 전달돼요.'],guardians:['보호자 동의','만 14세 미만의 가입 요청이에요. 이메일은 직접 보내 주세요.'],
    posts:['공유한 글','광장에 공유한 글이에요. 비공개 기록은 볼 수 없어요.'],comments:['댓글','광장의 댓글과 답글이에요.'],ranks:['쉼터 순위','1 to 25의 이번 주 순위와 검 강화하기 순위예요.'],
    users:['사용자','이름, 이메일, ID로 검색할 수 있어요.'],restrictions:['이용 제한','광장 이용 제한과 계정 정지 목록이에요.'],
    messages:['알림 보내기','사용자의 앱 알림함으로 보내요. 휴대폰 푸시 알림은 가지 않아요.'],errors:['오류 기록','앱에서 수집한 오류예요. 90일이 지나면 삭제돼요.'],audit:['운영 기록','운영자가 한 조치의 기록이에요.']
  };
  const GROUPS=[['',['dashboard']],['처리할 일',QUEUE],['광장과 쉼터',['posts','comments','ranks']],['사용자',['users','restrictions','messages']],['기록',['errors','audit']]];
  const STATUS={open:'접수',reviewing:'확인 중',planned:'수정 예정',resolved:'해결',dismissed:'종결'};
  // 신고는 상태에 따라 신고한 사람에게 가는 안내가 달라져 고를 때 뜻을 함께 보여 준다.
  const REPORT_STATUS={resolved:'해결 (조치함)',dismissed:'종결 (위반 아님)'};
  const CASE_CHIPS=[['pending','처리 전'],['resolved','해결'],['dismissed','종결'],['','전체']],POST_CHIPS=[['','전체'],['visible','공개 중'],['hidden','숨김']];
  const CHIPS={reports:CASE_CHIPS,contacts:CASE_CHIPS,bugs:CASE_CHIPS,security:CASE_CHIPS,ideas:CASE_CHIPS,posts:POST_CHIPS,comments:POST_CHIPS,users:[['','전체'],['member','회원'],['guest','게스트']],ranks:[['','전체'],['weekly','1 to 25'],['forge','검 강화하기']]};
  const TABLE={posts:'publications',comments:'publication_comments',ideas:'feature_requests',legacy_bugs:'feature_requests'},NOUN={posts:'글',comments:'댓글',ideas:'제안',legacy_bugs:'제보'};
  const SOURCE={record:'기록',diary:'일기',book:'독서록',community:'자유글',workout:'운동'},BOARD={weekly:'1 to 25',forge:'검 강화하기'};
  const ACTION={hide:'숨김',restore:'숨김 해제',content_delete:'영구 삭제',restrict:'광장 이용 제한',unrestrict:'광장 이용 제한 해제',account_ban:'계정 7일 정지',account_permanent_ban:'계정 정지',account_unban:'계정 정지 해제',account_delete:'계정 삭제',profile_reset:'프로필 초기화',rank_remove:'순위 기록 삭제',guardian_sent:'보호자 이메일 발송',guardian_approve:'보호자 동의 확인',guardian_code:'가입 번호 재발급',guardian_delete:'보호자 요청 삭제',reply:'답변',message:'알림 발송',message_delete:'알림 회수',case:'처리 상태 변경'};

  let section='dashboard',offset=0,status='',rows=[],queue={},factor=null,generation=0,authorized=false,stack=[];
  const later=v=>v==='infinity'||new Date(v)>new Date(Date.now()+20*365*864e5);
  const date=v=>{if(!v)return'—';if(later(v))return'해제할 때까지';const d=new Date(v),now=new Date();return Number.isNaN(d.getTime())?'—':d.toLocaleString('ko-KR',{...(d.getFullYear()===now.getFullYear()?{}:{year:'numeric'}),month:'long',day:'numeric',hour:'numeric',minute:'2-digit'})};
  const active=v=>!!v&&(v==='infinity'||new Date(v)>new Date());
  const seconds=ms=>`${(Number(ms)/1000).toFixed(2)}초`;
  const personName=r=>r.display_name||r.owner_name||'탈퇴한 사용자';

  // ---- 알림과 오류 ----
  function explain(error){
    const raw=String(error?.message||error||'');if(/[가-힣]/.test(raw))return raw;
    if(/invalid login/i.test(raw))return'이메일 또는 비밀번호를 확인해 주세요.';if(/totp|mfa|factor|code/i.test(raw))return'인증번호를 다시 확인해 주세요.';
    if(!navigator.onLine||/fetch|network/i.test(raw))return'인터넷 연결을 확인해 주세요.';return'처리하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }
  function notice(message,error=false){$('#notice').textContent=message;$('#notice').classList.toggle('error',error);if($('#detail').open)dialogNotice(message,!error);}
  function dialogNotice(message='',ok=false){$('#dialogNotice').textContent=message;$('#dialogNotice').classList.toggle('ok',ok);if(message)$('#detail').scrollTo({top:0});}
  async function rpc(name,args){const {data,error}=await db.rpc(name,args);if(error){if(/2단계 인증/.test(error.message||''))setTimeout(()=>{clear();checkAccess().catch(e=>notice(explain(e),true));});throw new Error(error.message);}return data;}
  async function busy(button,fn){button.disabled=true;try{return await fn();}catch(e){console.error(e);notice(explain(e),true);}finally{button.disabled=false;}}
  // 서버 함수는 실패 이유를 응답 본문에 담는다. 라이브러리의 영어 문장 대신 그 이유를 보여 준다.
  async function invoke(body){const {data,error}=await db.functions.invoke('operator-account',{body});let reason=data?.error;if(error){try{reason=(await error.context.json()).error;}catch{}}if(error||reason||!data?.ok)throw new Error(reason||'처리 결과를 확인하지 못했어요. 운영 기록을 확인해 주세요.');}

  // ---- 로그인 ----
  function clear(){authorized=false;generation++;rows=[];stack=[];$('#menuDialog').close();$('#detail').close();for(const id of ['#moreMenu','#workspace','#refresh'])$(id).hidden=true;for(const id of ['#nav','#moreNav','#content','#chips','#qr'])$(id).replaceChildren();$('#auth').hidden=false;$('#otp').value='';$('#heading').textContent='운영자 로그인';$('#description').textContent='등록된 운영자 계정과 2단계 인증으로 로그인해 주세요.';}
  async function checkAccess(){
    const {data:{session}}=await db.auth.getSession();
    if(!session){clear();$('#loginForm').hidden=false;$('#mfaForm').hidden=true;return;}
    $('#logout').hidden=false;
    const access=await rpc('operator_access');
    if(!access.operator){clear();await db.auth.signOut({scope:'local'});$('#logout').hidden=true;notice('운영자로 등록되지 않은 계정이에요.',true);return;}
    if(!access.verified){
      $('#loginForm').hidden=true;$('#mfaForm').hidden=false;
      const {data,error}=await db.auth.mfa.listFactors();if(error)throw error;
      factor=data.totp.find(x=>x.status==='verified')?.id;
      if(!factor){
        // listFactors의 totp에는 인증을 마친 것만 들어 있다. 끝내지 못한 등록은 all에서 찾아 지워야 다시 등록할 수 있다.
        for(const item of (data.all||data.totp).filter(x=>x.status==='unverified')){const r=await db.auth.mfa.unenroll({factorId:item.id});if(r.error)throw r.error;}
        const {data:enrolled,error:e}=await db.auth.mfa.enroll({factorType:'totp',friendlyName:'하루 운영실'});if(e)throw e;
        factor=enrolled.id;const img=document.createElement('img');img.alt='인증 앱 등록 QR 코드';img.src=enrolled.totp.qr_code;$('#qr').replaceChildren(img);$('#mfaHelp').textContent='인증 앱으로 QR 코드를 등록한 뒤 6자리 숫자를 입력해 주세요.';
      }
      return;
    }
    authorized=true;$('#auth').hidden=true;$('#workspace').hidden=false;$('#moreMenu').hidden=false;$('#refresh').hidden=false;$('#qr').replaceChildren();
    await go('dashboard');
  }
  $('#loginForm').addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{const {error}=await db.auth.signInWithPassword({email:$('#email').value.trim(),password:$('#password').value});$('#password').value='';if(error)throw error;notice('');await checkAccess();});});
  $('#mfaForm').addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{const {error}=await db.auth.mfa.challengeAndVerify({factorId:factor,code:$('#otp').value});$('#otp').value='';if(error)throw error;notice('');await checkAccess();});});
  const logout=button=>busy(button,async()=>{const {error}=await db.auth.signOut({scope:'local'});if(error)throw error;clear();$('#logout').hidden=true;$('#loginForm').hidden=false;$('#mfaForm').hidden=true;notice('로그아웃했어요.');});
  $('#logout').onclick=()=>logout($('#logout'));
  db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')clear();});

  // ---- 메뉴 ----
  // 보호자 동의는 서버에 그 기능이 있을 때만(할 일 수에 들어올 때만) 보인다.
  const shown=key=>key!=='guardians'||'guardians' in queue;
  const badge=key=>queue[key]?`<span class="count">${Number(queue[key])}</span>`:'';
  const menuHtml=()=>GROUPS.map(([name,keys])=>(name?`<p class="group">${name}</p>`:'')+keys.filter(shown).map(key=>`<button data-section="${key}"${key===section?' class="active" aria-current="page"':''}>${MENUS[key][0]}${badge(key)}</button>`).join('')).join('');
  function drawMenu(){$('#nav').innerHTML=menuHtml();const total=QUEUE.reduce((sum,key)=>sum+Number(queue[key]||0),0);$('#menuCount').hidden=!total;$('#menuCount').textContent=total;}
  $('#moreMenu').onclick=()=>{$('#moreNav').innerHTML=menuHtml()+'<p class="group">계정</p><button data-recovery>인증 앱 분실 안내</button><button data-logout>로그아웃</button>';$('#menuDialog').showModal();};
  $('#closeMenu').onclick=()=>$('#menuDialog').close();
  const pick=e=>{const b=e.target.closest('button');if(!b)return;$('#menuDialog').close();if('logout' in b.dataset)return logout(b);if('recovery' in b.dataset)return window.open('./admin-recovery.html','_blank','noopener');if(b.dataset.section)go(b.dataset.section);};
  $('#nav').onclick=pick;$('#moreNav').onclick=pick;
  async function go(next,search='',chip=CHIPS[next]?.[0][0]||''){section=next;offset=0;status=chip;$('#search').value=search;$('#detail').close();window.scrollTo({top:0});await load();}
  $('#filters').onsubmit=e=>{e.preventDefault();offset=0;busy(e.submitter,load);};$('#refresh').onclick=()=>busy($('#refresh'),load);
  $('#chips').onclick=e=>{const b=e.target.closest('button');if(!b)return;status=b.dataset.chip;offset=0;load();};
  $('#prev').onclick=()=>{offset=Math.max(0,offset-50);load();window.scrollTo({top:0});};$('#next').onclick=()=>{offset+=50;load();window.scrollTo({top:0});};

  // ---- 목록 ----
  const pill=(text,tone='')=>`<span class="pill ${tone}">${esc(text)}</span>`;
  // 각 목록의 한 줄: 표시할 꼬리표, 제목, 내용, 아래 정보
  function summary(r,kind){
    const by=`${personName(r)} · ${date(r.created_at)}`;
    if([...CASES,'legacy_bugs'].includes(kind))return{pills:[pill(STATUS[r.case_status]||'접수',r.case_status==='open'?'red':['resolved','dismissed'].includes(r.case_status)?'':'green')],title:kind==='reports'?D.REASONS[r.reason]||r.reason:r.title,body:kind==='reports'?r.details:r.body,meta:by};
    if(kind==='guardians')return{pills:[pill(r.title_state,r.state==='done'?'':r.state==='new'?'red':'green')],title:r.guardian_name,body:r.guardian_email,meta:date(r.created_at)};
    if(kind==='posts')return{pills:[pill(SOURCE[r.source_type]||'글'),r.hidden&&pill('숨김','red')],title:r.title||'제목 없음',body:r.body,meta:by};
    if(kind==='comments')return{pills:[r.parent_id&&pill('답글'),r.hidden&&pill('숨김','red')],title:r.body,meta:by};
    if(kind==='ranks')return{pills:[pill(BOARD[r.board])],title:`${r.rank}위 · ${personName(r)}`,body:r.board==='weekly'?seconds(r.score):`${r.sword} · 감정가 ${Number(r.score).toLocaleString()}`,meta:date(r.updated_at)};
    if(kind==='users')return{pills:[r.operator&&pill('운영자','green'),r.guest&&pill('게스트'),active(r.blocked_until)&&pill('계정 정지','red'),active(r.restricted_until)&&pill('광장 이용 제한','red')],title:r.display_name,body:r.email||'',meta:`글 ${Number(r.post_count||0)} · 댓글 ${Number(r.comment_count||0)} · 받은 신고 ${Number(r.report_count||0)}`};
    if(kind==='restrictions')return{pills:[pill(r.type==='account'?'계정 정지':'광장 이용 제한',r.active?'red':''),!r.active&&pill('기간 끝남')],title:personName(r),body:r.reason,meta:later(r.until_at)?'해제할 때까지':`${date(r.until_at)}까지`};
    if(kind==='messages')return{pills:[pill(r.recipient_id?r.case_kind?'답변':'개인':'전체 공지',r.recipient_id?'':'green')],title:r.title,body:r.body,meta:r.recipient_id?by:date(r.created_at)};
    if(kind==='errors')return{pills:[r.error_code&&r.error_code!=='unknown'&&pill(r.error_code)],title:r.context,body:r.message,meta:by};
    if(kind==='audit')return{pills:[/failed/.test(r.detail?.status||'')&&pill('실패','red'),r.detail?.status==='started'&&pill('끝나지 않음','red')],title:ACTION[r.action]||r.action,body:r.reason,meta:`${r.target_name?`${r.target_name} · `:''}${date(r.created_at)}`};
    return{title:r.title||'내용 확인',meta:by};
  }
  const itemHtml=(r,kind,index,attribute='data-index',label='')=>{const s=summary(r,kind),pills=[label&&pill(label),...(s.pills||[])].filter(Boolean).join('');return`<button class="item" ${attribute}="${index}">${pills?`<span class="pills">${pills}</span>`:''}<span class="title">${esc(s.title)}</span>${s.body?`<span class="preview">${esc(s.body)}</span>`:''}<span class="meta">${esc(s.meta)}</span></button>`;};
  async function load(){
    if(!authorized)return;
    const ticket=++generation,current=section,home=current==='dashboard';
    $('#heading').textContent=MENUS[current][0];$('#description').textContent=MENUS[current][1];drawMenu();
    $('#filters').hidden=home;$('#chips').innerHTML=(CHIPS[current]||[]).map(([key,label])=>`<button type="button" data-chip="${key}" aria-pressed="${key===status}">${label}</button>`).join('');
    $('#search').placeholder={users:'이름, 이메일, ID',ranks:'이름, 검 이름',guardians:'보호자 이름, 이메일',restrictions:'이름, ID',audit:'이름, 이유, ID'}[current]||'이름, 내용';
    $('.pager').hidden=true;$('#content').innerHTML='<p class="empty">불러오는 중이에요.</p>';notice('');
    try{
      const query={search:$('#search').value.trim(),status,offset};
      const [nextQueue,data]=await Promise.all([rpc('operator_queue'),current==='bugs'?D.bugReports(rpc,query):current==='guardians'?rpc('operator_guardian_list',{p_search:query.search,p_offset:offset}).then(list=>list.map(D.guardianRow)):rpc('operator_list',{p_kind:current,p_search:query.search,p_status:status,p_offset:offset})]);
      if(ticket!==generation)return;
      queue=nextQueue;drawMenu();
      if(home)return drawHome(data);
      rows=data.slice(0,50);$('.pager').hidden=!offset&&data.length<=50;$('#prev').disabled=!offset;$('#next').disabled=data.length<=50;$('#page').textContent=`${offset/50+1}쪽`;
      $('#content').innerHTML=(current==='messages'?'<button class="primary" id="compose" style="width:100%;margin-bottom:14px">알림 작성</button>':'')+(rows.length?`<div class="list">${rows.map((r,i)=>itemHtml(r,r.case_kind&&current==='bugs'?r.case_kind:current,i)).join('')}</div>`:`<div class="panel empty">${query.search?'검색 결과가 없어요.':status==='pending'?'처리할 내용이 없어요.':'내용이 없어요.'}</div>`);
      const compose=$('#compose');if(compose)compose.onclick=()=>start(()=>composeView());
    }catch(e){if(ticket!==generation)return;console.error(e);$('#content').innerHTML='<div class="panel empty">불러오지 못했어요.</div>';notice(explain(e),true);}
  }
  function drawHome(data){
    const count=key=>Number(queue[key]||0),facts=[['회원',data.users,'users'],['게스트',data.guests,'users'],['공유한 글',data.posts,'posts'],['댓글',data.comments,'comments'],['숨긴 글과 댓글',data.hidden,'posts'],['광장 이용 제한',data.restrictions,'restrictions'],['계정 정지',data.blocks,'restrictions'],['최근 24시간 오류',data.errors,'errors']];
    $('#content').innerHTML=`<div class="tiles">${QUEUE.filter(shown).map(key=>`<button class="tile ${count(key)?['reports','security'].includes(key)?'urgent':'':'zero'}" data-section="${key}">${MENUS[key][0]}<strong>${count(key).toLocaleString()}</strong></button>`).join('')}</div><h2 class="section-title">최근 접수</h2>${queue.recent?.length?`<div class="list">${queue.recent.map((r,i)=>itemHtml(r,r.kind,i,'data-recent',MENUS[r.kind]?.[0]||'버그 제보')).join('')}</div>`:'<div class="panel empty">처리할 내용이 없어요.</div>'}<h2 class="section-title">이용 현황</h2><dl class="info" style="background:#fff">${facts.map(([k,v])=>`<div><dt style="flex:1">${k}</dt><dd style="flex:0 0 auto;font-weight:600">${Number(v||0).toLocaleString()}</dd></div>`).join('')}</dl>`;
  }
  $('#content').onclick=e=>{
    const menu=e.target.closest('[data-section]');if(menu)return go(menu.dataset.section);
    const recent=e.target.closest('[data-recent]');if(recent){const r=queue.recent[Number(recent.dataset.recent)];return start(()=>detail(r,r.kind));}
    const item=e.target.closest('[data-index]');if(item){const r=rows[Number(item.dataset.index)];start(()=>detail(r,section==='bugs'?r.case_kind:section));}
  };

  // ---- 상세 창: 화면을 쌓아 두고 뒤로 가면 이전 화면을 다시 그린다 ----
  function start(view){stack=[];push(view);}
  function push(view){stack.push(view);draw();}
  function draw(){const view=stack.at(-1);if(!view)return $('#detail').close();dialogNotice();$('#backDetail').hidden=stack.length<2;view();if(!$('#detail').open)$('#detail').showModal();$('#detail').scrollTo({top:0});}
  function back(){stack.pop();draw();}
  $('#backDetail').onclick=back;$('#closeDetail').onclick=()=>$('#detail').close();
  $('#detail').addEventListener('close',()=>{stack=[];$('#detailBody').replaceChildren();});
  // 응답이 늦게 와도 이미 닫았거나 다른 화면으로 넘어갔으면 그리지 않는다.
  const still=view=>$('#detail').open&&stack.at(-1)===view;
  function page(title,html){$('#detailTitle').textContent=title;$('#detailBody').innerHTML=html;}
  const info=list=>`<dl class="info">${list.filter(Boolean).map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  const ids=list=>`<details class="more"><summary>고유 번호(ID) 보기</summary>${list.filter(x=>x[1]).map(([k,v])=>`<p>${k} ${esc(v)}</p>`).join('')}</details>`;
  function buttons(title,list){
    const kept=list.filter(Boolean);if(!kept.length)return;
    if(title){const p=document.createElement('p');p.className='actions-title';p.textContent=title;$('#detailBody').append(p);}
    const box=document.createElement('div');box.className='actions';
    for(const [label,fn,tone=''] of kept){const b=document.createElement('button');b.type='button';b.textContent=label;b.className=tone;b.onclick=()=>busy(b,async()=>fn());box.append(b);}
    if(kept.length%2&&!box.querySelector('.primary'))box.lastChild.classList.add('wide');
    $('#detailBody').append(box);
  }
  const publicUrl=path=>db.storage.from(cfg.PUBLIC_BUCKET).getPublicUrl(path).data.publicUrl;
  function gallery(r){const media=Array.isArray(r?.meta?.public_media)?r.meta.public_media:[],paths=media.map(x=>typeof x==='string'?x:x.storage_path||x.path).filter(Boolean);if(!paths.length&&r?.cover_path)paths.push(r.cover_path);return paths.length?`<div class="gallery">${paths.map(p=>`<a href="${esc(publicUrl(p))}" target="_blank" rel="noopener noreferrer"><img src="${esc(publicUrl(p))}" alt="첨부 사진 크게 보기" loading="lazy"></a>`).join('')}</div>`:'';}

  function detail(r,kind){
    if(kind==='users')return userView(r);if(kind==='guardians')return guardianView(r);
    const s=summary(r,kind),uid=r.user_id||r.reporter_id||r.recipient_id,isCase=[...CASES,'legacy_bugs'].includes(kind),table=TABLE[kind];
    const text=kind==='audit'?r.reason:kind==='reports'?r.details:kind==='errors'?r.message:kind==='ranks'?'':r.body||r.reason||'';
    page(kind==='comments'?'댓글':s.title,`${(s.pills||[]).filter(Boolean).length?`<div class="pills">${s.pills.filter(Boolean).join('')}</div>`:''}${text?`<div class="text">${esc(text)}</div>`:''}${gallery(r)}<div id="extra"></div>${info([
      uid&&[kind==='messages'?'받는 사람':kind==='reports'?'신고한 사람':'사용자',personName(r)],kind==='restrictions'&&['기간',s.meta],kind==='ranks'&&['기록',s.body],
      ['날짜',date(r.created_at||r.updated_at)],r.screen&&['화면',r.screen],r.app_version&&['앱 버전',r.app_version],r.page_path&&['화면',r.page_path],r.hidden&&['숨긴 이유',r.hidden_reason||'—'],r.operator_note&&['처리 메모',r.operator_note],
      kind==='audit'&&['대상',r.target_name||r.target||'—'],kind==='audit'&&r.detail?.status&&['결과',{completed:'완료',started:'끝나지 않음'}[r.detail.status]||(r.detail.status in STATUS?STATUS[r.detail.status]:'실패')],kind==='audit'&&r.detail?.removed&&['삭제한 기록',r.detail.removed.best_ms?seconds(r.detail.removed.best_ms):`+${r.detail.removed.sword_level} ${r.detail.removed.custom_name} · 감정가 ${r.detail.removed.appraisal}`]
    ])}${ids([['항목',kind==='restrictions'||kind==='ranks'?'':r.id],['사용자',uid],['신고 대상',r.target_id]])}`);
    if(isCase)buttons('',[['답변하기',()=>push(()=>replyView(r,kind)),'primary'],['처리 상태 변경',()=>push(()=>caseView(r,kind))],uid&&[kind==='reports'?'신고한 사람':'보낸 사람',()=>openUser(uid)]]);
    if(kind==='reports'){void reportExtra(r);buttons('신고 대상',[r.target_id&&[r.target_type==='comment'||r.target_type==='reply'?'댓글 확인':'글 확인',()=>openTarget(r)],r.target_user_id&&['작성자 확인',()=>openUser(r.target_user_id)]]);}
    if(table)buttons(isCase?'광장 표시':'',[r.hidden?['숨김 해제',()=>push(()=>reasonView('숨김 해제',`이 ${NOUN[kind]}을 다시 공개해요.`,'restore',{id:r.id,kind:table}))]:['숨기기',()=>push(()=>reasonView('숨기기',`다른 사람이 이 ${NOUN[kind]}을 볼 수 없게 해요. 다시 공개할 수 있어요.`,'hide',{id:r.id,kind:table}))],['영구 삭제',()=>push(()=>deleteView(table,r.id,NOUN[kind],[r.title,r.body].filter(Boolean).join('\n\n'))),'danger'],!isCase&&uid&&['작성자 확인',()=>openUser(uid),'wide']]);
    if(kind==='ranks')buttons('',[['순위에서 삭제',()=>push(()=>reasonView('순위에서 삭제',r.board==='weekly'?'1 to 25의 이번 주 기록을 삭제해요. 이번 주에 다시 도전할 수 있어요.':'검 강화하기의 순위 기록을 삭제해요. 보유한 검은 그대로예요.','rank_remove',{id:r.user_id,kind:r.board},'삭제하기')),'danger'],['사용자 확인',()=>openUser(r.user_id)]]);
    if(kind==='restrictions')buttons('',[r.active&&(r.type==='square'?['제한 해제',()=>push(()=>reasonView('광장 이용 제한 해제','광장에 다시 글과 댓글을 올릴 수 있어요.','unrestrict',{id:r.user_id}))]:['정지 해제',()=>push(()=>accountView(r.user_id,'unban'))]),['사용자 확인',()=>openUser(r.user_id)]]);
    if(kind==='messages')buttons('',[!r.case_kind&&!/제한|숨김|삭제 안내|초기화 안내|신고 처리/.test(r.title)&&['알림 회수',()=>push(()=>reasonView('알림 회수','받은 사람의 알림함에서 사라져요. 이미 읽은 사람이 있을 수 있어요.','message_delete',{id:r.id},'회수하기')),'danger'],uid&&['받는 사람 확인',()=>openUser(uid)]]);
    if(kind==='errors'&&uid)buttons('',[['사용자 확인',()=>openUser(uid)]]);
  }
  // 신고가 들어온 순간의 글을 함께 보여 준다. 글쓴이가 고치거나 삭제해도 남는다.
  async function reportExtra(r){
    const view=stack.at(-1);
    try{const saved=(await rpc('operator_report_snapshot',{p_report:r.id}))?.content;if(!still(view))return;
      $('#extra').innerHTML=saved?`<p class="actions-title">신고 당시 내용</p><div class="text" style="margin-top:8px">${esc([saved.title,saved.body].filter(Boolean).join('\n\n'))}</div><div style="margin-top:8px">${gallery(saved)}</div>`:'<p class="muted">신고 당시 내용이 저장되지 않았어요.</p>';
    }catch(e){if(still(view)){console.error(e);$('#extra').innerHTML='<p class="muted">신고 당시 내용을 불러오지 못했어요.</p>';}}
  }
  const findOne=async(kind,id)=>(await rpc('operator_list',{p_kind:kind,p_search:id,p_status:'',p_offset:0})).find(x=>x.id===id);
  async function openTarget(r){const kind=['comment','reply'].includes(r.target_type)?'comments':'posts',found=await findOne(kind,r.target_id);if(!$('#detail').open)return;if(!found)throw new Error('이미 삭제됐어요. 신고 당시 내용을 확인해 주세요.');push(()=>detail(found,kind));}
  async function openUser(id){const user=await findOne('users',id);if(!$('#detail').open)return;if(!user)throw new Error('탈퇴했거나 찾을 수 없는 사용자예요.');push(()=>userView(user));}

  function userView(u){
    const blocked=active(u.blocked_until),limited=active(u.restricted_until),list=(kind,search)=>()=>go(kind,search,'');
    page('사용자',`<div class="person">${u.avatar_path?`<img src="${esc(publicUrl(u.avatar_path))}" alt="프로필 사진">`:'<span class="no-photo"></span>'}<div><strong>${esc(u.display_name)}</strong><span class="muted">${esc(u.guest?'게스트':u.email||'이메일 없음')}</span></div></div>${info([
      ['공간 이름',u.lab_name||'—'],u.bio&&['소개',u.bio],['가입일',date(u.created_at)],['활동',`글 ${Number(u.post_count||0)} · 댓글 ${Number(u.comment_count||0)}`],['받은 신고',`${Number(u.report_count||0)}건`],['광장',limited?`${later(u.restricted_until)?'해제할 때까지':`${date(u.restricted_until)}까지`} 제한 · ${u.reason}`:'이용 중'],['계정',blocked?`${later(u.blocked_until)?'해제할 때까지':`${date(u.blocked_until)}까지`} 정지 · ${u.blocked_reason}`:'이용 중']
    ])}${ids([['사용자',u.id]])}`);
    buttons('',[['알림 보내기',()=>push(()=>composeView(u)),'primary'],['공유한 글',list('posts',u.id)],['댓글',list('comments',u.id)],['신고와 조치 이력',()=>push(()=>historyView(u)),'wide']]);
    if(u.operator){$('#detailBody').insertAdjacentHTML('beforeend','<p class="muted">운영자 계정은 제한하거나 삭제할 수 없어요.</p>');return;}
    buttons('이용 제한',[limited?['광장 제한 해제',()=>push(()=>reasonView('광장 이용 제한 해제','광장에 다시 글과 댓글을 올릴 수 있어요.','unrestrict',{id:u.id}))]:['광장 이용 제한',()=>push(()=>restrictView(u)),'danger'],blocked?['계정 정지 해제',()=>push(()=>accountView(u.id,'unban'))]:['계정 정지',()=>push(()=>accountView(u.id,'ban')),'danger']]);
    buttons('프로필과 계정',[['프로필 초기화',()=>push(()=>profileView(u)),'danger'],u.avatar_path&&['프로필 사진 삭제',()=>push(()=>deleteView('profile_photo',u.id,'프로필 사진',u.display_name)),'danger'],['계정 삭제',()=>push(()=>accountView(u.id,'delete')),'danger']]);
  }
  function historyView(u,from=0){
    const view=stack.at(-1);page('신고와 조치 이력',`<p>${esc(u.display_name)}</p><p class="empty">불러오는 중이에요.</p>`);
    rpc('operator_user_history',{p_user:u.id,p_offset:from}).then(list=>{
      if(!still(view))return;const label={report:'받은 신고',message:'보낸 알림',action:'운영 조치'};
      page('신고와 조치 이력',`<p>${esc(u.display_name)}</p><p class="muted">신고를 받았다고 해서 약관을 어긴 것은 아니에요.</p>${list.length?list.slice(0,50).map(h=>`<article class="history"><span class="muted">${label[h.kind]} · ${esc(date(h.created_at))}</span><h3>${esc(h.kind==='action'?ACTION[h.title]||h.title:h.title)}</h3>${h.body?`<p>${esc(h.body)}</p>`:''}</article>`).join(''):'<p class="empty">이력이 없어요.</p>'}`);
      buttons('',[from&&['최근 이력',()=>historyView(u,from-50)],list.length>50&&['이전 이력',()=>historyView(u,from+50)]]);
    }).catch(e=>{if(still(view)){page('신고와 조치 이력','<p class="empty">불러오지 못했어요.</p>');dialogNotice(explain(e));}});
  }

  // ---- 입력 화면 ----
  function form(title,fields,submit,{label='확인',danger=false}={}){
    page(title,`<form id="actionForm">${fields}<button class="primary ${danger?'danger':''}" type="submit">${label}</button></form>`);
    $('#actionForm').onsubmit=e=>{e.preventDefault();busy(e.submitter,()=>submit(new FormData(e.target)));};
  }
  const REASON='<label>이유<textarea name="reason" minlength="2" maxlength="2000" required></textarea></label>',SHOWN='<p class="muted">이유는 당사자에게 그대로 전달돼요. 신고한 사람을 알 수 있는 내용은 쓰지 마세요.</p>';
  async function finished(message){$('#detail').close();await load();notice(message);}
  // 같은 화면에서 다시 눌러도 요청 번호가 같아 한 번만 처리된다.
  function reasonView(title,description,action,payload,label='확인'){const request=crypto.randomUUID();form(title,`<p>${description}</p>${action==='message_delete'?'':SHOWN}${REASON}`,async data=>{await rpc('operator_action',{p_action:action,p_payload:{...payload,reason:data.get('reason')},p_request:request});await finished('처리했어요. 운영 기록에 남겼어요.');},{label,danger:label!=='확인'});}
  function deleteView(kind,id,noun,title){form(`${noun} 영구 삭제`,`<div class="text">${esc(title)}</div><p class="danger-text">${kind==='profile_photo'?'프로필 사진을 삭제해요.':kind==='publications'?'글과 공개 사진, 달린 댓글을 모두 삭제해요.':kind==='publication_comments'?'댓글과 여기에 달린 답글을 모두 삭제해요.':`이 ${noun}을 삭제해요.`} 복구할 수 없어요.</p>${kind==='publications'?'<p class="muted">글쓴이의 비공개 원본은 그대로 있어요. 잠시 가리기만 하려면 숨기기를 사용해 주세요.</p>':''}${SHOWN}${REASON}<label class="check"><input type="checkbox" required>복구할 수 없다는 것을 확인했어요.</label>`,async data=>{await invoke({action:'content_delete',kind,id,reason:data.get('reason')});await finished(`${noun}을 삭제하고 당사자에게 알렸어요.`);},{label:'영구 삭제',danger:true});}
  function caseView(r,kind){const request=crypto.randomUUID();form('처리 상태 변경',`<label>상태<select name="status">${Object.entries(STATUS).map(([k,v])=>`<option value="${k}" ${r.case_status===k?'selected':''}>${kind==='reports'&&REPORT_STATUS[k]||v}</option>`).join('')}</select></label>${kind==='reports'?'<p class="muted">해결이나 종결로 바꾸면 신고한 사람에게 결과를 알려요. 아래 메모는 전달하지 않아요.</p>':''}<label>처리 메모<textarea name="reason" minlength="2" maxlength="2000" required></textarea></label>`,async data=>{await rpc('operator_action',{p_action:'case',p_payload:{id:r.id,kind,status:data.get('status'),reason:data.get('reason')},p_request:request});await finished('처리 상태를 변경했어요.');});}
  function replyView(r,kind,from=0){
    const view=stack.at(-1),request=crypto.randomUUID(),caseRequest=crypto.randomUUID(),original=`<div class="text">${esc(kind==='reports'?[D.REASONS[r.reason]||r.reason,r.details].filter(Boolean).join('\n\n'):`${r.title}\n\n${r.body||''}`)}</div>`;
    form('답변하기',`${original}<label>답변<textarea name="body" maxlength="4000" required></textarea></label><label>처리 상태<select name="status" ${kind==='reports'?'required':''}>${kind==='reports'?`<option value="" disabled selected>처리 결과 선택</option><option value="resolved">${REPORT_STATUS.resolved}</option><option value="dismissed">${REPORT_STATUS.dismissed}</option>`:'<option value="resolved">해결로 변경</option>'}<option value="reviewing">확인 중으로 변경</option>${kind==='reports'?'':'<option value="">그대로 두기</option>'}</select></label><p class="muted">보낸 사람의 앱 알림함으로 전달돼요. 보낸 뒤에는 수정할 수 없어요.</p>`,async data=>{
      await rpc('operator_reply',{p_kind:kind,p_id:r.id,p_body:data.get('body'),p_request:request});
      if(data.get('status'))await rpc('operator_action',{p_action:'case',p_payload:{id:r.id,kind,status:data.get('status'),reason:'답변을 보냈어요.'},p_request:caseRequest});
      await finished('답변을 보냈어요.');
    },{label:'답변 보내기'});
    const box=document.createElement('div');$('#detailBody').append(box);
    rpc('operator_case_replies',{p_kind:kind,p_id:r.id,p_offset:from}).then(list=>{if(!still(view)||!box.isConnected)return;if(list.length)box.innerHTML=`<p class="actions-title">보낸 답변</p>${list.map(x=>`<article class="history" style="margin-top:10px"><span class="muted">${esc(date(x.created_at))}</span><p>${esc(x.body)}</p></article>`).join('')}`;}).catch(e=>{if(box.isConnected)box.innerHTML=`<p class="muted">보낸 답변을 불러오지 못했어요.</p>`;console.error(e);});
  }
  function restrictView(u){const request=crypto.randomUUID();form('광장 이용 제한',`<p><strong>${esc(u.display_name)}</strong></p><p>광장에 글과 댓글을 올릴 수 없어요. 개인 기록은 그대로 이용할 수 있어요.</p><label>기간<select name="days"><option value="1">1일</option><option value="7" selected>7일</option><option value="30">30일</option><option value="36500">해제할 때까지</option></select></label>${SHOWN}${REASON}`,async data=>{await rpc('operator_action',{p_action:'restrict',p_payload:{id:u.id,until:new Date(Date.now()+Number(data.get('days'))*864e5).toISOString(),reason:data.get('reason')},p_request:request});await finished('광장 이용을 제한했어요.');},{label:'제한하기',danger:true});}
  function profileView(u){const request=crypto.randomUUID();form('프로필 초기화',`<p>부적절한 내용을 기본값으로 변경해요. 당사자가 설정에서 다시 입력할 수 있어요.</p><div>${[['display_name','이름',u.display_name],['lab_name','공간 이름',u.lab_name],['bio','소개',u.bio]].filter(x=>x[2]).map(([key,label,value])=>`<label class="check"><input type="checkbox" name="fields" value="${key}">${label}: ${esc(value)}</label>`).join('')}</div>${SHOWN}${REASON}`,async data=>{const fields=data.getAll('fields');if(!fields.length)throw new Error('초기화할 항목을 선택해 주세요.');await rpc('operator_action',{p_action:'profile_reset',p_payload:{id:u.id,fields,reason:data.get('reason')},p_request:request});await finished('프로필을 초기화했어요.');},{label:'초기화하기',danger:true});}
  function composeView(u=null,draft={}){
    const request=crypto.randomUUID();
    form('알림 작성',`${u?`<p>받는 사람: <strong>${esc(u.display_name)}</strong></p>`:'<p>받는 사람: <strong>모든 사용자</strong></p><p class="muted">한 사람에게 보내려면 사용자에서 이름을 찾아 알림 보내기를 눌러 주세요.</p>'}<label>제목<input name="title" maxlength="160" required value="${esc(draft.title)}"></label><label>내용<textarea name="body" maxlength="5000" required>${esc(draft.body)}</textarea></label>`,async data=>{
      const title=data.get('title').trim(),body=data.get('body').trim();if(!title||!body)throw new Error('제목과 내용을 입력해 주세요.');
      stack[stack.length-1]=()=>composeView(u,{title,body});
      push(()=>form('보내기 전 확인',`<p>받는 사람: <strong>${u?esc(u.display_name):'모든 사용자'}</strong></p><div class="text"><strong>${esc(title)}</strong>\n\n${esc(body)}</div>`,async()=>{await rpc('operator_action',{p_action:'message',p_payload:{audience:u?'one':'all',id:u?.id||null,title,body,reason:u?'개인 알림':'전체 공지'},p_request:request});await finished('알림을 보냈어요.');},{label:u?'보내기':'모든 사용자에게 보내기'}));
    },{label:'다음'});
  }

  // ---- 이메일: 자동으로 보내지 않는다. 내용을 만들어 주고 운영자가 직접 보낸다. ----
  const mailBox=(mail,to)=>`<label>받는 사람<input readonly value="${esc(to)}"></label><label>제목<input readonly value="${esc(mail.subject)}"></label><label>내용<textarea readonly rows="12" id="mailText">${esc(mail.body)}</textarea></label><div class="actions"><a class="button-link" href="mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}">메일 앱 열기</a><button type="button" id="mailCopy">내용 복사</button></div>`;
  function bindCopy(){$('#mailCopy').onclick=()=>busy($('#mailCopy'),async()=>{await navigator.clipboard.writeText($('#mailText').value);dialogNotice('내용을 복사했어요.',true);});}

  // ---- 계정 정지·해제·삭제 ----
  const ACCOUNT={ban:['계정 정지','로그인과 앱 이용을 막아요. 기록은 삭제하지 않아요.','정지하기'],unban:['계정 정지 해제','다시 로그인할 수 있어요. 광장 이용 제한은 따로 해제해야 해요.','해제하기'],delete:['계정 삭제','계정과 기록, 사진과 파일을 모두 삭제해요. 복구할 수 없어요.','계정 삭제']};
  function accountView(id,kind){
    const view=stack.at(-1),[title,description,label]=ACCOUNT[kind];page(title,'<p class="empty">불러오는 중이에요.</p>');
    findOne('users',id).then(user=>{
      if(!still(view))return;if(!user)throw new Error('탈퇴했거나 찾을 수 없는 사용자예요.');
      form(title,`<div><strong>${esc(user.display_name)}</strong><p class="muted">${esc(user.guest?'게스트':user.email||'이메일 없음')}</p></div><p${kind==='delete'?' class="danger-text"':''}>${description}</p>${kind==='ban'?'<label>기간<select name="action"><option value="ban">7일</option><option value="permanent_ban">해제할 때까지</option></select></label>':''}${REASON}${kind==='delete'?'<label>확인을 위해 "삭제"를 입력해 주세요<input name="word" required autocomplete="off"></label>':''}<label class="check"><input type="checkbox" required>대상과 내용을 확인했어요.</label>`,async data=>{
        if(kind==='delete'&&data.get('word').trim()!=='삭제')throw new Error('"삭제"를 입력해 주세요.');
        const action=data.get('action')||kind,reason=data.get('reason');
        await invoke({action,id,reason,confirmation:id});
        if(!user.email||kind==='unban')return finished(`${title}를 완료했어요.`);
        await load();stack=[];push(()=>{page('이메일로 알리기',`<p>${title}를 완료했어요. 이 사용자는 앱 알림함을 볼 수 없어요. 이유와 이의 제기 방법을 이메일로 보내 주세요.</p>${mailBox(D.accountMail(user.display_name,action,reason),user.email)}`);bindCopy();});
      },{label,danger:kind!=='unban'});
    }).catch(e=>{if(still(view)){page(title,'');dialogNotice(explain(e));}});
  }

  // ---- 보호자 동의: 가입 번호는 만들 때 한 번만 보이고 서버에는 해시만 남는다. ----
  async function guardianAction(r,action,extra={}){const out=await rpc('operator_guardian_action',{p_id:r.id,p_action:action,...extra});await load();return out;}
  function showCode(r,code){stack=[];push(()=>{page('가입 번호 보내기',`<p>이 번호는 지금만 볼 수 있어요. 보호자에게 바로 보내 주세요.</p><p class="code">${esc(code)}</p>${mailBox(D.codeMail(r,code),r.guardian_email)}`);bindCopy();});}
  function guardianView(r){
    page('보호자 동의 요청',`<div class="pills">${pill(r.title_state,r.state==='new'?'red':'green')}</div>${info([['보호자',r.guardian_name],['이메일',r.guardian_email],['요청한 날',date(r.created_at)],r.sent_at&&['보낸 날',date(r.sent_at)],r.replied_on&&['답장 받은 날',r.replied_on],typeof r.sensitive_agreed==='boolean'&&['민감정보',r.sensitive_agreed?'동의함':'동의하지 않음'],r.code_expires_at&&['번호 만료',date(r.code_expires_at)]])}${r.reply?`<p class="actions-title">보호자의 답장</p><div class="text">${esc(r.reply)}</div>`:''}${r.state==='new'?mailBox(D.askMail(r),r.guardian_email):''}`);
    if(r.state==='new')bindCopy();
    buttons('',[r.state==='new'&&['이메일을 보냈어요',async()=>{await guardianAction(r,'sent');await finished('이메일을 보낸 것으로 표시했어요.');},'primary'],r.state==='sent'&&['답장 확인하기',()=>push(()=>guardianReply(r)),'primary'],r.state==='approved'&&['가입 번호 새로 만들기',async()=>showCode(r,(await guardianAction(r,'code')).code),'primary'],r.state!=='done'&&['요청 삭제',()=>push(()=>form('보호자 동의 요청 삭제',`<p>${esc(r.guardian_name)} (${esc(r.guardian_email)})</p><p class="danger-text">보호자의 이름과 이메일을 삭제해요. 복구할 수 없어요.</p>`,async()=>{await guardianAction(r,'delete');await finished('요청을 삭제했어요.');},{label:'삭제하기',danger:true})),'danger wide']]);
  }
  function guardianReply(r){form('보호자 답장 확인',`<p>${esc(r.guardian_email)} 주소에서 온 답장인지 확인해 주세요.</p><label>답장 받은 날짜<input type="date" name="day" required></label><label>답장 내용<textarea name="reply" minlength="2" maxlength="5000" required placeholder="받은 답장을 그대로 붙여 넣어 주세요"></textarea></label><label>민감정보 저장(동의 2)<select name="sensitive" required><option value="">선택</option><option value="no">동의하지 않음 또는 답하지 않음</option><option value="yes">동의함</option></select></label><label class="check"><input type="checkbox" required>동의 1에 동의한다고 적혀 있어요.</label>`,async data=>showCode(r,(await guardianAction(r,'approve',{p_reply:data.get('reply'),p_replied_on:data.get('day'),p_sensitive:data.get('sensitive')==='yes'})).code));}

  checkAccess().catch(e=>{console.error(e);notice(explain(e),true);});
})();
