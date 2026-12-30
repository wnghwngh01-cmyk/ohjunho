'use strict';
/*
 * Supabase data gateway for the signed-in app.
 * UI modules call LabDB instead of querying tables directly so ownership filters,
 * validation and user-facing error messages stay in one place.
 */
(function(){
  const cfg=window.LAB_CONFIG;
  if(!window.supabase||!window.supabase.createClient){
    const dateKey=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const today=()=>dateKey(new Date());
    const monthKey=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    window.LabDB={initError:'앱을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.',today,dateKey,monthKey,user:()=>null};
    return;
  }
  const client=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  let currentUser=null;
  const dateKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const today=()=>dateKey(new Date());
  const monthKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
  // Server messages are written in the formal style; show them in the app's own style (docs/WRITING_STYLE.md).
  const plainStyle=text=>String(text||'').replace(/않습니다/g,'않아요').replace(/아닙니다/g,'아니에요').replace(/됩니다/g,'돼요').replace(/합니다/g,'해요').replace(/([가-힣])입니다/g,(_,c)=>c+((c.charCodeAt(0)-0xAC00)%28?'이에요':'예요')).replace(/([가-힣])습니다/g,'$1어요').replace(/하세요/g,'해 주세요');
  const fail=(error,context='요청')=>{if(error){if(/니다|하세요/.test(error.message||''))try{error.message=plainStyle(error.message)}catch{}const e=new Error(`${context}: ${error.message||error}`);e.cause=error;throw e}};
  const user=()=>{if(!currentUser)throw new Error('로그인이 필요해요.');return currentUser};
  const uid=()=>user().id;
  const parseTags=v=>Array.isArray(v)?v:String(v||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,20);
  const slugify=v=>String(v||'').toLowerCase().trim().replace(/[^a-z0-9-]+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'').slice(0,40);
  const charCount=v=>[...String(v??'')].length;
  const limitedName=(value,max,label)=>{const text=String(value??'').trim();if(!text)throw new Error(`${label}을 입력해 주세요.`);if(charCount(text)>max)throw new Error(`${label}은 ${max}자 이하로 입력해 주세요.`);return text};
  const initialName=value=>[...String(value||'사용자').trim()].slice(0,8).join('')||'사용자';

  async function getSession(){const {data,error}=await client.auth.getSession();fail(error,'세션 확인');currentUser=data.session?.user||null;return data.session||null}
  function onAuthChange(cb){return client.auth.onAuthStateChange((_event,session)=>{currentUser=session?.user||null;cb&&cb(session)})}
  async function signIn(email,password){const {data,error}=await client.auth.signInWithPassword({email,password});fail(error,'로그인');currentUser=data.user;return data}
  async function signUp(email,password,displayName,acceptedTerms=false){const name=limitedName(displayName,8,'이름');const {data,error}=await client.auth.signUp({email,password,options:{data:{display_name:name,terms_accepted:acceptedTerms?'true':'false',terms_version:acceptedTerms?'2026-09-09':''}}});fail(error,'회원가입');currentUser=data.user||null;return data}
  async function beginSignup(email,displayName){const name=limitedName(displayName,8,'이름'),bytes=crypto.getRandomValues(new Uint8Array(24)),temporaryPassword=`Haru!${Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')}`;const {data,error}=await client.auth.signUp({email,password:temporaryPassword,options:{data:{display_name:name,signup_complete:false}}});fail(error,'인증 이메일 전송');if(data?.user&&Array.isArray(data.user.identities)&&data.user.identities.length===0){const unavailable=new Error('이 이메일로 새 가입 인증을 시작할 수 없어요.');unavailable.code='signup_email_unavailable';throw unavailable}currentUser=data.user||null;return data}
  async function completeSignup(password,displayName){const name=limitedName(displayName,8,'이름');const {data,error}=await client.auth.updateUser({password,data:{display_name:name,signup_complete:true,terms_accepted:'true',terms_version:'2026-09-09'}});fail(error,'회원가입 완료');currentUser=data.user||currentUser;return data}
  async function signInGuest(){const {data,error}=await client.auth.signInAnonymously({options:{data:{display_name:'게스트',test_guest:true}}});fail(error,'게스트 로그인');currentUser=data.user||null;return data}
  async function verifySignupOtp(email,token){const {data,error}=await client.auth.verifyOtp({email,token,type:'email'});fail(error,'이메일 인증');currentUser=data.user||null;return data}
  async function resendSignupOtp(email){const {data,error}=await client.auth.resend({type:'signup',email});fail(error,'인증번호 재전송');return data}
  async function requestPasswordReset(email){
    // The Android app runs on https://localhost, which an email link cannot open.
    const base=window.Capacitor?.isNativePlatform?.()?cfg.APP_ORIGIN:location.href;
    const redirectTo=new URL('./reset-password.html',base).href;
    const {data,error}=await client.auth.resetPasswordForEmail(email,{redirectTo});
    fail(error,'비밀번호 재설정 메일 요청');return data;
  }
  async function signOut(){const {error}=await client.auth.signOut();fail(error,'로그아웃');currentUser=null}
  async function ensureProfile(){
    const u=user();
    let {data,error}=await client.from('profiles').select('*').eq('id',u.id).maybeSingle();
    fail(error,'프로필 불러오기');
    if(data)return data;
    const name=initialName(u.user_metadata?.display_name||u.email?.split('@')[0]||'사용자');
    const slug=`lab-${u.id.replaceAll('-','').slice(0,12)}`;
    ({data,error}=await client.from('profiles').insert({id:u.id,display_name:name,lab_name:name,slug}).select().single());
    fail(error,'프로필 만들기');return data;
  }
  async function updateProfile(patch){
    const allowed={};
    if(patch.display_name!==undefined)allowed.display_name=String(patch.display_name).trim();
    if(patch.lab_name!==undefined)allowed.lab_name=String(patch.lab_name).trim();
    if(patch.slug!==undefined){const s=slugify(patch.slug);if(s.length<3)throw new Error('공개 주소 ID는 영문 소문자·숫자·하이픈으로 3자 이상 입력해 주세요.');allowed.slug=s}
    if(patch.bio!==undefined)allowed.bio=String(patch.bio).slice(0,500);
    if(patch.avatar_path!==undefined){const path=patch.avatar_path===null?null:String(patch.avatar_path);if(path!==null&&!path.startsWith(`${uid()}/public/profile/`))throw new Error('올바르지 않은 프로필 사진 경로예요.');allowed.avatar_path=path}
    if(patch.avatar_frame_tier!==undefined)allowed.avatar_frame_tier=window.HaruAvatarFrame.safeTier(patch.avatar_frame_tier);
    if(patch.avatar_frame_color!==undefined)allowed.avatar_frame_color=window.HaruAvatarFrame.safeColor(patch.avatar_frame_color,allowed.avatar_frame_tier);
    if(patch.avatar_crown_color!==undefined)allowed.avatar_crown_color=window.HaruAvatarFrame.safeCrownColor(patch.avatar_crown_color)||null;
    if(patch.active_title!==undefined){const value=patch.active_title===null?null:String(patch.active_title);if(value!==null&&!window.HaruShelterUI.safeTitle(value))throw new Error('올바르지 않은 칭호예요.');allowed.active_title=value}
    if(patch.public_profile!==undefined)allowed.public_profile=!!patch.public_profile;
    if(patch.today_layout!==undefined)allowed.today_layout=window.HaruTodayLayout.normalize(patch.today_layout);
    const {data,error}=await client.from('profiles').update(allowed).eq('id',uid()).select().single();fail(error,'프로필 저장');return data;
  }

  async function completeOnboarding(displayName,labName){
    const name=limitedName(displayName,8,'이름'),lab=limitedName(labName,12,'공간 이름');
    const {data,error}=await client.from('profiles').update({display_name:name,lab_name:lab,onboarding_completed_at:new Date().toISOString()}).eq('id',uid()).select().single();
    fail(error,'하루 공간 만들기');return data;
  }

  async function acceptTerms(version='2026-09-09'){
    const {data,error}=await client.from('profiles').update({terms_version:String(version),terms_accepted_at:new Date().toISOString()}).eq('id',uid()).select().single();
    fail(error,'약관 동의 저장');return data;
  }

  // The server stamps the time (step44). The setting is only ever visible to its owner.
  async function setSensitiveConsent(agreed){const {data,error}=await client.from('profiles').update({sensitive_consent:!!agreed}).eq('id',uid()).select().single();fail(error,'민감정보 동의 저장');return data}

  async function getSupportStatus(){const {data,error}=await client.rpc('get_my_support_status');fail(error,'후원 혜택 불러오기');return data||{total_amount:0,certificate:null}}

  async function dashboard(day=today()){
    const d=new Date(`${day}T00:00:00`),mk=monthKey(d);
    const [goals,events,habits,checks,projects]=await Promise.all([
      client.from('goals').select('*').eq('user_id',uid()).or(`and(kind.eq.final,period_key.eq.),and(kind.eq.monthly,period_key.eq.${mk})`),
      client.from('events').select('*').eq('user_id',uid()).lte('start_date',day).gte('end_date',day).order('created_at').order('id'),
      client.from('habits').select('*').eq('user_id',uid()).eq('active',true).order('created_at'),
      client.from('habit_checks').select('*').eq('user_id',uid()).eq('day',day),
      client.from('projects').select('*').eq('user_id',uid()).eq('status','active').order('updated_at',{ascending:false}).limit(6)
    ]);
    [goals,events,habits,checks,projects].forEach((r,i)=>fail(r.error,['목표','일정','습관','체크','프로젝트'][i]));
    return {goals:goals.data||[],events:events.data||[],habits:habits.data||[],checks:checks.data||[],projects:projects.data||[]};
  }

  // The server caps one response (1000 rows by default), so long lists are read page by page. `build` needs a unique last sort key.
  const PAGE_ROWS=500;
  async function allRows(build,label){
    const rows=[];
    for(;;){const {data,error}=await build().range(rows.length,rows.length+PAGE_ROWS-1);fail(error,label);rows.push(...(data||[]));if((data||[]).length<PAGE_ROWS)return rows}
  }
  async function listRecords(){return allRows(()=>client.from('records').select('*,record_media(*)').eq('user_id',uid()).order('entry_date',{ascending:false}).order('created_at',{ascending:false}).order('id'),'기록 불러오기')}
  async function createRecord(payload){const row={user_id:uid(),category:payload.category||'생각',mood:String(payload.mood||'').slice(0,30),entry_date:payload.entry_date||today(),title:String(payload.title||'').slice(0,120),body:String(payload.body||'').slice(0,12000),tags:parseTags(payload.tags)};const {data,error}=await client.from('records').insert(row).select().single();fail(error,'기록 저장');return data}
  async function setRecordFavorite(id,on){const {data,error}=await client.from('records').update({favorite:!!on}).eq('id',id).eq('user_id',uid()).select('id,favorite').maybeSingle();fail(error,'즐겨찾기 저장');return data}
  async function updateRecord(id,payload){const row={category:payload.category||'생각',mood:String(payload.mood||'').slice(0,30),entry_date:payload.entry_date||today(),title:String(payload.title||'').slice(0,120),body:String(payload.body||'').slice(0,12000),tags:parseTags(payload.tags)};const {data,error}=await client.from('records').update(row).eq('id',id).eq('user_id',uid()).select().single();fail(error,'기록 수정');return data}
  async function deleteRecord(id){const {error}=await client.from('records').delete().eq('id',id).eq('user_id',uid());fail(error,'기록 삭제')}
  async function addRecordMedia(row){const {data,error}=await client.from('record_media').insert({...row,user_id:uid()}).select().single();fail(error,'사진 정보 저장');return data}
  async function removeRecordMedia(id){const {data,error}=await client.from('record_media').delete().eq('id',id).eq('user_id',uid()).select().maybeSingle();fail(error,'사진 삭제');return data}
  async function reorderRecordMedia(recordId,orderedIds){const rows=(orderedIds||[]).map((id,index)=>({id,sort_order:index}));for(const row of rows){const {error}=await client.from('record_media').update({sort_order:row.sort_order}).eq('id',row.id).eq('record_id',recordId).eq('user_id',uid());fail(error,'사진 순서 저장')}return rows}

  async function listEventsForMonth(start,end){return allRows(()=>client.from('events').select('*').eq('user_id',uid()).lte('start_date',end).gte('end_date',start).order('start_date').order('created_at').order('id'),'일정 불러오기')}
  const eventColor=value=>['forest','sage','blue','amber','rose','violet'].includes(value)?value:'forest';
  async function addEvent(name,startDate,endDate,important=false,colorKey='forest'){const clean=String(name||'').trim().slice(0,300);if(!clean)throw new Error('일정 내용을 입력해 주세요.');const end=endDate||startDate;if(!startDate||!end||end<startDate)throw new Error('일정 날짜 범위를 확인해 주세요.');const {data,error}=await client.from('events').insert({user_id:uid(),name:clean,start_date:startDate,end_date:end,important:!!important,color_key:eventColor(colorKey)}).select().single();fail(error,'일정 추가');return data}
  async function updateEvent(id,name,startDate,endDate,important=false,colorKey='forest'){const clean=String(name||'').trim().slice(0,300);const end=endDate||startDate;if(!clean)throw new Error('일정 내용을 입력해 주세요.');if(!startDate||!end||end<startDate)throw new Error('일정 날짜 범위를 확인해 주세요.');const {data,error}=await client.from('events').update({name:clean,start_date:startDate,end_date:end,important:!!important,color_key:eventColor(colorKey)}).eq('id',id).eq('user_id',uid()).select().single();fail(error,'일정 수정');return data}
  async function listImportantEvents(start,end){let query=client.from('events').select('*').eq('user_id',uid()).eq('important',true).eq('done',false).gte('start_date',start).order('start_date');if(end)query=query.lte('start_date',end);const {data,error}=await query;fail(error,'중요 일정 불러오기');return data||[]}
  async function toggleEvent(id,done){const {data,error}=await client.from('events').update({done:!!done}).eq('id',id).eq('user_id',uid()).select().single();fail(error,'일정 변경');return data}
  async function deleteEvent(id){const {error}=await client.from('events').delete().eq('id',id).eq('user_id',uid());fail(error,'일정 삭제')}

  async function listTodos(day=today()){const {data,error}=await client.from('daily_todos').select('*').eq('user_id',uid()).eq('todo_date',day).order('created_at');fail(error,'오늘 할 일 불러오기');return data||[]}
  async function addTodo(title,day=today()){const clean=String(title||'').trim().slice(0,120);if(!clean)throw new Error('오늘 할 일을 입력해 주세요.');const {data,error}=await client.from('daily_todos').insert({user_id:uid(),todo_date:day,title:clean}).select().single();fail(error,'오늘 할 일 추가');return data}
  async function toggleTodo(id,completed){const {data,error}=await client.from('daily_todos').update({completed:!!completed,updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',uid()).select().single();fail(error,'오늘 할 일 변경');return data}
  async function moveTodo(id,day){const {data,error}=await client.from('daily_todos').update({todo_date:day,completed:false,updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',uid()).select().single();fail(error,'오늘 할 일 이동');return data}
  async function deleteTodo(id){const {error}=await client.from('daily_todos').delete().eq('id',id).eq('user_id',uid());fail(error,'오늘 할 일 삭제')}

  async function listHabits(){const {data,error}=await client.from('habits').select('*').eq('user_id',uid()).eq('active',true).order('created_at');fail(error,'습관 불러오기');return data||[]}
  async function addHabit(name,schedule={type:'daily'}){const clean=String(name||'').trim().slice(0,120);if(!clean)throw new Error('습관 이름을 입력해 주세요.');const {data,error}=await client.from('habits').insert({user_id:uid(),name:clean,schedule,active:true}).select().single();fail(error,'체크리스트 추가');return data}
  async function updateHabit(id,name,schedule){const clean=String(name||'').trim().slice(0,120);if(!clean)throw new Error('습관 이름을 입력해 주세요.');const {data,error}=await client.from('habits').update({name:clean,schedule}).eq('id',id).eq('user_id',uid()).select().single();fail(error,'체크리스트 수정');return data}
  async function deleteHabit(id){const {error}=await client.from('habits').delete().eq('id',id).eq('user_id',uid());fail(error,'체크리스트 삭제')}
  async function checksForRange(start,end){const {data,error}=await client.from('habit_checks').select('*').eq('user_id',uid()).gte('day',start).lte('day',end);fail(error,'체크 기록 불러오기');return data||[]}
  async function setHabitCheck(habitId,day,completed){const {data,error}=await client.from('habit_checks').upsert({user_id:uid(),habit_id:habitId,day,completed:!!completed},{onConflict:'habit_id,day'}).select().single();fail(error,'체크 저장');return data}

  // The final goal plus every month's goal; earlier months are shown read-only.
  async function loadGoals(){const {data,error}=await client.from('goals').select('*').eq('user_id',uid()).in('kind',['final','monthly']).order('period_key',{ascending:false});fail(error,'목표 불러오기');return data||[]}
  // One goal at a time, so saving one never rewrites the other.
  async function saveGoal({kind,period='',title,note='',deadline=''}){
    if(!['final','monthly'].includes(kind)||(kind==='monthly'&&!/^\d{4}-\d{2}$/.test(period)))throw new Error('목표 종류를 확인해 주세요.');
    const clean=String(title||'').trim();if(!clean)throw new Error('목표를 입력해 주세요.');
    const row={user_id:uid(),kind,period_key:kind==='final'?'':period,title:clean,note:String(note||'').trim(),deadline:kind==='final'?(deadline||null):null};
    const {data,error}=await client.from('goals').upsert(row,{onConflict:'user_id,kind,period_key'}).select().single();fail(error,'목표 저장');return data;
  }
  async function deleteGoal(id){const {error}=await client.from('goals').delete().eq('id',id).eq('user_id',uid());fail(error,'목표 삭제')}

  async function listProjects(){const {data,error}=await client.from('projects').select('*').eq('user_id',uid()).order('updated_at',{ascending:false});fail(error,'프로젝트 불러오기');return data||[]}
  async function addProject(payload){const title=String(payload.title||'').trim().slice(0,120);if(!title)throw new Error('프로젝트 이름을 입력해 주세요.');const progress=Math.max(0,Math.min(100,Number(payload.progress)||0));const {data,error}=await client.from('projects').insert({user_id:uid(),title,summary:String(payload.summary||'').slice(0,1200),status:payload.status||'active',progress}).select().single();fail(error,'프로젝트 만들기');return data}
  async function updateProject(id,patch){const allowed={};['title','summary','status','role','period','project_type','contribution','problem','process','result','learning'].forEach(k=>{if(patch[k]!==undefined)allowed[k]=patch[k]});if(patch.progress!==undefined)allowed.progress=Math.max(0,Math.min(100,Number(patch.progress)||0));if(patch.skills!==undefined)allowed.skills=parseTags(patch.skills);const {data,error}=await client.from('projects').update(allowed).eq('id',id).eq('user_id',uid()).select().single();fail(error,'프로젝트 저장');return data}
  async function deleteProject(id){const {error}=await client.from('projects').delete().eq('id',id).eq('user_id',uid());fail(error,'프로젝트 삭제')}
  async function listProjectFiles(projectId){const {data,error}=await client.from('project_files').select('*').eq('project_id',projectId).eq('user_id',uid()).order('created_at',{ascending:false});fail(error,'프로젝트 과정 파일 불러오기');return data||[]}
  async function addProjectFile(payload){const {data,error}=await client.from('project_files').insert({project_id:payload.project_id,user_id:uid(),storage_path:payload.storage_path,original_name:String(payload.original_name||'').slice(0,255),mime_type:payload.mime_type||null,size_bytes:payload.size_bytes||null}).select().single();fail(error,'프로젝트 과정 파일 저장');return data}
  async function deleteProjectFile(id){const {data,error}=await client.from('project_files').delete().eq('id',id).eq('user_id',uid()).select().maybeSingle();fail(error,'프로젝트 과정 파일 삭제');return data}

  async function listIdeas(){return allRows(()=>client.from('ideas').select('*,idea_media(*)').eq('user_id',uid()).order('updated_at',{ascending:false}).order('id'),'아이디어 불러오기')}
  async function addIdea(payload){const title=String(payload.title||'').trim().slice(0,120);if(!title)throw new Error('아이디어 제목을 입력해 주세요.');const body=String(payload.body||'').slice(0,5000),next=String(payload.next_step||'').slice(0,1000);const {data,error}=await client.from('ideas').insert({user_id:uid(),title,body,next_step:next,status:(body||next)?'developing':'idea'}).select().single();fail(error,'아이디어 저장');return data}
  async function addIdeaMedia(row){const {data,error}=await client.from('idea_media').insert({...row,user_id:uid()}).select().single();fail(error,'아이디어 사진 정보 저장');return data}
  async function removeIdeaMedia(id){const {error}=await client.from('idea_media').delete().eq('id',id).eq('user_id',uid());fail(error,'아이디어 사진 정보 삭제')}
  async function updateIdea(id,payload){const title=String(payload.title||'').trim().slice(0,120);if(!title)throw new Error('아이디어 제목을 입력해 주세요.');const body=String(payload.body||'').slice(0,5000);const {data,error}=await client.from('ideas').update({title,body,updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',uid()).select('*,idea_media(*)').maybeSingle();fail(error,'아이디어 수정');if(!data)throw new Error('수정할 아이디어를 찾지 못했어요.');return data}
  async function deleteIdea(id){const {error}=await client.from('ideas').delete().eq('id',id).eq('user_id',uid());fail(error,'아이디어 삭제')}
  async function convertIdea(id){
    const {data:idea,error:e1}=await client.from('ideas').select('*').eq('id',id).eq('user_id',uid()).single();fail(e1,'아이디어 확인');
    if(idea.project_id)return idea.project_id;
    const {data:project,error:e2}=await client.from('projects').insert({user_id:uid(),title:idea.title,summary:idea.body||'아이디어에서 시작한 프로젝트',problem:idea.body||'',process:idea.next_step?`아이디어 단계의 다음 행동: ${idea.next_step}`:'',status:'active'}).select().single();fail(e2,'프로젝트 전환');
    const {error:e3}=await client.from('ideas').update({status:'converted',project_id:project.id}).eq('id',id).eq('user_id',uid());fail(e3,'아이디어 연결');return project.id;
  }

  async function listWorks(){const {data,error}=await client.from('works').select('*').eq('user_id',uid()).order('created_at',{ascending:false});fail(error,'작업물 불러오기');return data||[]}
  async function addWork(payload){const title=String(payload.title||'').trim().slice(0,120);if(!title)throw new Error('작업물 제목을 입력해 주세요.');const {data,error}=await client.from('works').insert({user_id:uid(),category:payload.category||'기타',title,description:String(payload.description||'').slice(0,1500),link:String(payload.link||'').slice(0,2000),file_path:payload.file_path||null,file_name:payload.file_name||null,file_size:payload.file_size??null,file_type:payload.file_type||null}).select().single();fail(error,'작업물 저장');return data}
  async function deleteWork(id){const {data,error}=await client.from('works').delete().eq('id',id).eq('user_id',uid()).select().maybeSingle();fail(error,'작업물 삭제');return data}
  async function updateWork(id,payload){const title=String(payload.title||'').trim().slice(0,120);if(!title)throw new Error('작업물 제목을 입력해 주세요.');const {data,error}=await client.from('works').update({category:payload.category||'기타',title,description:String(payload.description||'').slice(0,1500),link:String(payload.link||'').slice(0,2000)}).eq('id',id).eq('user_id',uid()).select().single();fail(error,'작업물 수정');return data}

  async function listRecurring(){const {data,error}=await client.from('finance_recurring_rules').select('*').eq('user_id',uid()).order('updated_at',{ascending:false});fail(error,'정기 거래 불러오기');return data||[]}
  async function previewRecurring(id,fields){const {data,error}=await client.rpc('preview_recurring_finance',{p_id:id,p_fields:fields});fail(error,'예정일 확인');return data}
  async function saveRecurring(id,fields,revision){const {data,error}=await client.rpc('save_recurring_finance',{p_id:id,p_fields:fields,p_revision:revision});fail(error,'정기 거래 저장');return data}
  async function setRecurringStatus(id,action,revision){const {data,error}=await client.rpc('set_recurring_finance_status',{p_id:id,p_action:action,p_revision:revision});fail(error,'정기 거래 상태 변경');return data}
  async function getMonthBudget(month){const {data,error}=await client.rpc('get_month_budget',{p_month:month+'-01'});fail(error,'월 예산 불러오기');if(!data||!data.items)throw new Error('예산 응답을 확인할 수 없어요.');return data}
  async function saveMonthBudget(month,items,revision){const {data,error}=await client.rpc('save_month_budget',{p_month:month+'-01',p_items:items,p_revision:revision});fail(error,'월 예산 저장');if(!data||data.status!=='saved')throw new Error('예산 저장 결과를 확인할 수 없어요.');return data}
  async function listFinance(){return allRows(()=>client.from('finance_transactions').select('*').eq('user_id',uid()).order('tx_date',{ascending:false}).order('created_at',{ascending:false}).order('id'),'가계부 불러오기')}
  async function addFinance(payload){const category=String(payload.category||'기타').trim().slice(0,80)||'기타',title=(String(payload.title||'').trim()||category).slice(0,120),amount=Number(payload.amount);if(!['expense','income'].includes(payload.tx_type))throw new Error('가계부 종류가 올바르지 않아요.');if(!Number.isFinite(amount)||amount<0)throw new Error('금액을 확인해 주세요.');const {data,error}=await client.from('finance_transactions').insert({user_id:uid(),tx_type:payload.tx_type,amount,title,category,tx_date:payload.tx_date||today()}).select().single();fail(error,'가계부 저장');return data}
  async function deleteFinance(id){const {error}=await client.from('finance_transactions').delete().eq('id',id).eq('user_id',uid());fail(error,'가계부 삭제')}
  async function updateFinance(id,payload){const title=String(payload.title||'').trim().slice(0,120),amount=Number(payload.amount);if(!title||!Number.isFinite(amount)||amount<0)throw new Error('가계부 내용을 확인해 주세요.');const {data,error}=await client.from('finance_transactions').update({tx_type:payload.tx_type,amount,title,category:String(payload.category||'기타').slice(0,80),tx_date:payload.tx_date||today()}).eq('id',id).eq('user_id',uid()).select().single();fail(error,'가계부 수정');return data}

  async function listWorkout(){
    const [sections,exercises,sets]=await Promise.all([
      client.from('workout_sections').select('*').eq('user_id',uid()).order('sort_order').order('created_at'),
      client.from('workout_exercises').select('*').eq('user_id',uid()).order('sort_order').order('created_at'),
      client.from('workout_sets').select('*').eq('user_id',uid()).order('set_number')
    ]);fail(sections.error,'운동 부위 불러오기');fail(exercises.error,'운동 목록 불러오기');fail(sets.error,'세트 불러오기');
    return (sections.data||[]).map(section=>({...section,exercises:(exercises.data||[]).filter(ex=>ex.section_id===section.id).map(ex=>({...ex,sets:(sets.data||[]).filter(set=>set.exercise_id===ex.id)}))}));
  }
  async function addWorkoutSection(name){const value=String(name||'').trim().slice(0,60);if(!value)throw new Error('부위 이름을 입력해 주세요.');const {data,error}=await client.from('workout_sections').insert({user_id:uid(),name:value}).select().single();fail(error,'운동 부위 추가');return data}
  async function deleteWorkoutSection(id){const {error}=await client.from('workout_sections').delete().eq('id',id).eq('user_id',uid());fail(error,'운동 부위 삭제')}
  async function addWorkoutExercise(sectionId,name){const value=String(name||'').trim().slice(0,80);if(!value)throw new Error('운동 이름을 입력해 주세요.');const {data,error}=await client.from('workout_exercises').insert({user_id:uid(),section_id:sectionId,name:value}).select().single();fail(error,'운동 추가');return data}
  async function deleteWorkoutExercise(id){const {error}=await client.from('workout_exercises').delete().eq('id',id).eq('user_id',uid());fail(error,'운동 삭제')}
  async function saveWorkoutExercise(id,name,memo,sets){const clean=(sets||[]).map(row=>({weight:Number(row.weight)||0,reps:Number(row.reps)||0}));const {data,error}=await client.rpc('save_workout_exercise',{p_exercise:id,p_name:name,p_memo:memo||'',p_sets:clean});fail(error,'운동 기록 저장');return data}
  async function workoutHistory(id){const {data,error}=await client.from('workout_snapshots').select('id,sets,memo,created_at').eq('user_id',uid()).eq('exercise_id',id).order('created_at',{ascending:false}).limit(10);fail(error,'이전 기록 불러오기');return data||[]}
  async function listProtein(day){const {data,error}=await client.from('protein_logs').select('*').eq('user_id',uid()).eq('log_date',day).order('created_at',{ascending:false});fail(error,'단백질 기록 불러오기');return data||[]}
  async function addProtein(day,label,grams){const amount=Number(grams),title=String(label||'').trim().slice(0,80);if(!Number.isFinite(amount)||amount<=0||amount>9999.9)throw new Error('단백질 함량을 확인해 주세요.');const {data,error}=await client.from('protein_logs').insert({user_id:uid(),log_date:day,label:title,grams:amount}).select().single();fail(error,'단백질 기록 저장');return data}
  async function deleteProtein(id){const {error}=await client.from('protein_logs').delete().eq('id',id).eq('user_id',uid());fail(error,'단백질 기록 삭제')}

  async function getSource(type,id){if(!['record','diary','book'].includes(type))throw new Error('공유할 수 없는 항목이에요.');const {data,error}=await client.from('records').select('*,record_media(*)').eq('id',id).eq('user_id',uid()).single();fail(error,'공유 원본 불러오기');const expected=type==='diary'?'일상':type==='book'?'독서':null;if(expected&&data.category!==expected)throw new Error('공유 종류와 원본이 일치하지 않아요.');if(type==='record'&&['일상','독서'].includes(data.category))throw new Error('이 항목은 해당 전용 화면에서 공유해 주세요.');return data}
  async function upsertPublication(payload){
    const {data,error}=await client.rpc('share_record_to_square',{p_source:payload.source_id,p_kind:payload.source_type,p_title:payload.title,p_body:payload.body||'',p_meta:payload.meta||{},p_cover_path:payload.cover_path||null});fail(error,'광장 공유');return data;
  }
  async function getPublicationForSource(type,id){const {data,error}=await client.from('publications').select('*').eq('user_id',uid()).eq('source_type',type).eq('source_id',id).maybeSingle();fail(error,'공유 상태 확인');return data}
  async function listOwnPublications(){const {data,error}=await client.from('publications').select('*').eq('user_id',uid());fail(error,'공유 목록 확인');return data||[]}
  async function addCommunityPost(body){const text=String(body||'').trim().slice(0,6000);if(!text)throw new Error('글 내용을 입력해 주세요.');const {data,error}=await client.rpc('add_community_post',{p_body:text});fail(error,'자유글 등록');return data}
  async function unpublish(type,id){const {data,error}=await client.from('publications').delete().eq('user_id',uid()).eq('source_type',type).eq('source_id',id).select();fail(error,'공유 취소');return data?.[0]||null}
  async function attachAvatarFrames(rows){
    if(!rows?.length)return rows||[];
    const ids=[...new Set(rows.map(row=>row.user_id).filter(Boolean))];
    const {data,error}=await client.rpc('get_avatar_frames_v2',{p_ids:ids});fail(error,'프로필 테두리 불러오기');
    const frames=new Map((data||[]).map(row=>[row.id,row]));
    return rows.map(row=>({...row,avatar_frame_tier:frames.get(row.user_id)?.avatar_frame_tier||'none',avatar_frame_color:frames.get(row.user_id)?.avatar_frame_color||'sage',avatar_crown_color:frames.get(row.user_id)?.avatar_crown_color||null,active_title:frames.get(row.user_id)?.active_title||null}));
  }
  async function shelterLeaderboard(){const {data,error}=await client.rpc('get_shelter_leaderboard');fail(error,'쉼터 순위 불러오기');return data||{top10:[],total_players:0,my_rank:null,my_best_ms:null,my_play_count:0,available_titles:[]}}
  async function recordShelter(elapsedMs){const value=Math.round(Number(elapsedMs));if(!Number.isFinite(value)||value<3000||value>600000)throw new Error('게임 기록 범위를 확인해 주세요.');const {data,error}=await client.rpc('record_shelter_1to25',{p_elapsed_ms:value});fail(error,'쉼터 기록 저장');return data}
  async function getForgeState(){const {data,error}=await client.rpc('get_forge_state');fail(error,'대장간 불러오기');return data}
  async function drawForgeSword(){const {data,error}=await client.rpc('draw_forge_sword');fail(error,'새 고철검 꺼내기');return data}
  async function attemptForge(options={}){const grade=['normal','good','perfect'].includes(options.bellowsGrade)?options.bellowsGrade:'normal';const roll=Number.isFinite(Number(options.testRoll))?Number(options.testRoll):null;const {data,error}=await client.rpc('attempt_forge',{p_use_whetstone:!!options.useWhetstone,p_use_shield:!!options.useShield,p_bellows_grade:grade,p_test_roll:roll});fail(error,'검 강화');return data}
  async function updateForgePreferences(customName,shareEvents,soundEnabled=true){const name=String(customName||'').trim();if([...name].length>12)throw new Error('검 이름은 12자 이하로 입력해 주세요.');const {data,error}=await client.rpc('update_forge_preferences',{p_custom_name:name||null,p_share_events:!!shareEvents,p_sound_enabled:!!soundEnabled});fail(error,'대장간 설정 저장');return data}
  async function claimForgeTutorial(){const {data,error}=await client.rpc('claim_forge_tutorial');fail(error,'대장간 튜토리얼 보상');return data}
  async function claimForgeDailySupply(){const {data,error}=await client.rpc('claim_forge_daily_supply');fail(error,'대장간 일일 보급');return data}
  async function buyForgeItem(itemKey){const key=String(itemKey||'').trim();if(!key)throw new Error('구매할 상품을 확인해 주세요.');const {data,error}=await client.rpc('buy_forge_item',{p_item_key:key});fail(error,'대장간 상점 구매');return data}
  async function sellForgeSword(){const {data,error}=await client.rpc('sell_forge_sword');fail(error,'검 판매');return data}
  async function registerForgeHall(customName){const name=String(customName||'').trim();if(!name||[...name].length>12)throw new Error('검 이름은 1~12자로 입력해 주세요.');const {data,error}=await client.rpc('register_forge_hall',{p_custom_name:name});fail(error,'명예의 전당 등록');return data}
  async function publishForgeShowcase(){const {data,error}=await client.rpc('publish_forge_showcase');fail(error,'검 자랑 게시');return data}
  async function publishForgeObituary(graveId){const id=Number(graveId);if(!Number.isInteger(id)||id<1)throw new Error('부고 기록을 확인해 주세요.');const {data,error}=await client.rpc('publish_forge_obituary',{p_grave_id:id});fail(error,'부고 게시');return data}
  async function feed(mode='discover',category='all'){const {data,error}=await client.rpc('get_publication_feed_v2',{p_mode:mode,p_category:category,p_limit:50});fail(error,'광장 불러오기');return attachAvatarFrames(data||[])}
  async function toggleFollow(target,currently){if(currently){const {error}=await client.from('follows').delete().eq('follower_id',uid()).eq('following_id',target);fail(error,'팔로우 취소');return false}else{const {error}=await client.from('follows').insert({follower_id:uid(),following_id:target});fail(error,'팔로우');return true}}
  async function toggleLike(pubId,currently){if(currently){const {error}=await client.from('publication_likes').delete().eq('publication_id',pubId).eq('user_id',uid());fail(error,'좋아요 취소');return false}else{const {error}=await client.from('publication_likes').insert({publication_id:pubId,user_id:uid()});fail(error,'좋아요');return true}}
  async function comments(pubId){const {data,error}=await client.rpc('get_publication_comments_v2',{p_publication:pubId});fail(error,'댓글 불러오기');return attachAvatarFrames(data||[])}
  async function addComment(pubId,body,parentId=null){const text=String(body||'').trim().slice(0,2000);if(!text)throw new Error('댓글 내용을 입력해 주세요.');const {error}=await client.rpc('add_publication_comment',{p_publication:pubId,p_body:text,p_parent:parentId});fail(error,'댓글 등록')}
  async function deleteComment(id){const {error}=await client.from('publication_comments').delete().eq('id',id);fail(error,'피드백 삭제')}
  async function blockUser(targetUserId){const target=String(targetUserId||'');if(!target||target===uid())throw new Error('차단할 수 없는 사용자예요.');const {error}=await client.from('blocks').insert({blocker_id:uid(),blocked_id:target});if(error&&error.code!=='23505')fail(error,'사용자 차단');return true}
  async function unblockUser(targetUserId){const {error}=await client.from('blocks').delete().eq('blocker_id',uid()).eq('blocked_id',targetUserId);fail(error,'차단 해제');return true}
  async function blockedUsers(){const {data,error}=await client.rpc('get_blocked_users');fail(error,'차단 목록 불러오기');return data||[]}
  async function reportContent(payload){
    const row={reporter_id:uid(),target_type:payload.target_type,target_id:payload.target_id||null,target_user_id:payload.target_user_id||null,reason:payload.reason||'other',details:String(payload.details||'').slice(0,3000)};
    const {error}=await client.from('content_reports').insert(row);fail(error,'신고 접수');
  }

  async function features(){const {data,error}=await client.rpc('get_feature_feed',{p_limit:100});fail(error,'개선 제안 불러오기');return data||[]}
  async function addFeature(title,body){const {error}=await client.from('feature_requests').insert({user_id:uid(),title,body});fail(error,'개선 제안 등록')}
  async function toggleFeatureVote(featureId,currently){if(currently){const {error}=await client.from('feature_votes').delete().eq('feature_id',featureId).eq('user_id',uid());fail(error,'공감 취소');return false}else{const {error}=await client.from('feature_votes').insert({feature_id:featureId,user_id:uid()});fail(error,'공감');return true}}
  async function submitContact(title,body){const {error}=await client.from('support_tickets').insert({user_id:uid(),title,body,category:'contact',screen:'운영자 문의',app_version:'20261009-operator-v3'});fail(error,'운영자 문의')}
  // kind: 'contact' (운영자 문의) or 'bug' (버그 제보). One extra row tells whether there is more.
  async function myTickets(kind,offset=0){const {data,error}=await client.from('support_tickets').select('id,title,body,screen,created_at').eq('user_id',uid()).eq('category',kind).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+20);fail(error,kind==='bug'?'제보 내역':'문의 내역');return data||[]}
  async function mySupportReplies(id,offset=0){const {data,error}=await client.rpc('my_support_replies',{p_id:id,p_offset:offset});fail(error,'문의 답변');return data||[]}
  async function submitBugReport(title,body,screen){const {error}=await client.from('support_tickets').insert({user_id:uid(),title,body,screen,app_version:'20261007-operator-v1'});fail(error,'버그 제보')}
  async function operatorMessages(){const {data,error}=await client.from('operator_messages').select('*').order('created_at',{ascending:false}).limit(100);fail(error,'운영자 알림');const {data:reads,error:re}=await client.from('operator_message_reads').select('message_id').eq('user_id',uid());fail(re,'알림 읽음 상태');const seen=new Set((reads||[]).map(x=>x.message_id));return (data||[]).map(x=>({...x,read:seen.has(x.id)}))}
  async function readOperatorMessages(ids){const userId=uid();if(!ids.length)return;const {error}=await client.from('operator_message_reads').upsert(ids.map(message_id=>({message_id,user_id:userId})),{onConflict:'message_id,user_id',ignoreDuplicates:true});fail(error,'알림 읽음 저장')}
  async function activityNotifications(){const {data,error}=await client.rpc('get_my_activity_notifications');fail(error,'광장·문의 알림');return Array.isArray(data)?data:[]}
  async function markNotification(key,dismiss=false){const {error}=await client.rpc('mark_my_notification',{p_key:String(key||''),p_dismiss:!!dismiss});fail(error,'알림 상태 저장')}
  async function readAllActivityNotifications(){const {error}=await client.rpc('mark_all_my_activity_notifications_read');fail(error,'알림 읽음 저장')}
  async function ownPublication(id){const {data,error}=await client.from('publications').select('id,user_id,source_type,source_id,title,body,meta,published_at').eq('id',id).eq('user_id',uid()).maybeSingle();fail(error,'광장 게시글 불러오기');return data||null}
  async function submitSecurityReport(title,body){const {error}=await client.from('security_reports').insert({user_id:uid(),title,body});fail(error,'보안 제보')}

  async function exportData(){
    const [{data,error},{data:errorLogs,error:errorLogsError}]=await Promise.all([
      client.rpc('export_my_data'),client.rpc('export_my_error_logs')
    ]);
    fail(error,'내 데이터 내보내기');fail(errorLogsError,'오류 기록 내보내기');
    if(!data||typeof data!=='object')throw new Error('내보낼 데이터를 만들지 못했어요.');
    return {...data,client_error_logs:Array.isArray(errorLogs)?errorLogs:[]};
  }
  async function restoreData(backup){
    const {data,error}=await client.rpc('restore_my_data',{p_backup:backup});
    fail(error,'내 데이터 복원');
    if(!data||typeof data!=='object')throw new Error('복원 결과를 확인하지 못했어요.');
    return data;
  }
  async function deleteAccount(){const {data,error}=await client.functions.invoke('delete-account',{body:{confirm:true}});fail(error,'계정 삭제');return data}

  function legacyValue(snapshot,key,asArray=false){const v=snapshot?.[key];if(v===undefined||v===null)return asArray?[]:'';if(typeof v!=='string')return v;try{return JSON.parse(v)}catch{return asArray?[]:v}}
  function toDateOnly(v){if(!v)return today();const t=Date.parse(v);if(Number.isFinite(t))return new Date(t).toISOString().slice(0,10);const m=String(v).match(/(20\d{2})[^0-9]+(\d{1,2})[^0-9]+(\d{1,2})/);return m?`${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`:today()}
  async function legacyAvailable(){const {data,error}=await client.from('site_state').select('data').eq('user_id',uid()).maybeSingle();if(error)return false;return !!(data?.data&&Object.keys(data.data).length)}
  async function migrateLegacy(){
    const profile=await ensureProfile();if(profile.legacy_migrated_at)throw new Error('이미 기존 데이터 가져오기를 완료했어요.');
    const {data,error}=await client.from('site_state').select('data').eq('user_id',uid()).maybeSingle();fail(error,'기존 데이터 확인');if(!data?.data)throw new Error('현재 계정에서 기존 데이터를 찾지 못했어요.');
    const s=data.data,summary={records:0,projects:0,ideas:0,works:0,events:0,finance:0,habits:0};
    const fresh=legacyValue(s,'records',true),diary=legacyValue(s,'diary',true),books=legacyValue(s,'books',true);
    const rr=[...fresh.map(x=>({...x,category:x.category||'생각'})),...diary.map(x=>({...x,category:'일상'})),...books.map(x=>({...x,category:'독서'}))].map((x,i)=>({user_id:uid(),legacy_id:String(x.id??`record-${i}`),category:['일상','생각','독서','회고'].includes(x.category)?x.category:'생각',entry_date:toDateOnly(x.date||x.createdAt),title:String(x.title||`${x.category||'기록'} 기록`).slice(0,120),body:String(x.body||'').slice(0,12000),tags:[]}));
    if(rr.length){const {error:e}=await client.from('records').upsert(rr,{onConflict:'id'});if(e){const {error:e2}=await client.from('records').insert(rr);fail(e2,'기존 기록 가져오기')}summary.records=rr.length}
    const pp=legacyValue(s,'projects',true).map((x,i)=>{const d=x.detail||{};return{user_id:uid(),legacy_id:String(x.uid||x.id||`project-${i}`),title:String(x.title||'기존 프로젝트').slice(0,120),summary:String(d.summary||x.desc||'').slice(0,1200),status:['active','paused','completed'].includes(x.status)?x.status:'active',role:String(d.role||'').slice(0,300),period:String(d.period||'').slice(0,200),project_type:String(d.type||'').slice(0,200),contribution:String(d.contribution||'').slice(0,300),problem:String(d.problem||'').slice(0,8000),process:String(d.process||'').slice(0,12000),result:String(d.result||'').slice(0,8000),learning:String(d.learning||'').slice(0,8000),skills:parseTags(d.skills||'')}});
    if(pp.length){const {error:e}=await client.from('projects').insert(pp);fail(e,'기존 프로젝트 가져오기');summary.projects=pp.length}
    const ii=legacyValue(s,'ideas',true).map((x,i)=>({user_id:uid(),legacy_id:String(x.id||`idea-${i}`),title:String(x.title||'기존 아이디어').slice(0,120),body:String(x.body||'').slice(0,5000),next_step:String(x.nextStep||'').slice(0,1000),status:x.status==='converted'?'converted':(x.body||x.nextStep)?'developing':'idea'}));
    if(ii.length){const {error:e}=await client.from('ideas').insert(ii);fail(e,'기존 아이디어 가져오기');summary.ideas=ii.length}
    const ww=legacyValue(s,'works',true).map((x,i)=>({user_id:uid(),legacy_id:String(x.id||`work-${i}`),category:['과제','발표자료','보고서','글','기타'].includes(x.cat)?x.cat:'기타',title:String(x.title||'기존 작업물').slice(0,120),description:String(x.desc||'').slice(0,1500),link:String(x.link||'').slice(0,2000)}));
    if(ww.length){const {error:e}=await client.from('works').insert(ww);fail(e,'기존 작업물 가져오기');summary.works=ww.length}
    const ee=legacyValue(s,'events',true).map((x,i)=>({user_id:uid(),legacy_id:String(x.id||`event-${i}`),name:String(x.name||'기존 일정').slice(0,300),start_date:toDateOnly(x.startKey||x.key),end_date:toDateOnly(x.endKey||x.key||x.startKey),done:!!x.done}));
    if(ee.length){const {error:e}=await client.from('events').insert(ee);fail(e,'기존 일정 가져오기');summary.events=ee.length}
    const ff=legacyValue(s,'finance_transactions',true).map((x,i)=>({user_id:uid(),legacy_id:String(x.id||`finance-${i}`),tx_type:['expense','income','balance'].includes(x.type)?x.type:'expense',amount:Math.max(0,Number(x.amount)||0),title:String(x.title||x.balanceName||'기존 거래').slice(0,120),category:String(x.category||'기타').slice(0,80),tx_date:toDateOnly(x.date)}));
    if(ff.length){const {error:e}=await client.from('finance_transactions').insert(ff);fail(e,'기존 가계부 가져오기');summary.finance=ff.length}
    const hh=legacyValue(s,'habit_templates',true).map((x,i)=>({user_id:uid(),legacy_id:String(x.id||`habit-${i}`),name:String(x.name||'체크리스트').slice(0,120),schedule:{type:'daily'}}));
    if(hh.length){const {error:e}=await client.from('habits').insert(hh);fail(e,'기존 습관 가져오기');summary.habits=hh.length}
    const fg=legacyValue(s,'final_goal',false),fd=legacyValue(s,'final_goal_deadline',false);if(fg){await client.from('goals').upsert({user_id:uid(),kind:'final',period_key:'',title:String(fg).slice(0,500),deadline:fd||null},{onConflict:'user_id,kind,period_key'})}
    for(const [k,v] of Object.entries(s)){if(!k.startsWith('monthly_goal_')||k.startsWith('monthly_goal_note_'))continue;const m=k.match(/^monthly_goal_(\d{4})_(\d{1,2})$/);if(!m)continue;const mk=`${m[1]}-${String(Number(m[2])+1).padStart(2,'0')}`,title=legacyValue(s,k,false),note=legacyValue(s,`monthly_goal_note_${m[1]}_${m[2]}`,false);if(title)await client.from('goals').upsert({user_id:uid(),kind:'monthly',period_key:mk,title:String(title).slice(0,500),note:String(note||'').slice(0,2000)},{onConflict:'user_id,kind,period_key'})}
    const {error:pe}=await client.from('profiles').update({legacy_migrated_at:new Date().toISOString()}).eq('id',uid());fail(pe,'마이그레이션 완료 표시');return summary;
  }

  const api={client,submitContact,myTickets,mySupportReplies,submitBugReport,operatorMessages,readOperatorMessages,activityNotifications,markNotification,readAllActivityNotifications,ownPublication,getSession,onAuthChange,signIn,signUp,beginSignup,completeSignup,signInGuest,verifySignupOtp,resendSignupOtp,requestPasswordReset,signOut,ensureProfile,updateProfile,completeOnboarding,acceptTerms,setSensitiveConsent,getSupportStatus,dashboard,listRecords,createRecord,updateRecord,setRecordFavorite,deleteRecord,addRecordMedia,removeRecordMedia,reorderRecordMedia,listEventsForMonth,listImportantEvents,addEvent,updateEvent,toggleEvent,deleteEvent,listTodos,addTodo,toggleTodo,moveTodo,deleteTodo,listHabits,addHabit,updateHabit,deleteHabit,setHabitCheck,checksForRange,loadGoals,saveGoal,deleteGoal,listProjects,addProject,updateProject,deleteProject,listProjectFiles,addProjectFile,deleteProjectFile,listIdeas,addIdea,updateIdea,addIdeaMedia,removeIdeaMedia,deleteIdea,convertIdea,listWorks,addWork,updateWork,deleteWork,listRecurring,previewRecurring,saveRecurring,setRecurringStatus,getMonthBudget,saveMonthBudget,listFinance,addFinance,updateFinance,deleteFinance,listWorkout,addWorkoutSection,deleteWorkoutSection,addWorkoutExercise,deleteWorkoutExercise,saveWorkoutExercise,workoutHistory,listProtein,addProtein,deleteProtein,shelterLeaderboard,recordShelter,getForgeState,drawForgeSword,attemptForge,updateForgePreferences,claimForgeTutorial,claimForgeDailySupply,buyForgeItem,sellForgeSword,registerForgeHall,publishForgeShowcase,publishForgeObituary,getSource,upsertPublication,getPublicationForSource,listOwnPublications,addCommunityPost,unpublish,feed,toggleFollow,toggleLike,comments,addComment,deleteComment,blockUser,unblockUser,blockedUsers,reportContent,features,addFeature,toggleFeatureVote,submitSecurityReport,exportData,restoreData,deleteAccount,legacyAvailable,migrateLegacy,user:()=>currentUser,today,dateKey,monthKey};
  function emitWidgetsDirty(){
    if(typeof window.dispatchEvent!=='function')return;
    window.dispatchEvent(typeof Event==='function'?new Event('haru:widgets-dirty'):{type:'haru:widgets-dirty'});
  }
  for(const name of ['updateProfile','addEvent','updateEvent','toggleEvent','deleteEvent','addTodo','toggleTodo','moveTodo','deleteTodo','addHabit','updateHabit','deleteHabit','setHabitCheck','saveMonthBudget','addFinance','updateFinance','deleteFinance','addProtein','deleteProtein']){const original=api[name];api[name]=async(...args)=>{const result=await original(...args);emitWidgetsDirty();return result}}
  window.LabDB=api;
})();
