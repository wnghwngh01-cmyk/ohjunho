'use strict';
/*
 * Main browser controller: authentication state, page navigation and feature UI.
 * Data access belongs in db.js; self-contained complex widgets live in *-ui.js.
 */
(function(){
  const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
  const DB=window.LabDB,Storage=window.LabStorage,Drafts=window.LabDrafts,Cal=window.HaruCalendar,Views=window.HaruStitchViews,Diary=window.HaruDiarySearch,Finance=window.HaruFinance,Frame=window.HaruAvatarFrame,TodayLayout=window.HaruTodayLayout,Cosmetics=window.HaruCosmeticsSupport,MoreProfile=window.HaruMoreProfile,WidgetBridge=window.HaruWidgetBridge,Notify=window.HaruNotificationUI,Shelter=window.HaruShelterUI,Forge=window.HaruForgeUI,DiaryUI=window.HaruDiaryUI,RecordUI=window.HaruRecordUI,IdeaUI=window.HaruIdeaUI,BookUI=window.HaruBookUI,NoticeUI=window.HaruNotificationListUI,GoalUI=window.HaruGoalUI,SearchUI=window.HaruSearchUI,TodaySettingsUI=window.HaruTodaySettingsUI,SettingsUI=window.HaruSettingsUI,HelpUI=window.HaruHelpUI,cfg=window.LAB_CONFIG;
  document.documentElement.dataset.stage=String(cfg.RELEASE_STAGE||'');
  const nativeApp=!!window.Capacitor?.isNativePlatform?.();
  document.documentElement.classList.toggle('native-app',nativeApp);
  const esc=v=>String(v??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  const safeUrl=v=>{try{const u=new URL(v,location.href);return ['http:','https:'].includes(u.protocol)?u.href:''}catch{return ''}};
  const fmtDate=v=>{if(!v)return '';const d=new Date(`${String(v).slice(0,10)}T00:00:00`);return new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'long',day:'numeric'}).format(d)};
  const fmtShort=v=>{if(!v)return '';const d=new Date(`${String(v).slice(0,10)}T00:00:00`);return `${d.getMonth()+1}.${d.getDate()}`};
  const fmtTime=v=>v?new Intl.DateTimeFormat('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(v)):'';
  const dateKey=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const money=n=>{const v=Math.round(Number(n)||0);return (v<0?'-':'')+'₩'+Math.abs(v).toLocaleString('ko-KR')};
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const state={profile:null,profilePhotoFile:null,profilePhotoRemove:false,profilePhotoPreviewUrl:'',frameDraftTier:'none',frameDraftColor:'sage',frameDraftCrownColor:'',titleDraft:null,availableTitles:[],supportStatus:{total_amount:0,certificate:null},supportFailed:false,help:{contact:{},bug:{}},titleBookCategory:'all',page:'today',labTab:'ideas',squareTab:'discover',squareCategory:'all',settings:{view:'',before:'',seq:0,blocked:[]},records:[],recordUrls:new Map(),recordEdit:null,newRecordFiles:[],diaryEdit:null,newDiaryFiles:[],diaryDraftTimer:null,bookEdit:null,calendarView:new Date(),selectedDay:new Date(),calendarEvents:[],habits:[],habitChecks:[],goals:[],goalEdit:{final:null,monthly:null},search:{status:'loading',items:[],kind:'all',limit:30,scroll:0,seq:0},financeTarget:null,financeLimit:80,financeListKey:'',todos:[],projects:[],ideas:[],ideaUrls:new Map(),newIdeaFiles:[],ideaRemoved:new Set(),ideaDraft:null,ideaSaving:false,ideasFailed:false,ideasLoaded:false,works:[],finance:[],financeView:new Date(),ownPublications:[],publishTarget:null,projectEdit:null,currentPub:null,comments:[],commentThreads:new Map(),replyTo:null,reportTarget:null,draftTimer:null,networkOnline:navigator.onLine,eventEdit:null,habitEdit:null,lightboxUrls:[],lightboxIndex:0,lightboxScale:1,signupOtpSent:false,signupEmailVerified:false,signupEmail:''};
  state.calendarView.setDate(1);
  state.todayLayout=TodayLayout.defaults();state.todaySettings={status:'loading',seq:0,saving:null,next:null,saved:null,timer:0};

  function toast(message,action,opt={}){const host=$('#toastStack');if(!host)return null;const key=opt.key||message,existing=[...host.children].find(x=>x.dataset.key===key);if(existing)return existing;const el=document.createElement('div');el.className='toast';el.dataset.key=key;const text=document.createElement('span');text.textContent=message;el.appendChild(text);if(action){const b=document.createElement('button');b.className='toast-action';b.type='button';b.textContent=action.label||'다시 시도';b.addEventListener('click',async()=>{el.remove();await action.run()});el.appendChild(b)}host.appendChild(el);while(host.children.length>3)host.firstElementChild.remove();if(opt.duration!==0)setTimeout(()=>el.remove(),opt.duration||(action?6000:2800));return el}
  function setBusy(el,on,label){if(!el)return;if(on){el.dataset.original=el.textContent;el.disabled=true;el.classList.add('loading');if(label)el.textContent=label}else{el.disabled=false;el.classList.remove('loading');if(el.dataset.original){el.textContent=el.dataset.original;delete el.dataset.original}}}
  function syncUI(text,ok=true){const el=$('#syncState');if(!el)return;el.querySelector('span').textContent=text;el.querySelector('i').style.background=ok?'#7ca18d':'#b66a63'}
  function openModal(id){const el=$('#'+id);if(el){el.classList.add('show');el.setAttribute('aria-hidden','false');if(history.state?.haruOverlay!==id)history.pushState({haruPage:state.page,haruSettings:history.state?.haruSettings,haruForge:history.state?.haruForge,haruOverlay:id},'',location.href)}}
  function hideModal(id){const el=$('#'+id);if(el){el.classList.remove('show');el.setAttribute('aria-hidden','true')}}
  function dismissModal(id){hideModal(id);if(history.state?.haruOverlay===id)history.replaceState({haruPage:state.page},'',location.href)}
  function closeModal(id){if(history.state?.haruOverlay===id)history.back();else hideModal(id)}
  function setLightboxScale(value){state.lightboxScale=clamp(value,1,4);$('#lightboxImage').style.transform=`scale(${state.lightboxScale})`}
  function closeLightbox(){setLightboxScale(1);$('#lightbox').classList.remove('show')}
  function moveLightbox(delta){if(!state.lightboxUrls.length)return;state.lightboxIndex=(state.lightboxIndex+delta+state.lightboxUrls.length)%state.lightboxUrls.length;setLightboxScale(1);$('#lightboxImage').src=state.lightboxUrls[state.lightboxIndex]}
  function collapsibleCopy(value,fallback='',footer=''){return `<div class="collapsible-copy" data-collapsible><p class="collapsible-text">${esc(value||fallback)}</p>${footer?`<time class="publication-time">${esc(footer)}</time>`:''}<button class="text-expand hidden" type="button" data-toggle-copy aria-expanded="false">더보기</button></div>`}
  // Clamp everything first, then measure, then show the buttons: mixing writes and reads made long lists re-layout once per card.
  function activateCollapsibleText(root=document){requestAnimationFrame(()=>{const items=[];root.querySelectorAll('[data-collapsible]').forEach(wrap=>{const text=wrap.querySelector('.collapsible-text'),button=wrap.querySelector('[data-toggle-copy]');if(!text||!button)return;wrap.classList.remove('expanded');text.classList.add('clamped');button.textContent='더보기';button.setAttribute('aria-expanded','false');items.push({text,button})});items.forEach(x=>{x.fits=x.text.scrollHeight<=x.text.clientHeight+1});items.forEach(x=>x.button.classList.toggle('hidden',x.fits))})}
  function sourceLabel(t){return t==='record'?'기록':t==='diary'?'일기':t==='book'?'독서록':t==='community'?'자유글':t==='forge'?'대장간':'공유글'}
  function statusLabel(s){return s==='paused'?'일시정지':s==='completed'?'완료':'진행 중'}
  function featureStatus(s){return s==='planned'?'검토 후 계획':s==='working'?'개발 중':s==='done'?'반영 완료':s==='declined'?'보류':'제안됨'}
  function updateNetwork(){const wasOnline=state.networkOnline;state.networkOnline=navigator.onLine;syncUI(state.networkOnline?'연결됨':'오프라인',state.networkOnline);if(!state.networkOnline)toast('인터넷 연결이 없습니다. 연결되면 다시 불러옵니다.',null,{key:'offline',duration:0});else{$('#toastStack [data-key="offline"]')?.remove();if(wasOnline===false){toast('인터넷에 다시 연결되었습니다.',null,{key:'reconnected'});refreshCurrent().catch(()=>{})}}}
  window.addEventListener('online',updateNetwork);window.addEventListener('offline',updateNetwork);

  function authErrorMessage(error,mode='signin'){
    const raw=String(error?.message||'').toLowerCase(),status=Number(error?.status||error?.cause?.status||0),code=String(error?.code||error?.cause?.code||'');
    if(status===429||/rate limit|too many requests|over.*email|security purposes/.test(raw))return '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
    if(/network|fetch|offline|failed to fetch/.test(raw))return '네트워크 연결을 확인한 뒤 다시 시도해 주세요.';
    if(mode==='guest')return '게스트 체험을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.';
    if(mode==='signup'&&code==='signup_email_unavailable')return '이 이메일로 새 인증 요청을 시작할 수 없습니다. 이미 가입했다면 로그인하거나 비밀번호 찾기를 이용해 주세요.';
    if(mode==='signup'&&(status>=500||/smtp|authentication credentials invalid/.test(raw)))return '인증 이메일 발송에 문제가 있습니다. 잠시 후 다시 시도해 주세요.';
    if(mode==='signup')return '회원가입을 완료하지 못했습니다. 입력 내용을 확인하거나 잠시 후 다시 시도해 주세요.';
    return '이메일 또는 비밀번호를 확인해 주세요.';
  }

  async function withError(fn,context='작업'){try{syncUI('동기화 중…');const v=await fn();syncUI('연결됨');return v}catch(e){console.error(context,e);const offline=!navigator.onLine||/network|fetch|offline|failed to fetch/i.test(String(e?.message||''));if(offline){state.networkOnline=false;syncUI('오프라인',false);toast('인터넷 연결이 없습니다. 연결되면 다시 불러옵니다.',null,{key:'offline',duration:0})}else if(e?.cause?.code==='42501'&&/[가-힣]/.test(e?.cause?.message||'')){syncUI('연결됨');toast(e.cause.message,null,{key:`guard:${context}`})}else{void window.LabTelemetry?.report(context,e);syncUI('오류',false);const retryable=/불러오기|확인|조회|내보내기/.test(context);toast(`${context}에 실패했습니다.`,retryable?{label:'다시 시도',run:async()=>{try{await withError(fn,context)}catch{}}}:null,{key:`error:${context}`})}throw e}}

  function hasCommunityTerms(){return !!state.profile?.terms_accepted_at}
  function ensureCommunityTerms(){if(hasCommunityTerms())return true;$('#communityTermsCheck').checked=false;$('#communityTermsAccept').disabled=true;openModal('communityTermsModal');return false}
  async function acceptCommunityTerms(){if(!$('#communityTermsCheck').checked)return;const btn=$('#communityTermsAccept');setBusy(btn,true,'저장 중…');try{state.profile=await withError(()=>DB.acceptTerms('2026-09-09'),'약관 동의');fillProfileUI();dismissModal('communityTermsModal');toast('광장 이용약관에 동의했습니다.')}finally{setBusy(btn,false)}}

  function setSignupIdentityLocked(locked){['#authName','#authEmail'].forEach(sel=>$(sel).disabled=locked)}
  function renderSignupVerification(){
    const mode=$('#authForm').dataset.mode||'signin',sent=state.signupOtpSent,verified=state.signupEmailVerified,code=$('#signupOtpCode');
    code.disabled=!sent||verified;$('#signupEmailAction').textContent=verified?'이메일 인증 완료':sent?'인증번호 확인':'인증 이메일 보내기';$('#signupEmailAction').disabled=verified;
    $('#signupVerificationTools').classList.toggle('hidden',!sent||verified);setSignupIdentityLocked(sent);
    $('#authPasswordField').classList.toggle('hidden',mode==='signup'&&!verified);$('#signupPasswordConfirmField').classList.toggle('hidden',mode!=='signup'||!verified);$('#signupTermsField').classList.toggle('hidden',mode!=='signup'||!verified);
    $('#authSubmit').classList.toggle('hidden',mode==='signup'&&!verified);$('#authSubmit').textContent=mode==='signup'?'회원가입 완료':'로그인';
  }
  function resetSignupVerification(clearCode=true){
    state.signupOtpSent=false;state.signupEmailVerified=false;state.signupEmail='';if(clearCode)$('#signupOtpCode').value='';
    $('#signupOtpMessage').textContent='';renderSignupVerification();
  }
  function authMode(mode){
    const previous=$('#authForm').dataset.mode;
    $('#authForm').dataset.mode=mode;
    $$('[data-auth-mode]').forEach(b=>b.classList.toggle('active',b.dataset.authMode===mode));
    $('#signupNameField').classList.toggle('hidden',mode!=='signup');$('#signupVerification').classList.toggle('hidden',mode!=='signup');
    $('#authHelpLinks').classList.toggle('hidden',mode!=='signin');$('#guestLoginArea').classList.toggle('hidden',mode!=='signin');
    if(previous!==mode){resetSignupVerification();$('#authPasswordConfirm').value=''}
    if(mode!=='signup'){$('#authTerms').checked=false;setSignupIdentityLocked(false)}
    $('#authPassword').autocomplete=mode==='signup'?'new-password':'current-password';$('#authMessage').textContent='';renderSignupVerification();
  }
  async function requestPasswordReset(){
    const emailInput=$('#authEmail'),email=emailInput.value.trim(),btn=$('#forgotPassword');
    if(!email){$('#authMessage').textContent='재설정 안내를 받을 이메일을 먼저 입력해 주세요.';emailInput.focus();return}
    if(!emailInput.checkValidity()){$('#authMessage').textContent='올바른 이메일 주소를 입력해 주세요.';emailInput.focus();return}
    setBusy(btn,true,'요청 중…');
    try{await DB.requestPasswordReset(email);$('#authMessage').textContent='가입 여부와 관계없이, 재설정 가능한 계정이면 이메일로 안내를 보냈습니다.'}
    catch(err){console.error('비밀번호 재설정 메일 요청',err);$('#authMessage').textContent=authErrorMessage(err,'reset')}
    finally{setBusy(btn,false)}
  }
  async function submitAuth(e){
    e.preventDefault();if($('#authForm').dataset.mode==='signup'){if(state.signupEmailVerified)await finishSignup();else await sendOrVerifySignupOtp();return}if(DB.initError){$('#authMessage').textContent=DB.initError;return}
    const emailInput=$('#authEmail'),email=emailInput.value.trim(),password=$('#authPassword').value,btn=$('#authSubmit');
    if(!email||!password){$('#authMessage').textContent='이메일과 비밀번호를 입력해 주세요.';return}if(!emailInput.checkValidity()){$('#authMessage').textContent='올바른 이메일 주소 형식으로 입력해 주세요.';emailInput.focus();return}
    setBusy(btn,true,'로그인 중…');
    try{await DB.signIn(email,password);await enterApp()}
    catch(err){console.error('로그인',err);$('#authMessage').textContent=authErrorMessage(err,'signin')}finally{setBusy(btn,false)}
  }

  function signupIdentity(){
    const emailInput=$('#authEmail'),email=emailInput.value.trim(),name=$('#authName').value.trim(),message=$('#signupOtpMessage');
    if(!name){message.textContent='앱에 표시할 이름을 입력해 주세요.';$('#authName').focus();return null}
    if(!email||!emailInput.checkValidity()){message.textContent='올바른 이메일 주소를 입력해 주세요.';emailInput.focus();return null}
    return {email,name};
  }
  async function finishSignup(){
    const password=$('#authPassword').value,confirmation=$('#authPasswordConfirm').value,accepted=$('#authTerms').checked,btn=$('#authSubmit'),message=$('#authMessage'),name=$('#authName').value.trim();message.textContent='';
    if(password.length<8){message.textContent='새 비밀번호는 8자 이상 입력해 주세요.';$('#authPassword').focus();return}
    if(password!==confirmation){message.textContent='비밀번호 확인이 일치하지 않습니다.';$('#authPasswordConfirm').focus();return}
    if(!accepted){message.textContent='이용약관과 개인정보처리방침에 동의해 주세요.';$('#authTerms').focus();return}
    setBusy(btn,true,'회원가입 완료 중…');
    try{await DB.completeSignup(password,name);await DB.ensureProfile();await DB.acceptTerms('2026-09-09');await enterApp();toast('회원가입이 완료됐습니다.')}
    catch(err){console.error('회원가입 완료',err);message.textContent=authErrorMessage(err,'signup')}
    finally{setBusy(btn,false)}
  }
  async function sendOrVerifySignupOtp(){
    if(DB.initError){$('#signupOtpMessage').textContent=DB.initError;return}
    const btn=$('#signupEmailAction'),message=$('#signupOtpMessage');message.textContent='';
    if(!state.signupOtpSent){
      const details=signupIdentity();if(!details)return;
      setBusy(btn,true,'인증 이메일 보내는 중…');
      try{
        const data=await DB.beginSignup(details.email,details.name);
        state.signupOtpSent=true;state.signupEmail=details.email;renderSignupVerification();
        if(data.session){state.signupEmailVerified=true;renderSignupVerification();message.textContent='이메일 인증이 완료됐습니다. 아래에서 사용할 비밀번호를 설정해 주세요.';setTimeout(()=>$('#authPassword').focus(),0);return}
        message.textContent='인증번호를 보냈습니다. 받은편지함과 스팸함을 확인해 주세요.';setTimeout(()=>$('#signupOtpCode').focus(),0);
      }catch(err){console.error('회원가입 인증 이메일 전송',err);message.textContent=authErrorMessage(err,'signup')}
      finally{setBusy(btn,false);renderSignupVerification()}
      return;
    }
    const code=$('#signupOtpCode').value.replace(/\D/g,'');
    if(code.length!==6){message.textContent='이메일로 받은 6자리 인증번호를 입력해 주세요.';$('#signupOtpCode').focus();return}
    setBusy(btn,true,'인증번호 확인 중…');
    try{const data=await DB.verifySignupOtp(state.signupEmail,code);if(!data.session)throw new Error('인증 세션을 만들지 못했습니다.');state.signupEmailVerified=true;renderSignupVerification();message.textContent='이메일 인증이 완료됐습니다. 아래에서 사용할 비밀번호를 설정하고 회원가입을 완료해 주세요.';setTimeout(()=>$('#authPassword').focus(),0)}
    catch(err){console.error('가입 이메일 인증',err);const raw=String(err?.message||'');message.textContent=/network|fetch|offline/i.test(raw)?'네트워크 연결을 확인한 뒤 다시 시도해 주세요.':'인증번호가 틀렸거나 만료됐습니다. 다시 확인해 주세요.'}
    finally{setBusy(btn,false);renderSignupVerification()}
  }
  async function resendSignupOtp(){
    const email=state.signupEmail,btn=$('#signupOtpResend'),message=$('#signupOtpMessage');
    if(!state.signupOtpSent||!email){resetSignupVerification();$('#authEmail').focus();return}
    setBusy(btn,true,'보내는 중…');
    try{await DB.resendSignupOtp(email);message.textContent='가입 대기 중인 이메일이면 인증번호를 다시 보냈습니다. 잠시 후 받은편지함과 스팸함을 확인해 주세요.'}
    catch(err){console.error('가입 인증번호 재전송',err);message.textContent=/rate limit|too many|security purposes/i.test(String(err?.message||''))?'재전송 요청이 너무 빠릅니다. 잠시 후 다시 시도해 주세요.':'요청을 처리했습니다. 가입 대기 중인 이메일이면 인증번호가 전송됩니다.'}
    finally{setBusy(btn,false)}
  }

  function resumeSignupCompletion(user){
    authMode('signup');$('#authName').value=String(user?.user_metadata?.display_name||'');$('#authEmail').value=String(user?.email||'');state.signupOtpSent=true;state.signupEmailVerified=true;state.signupEmail=String(user?.email||'');renderSignupVerification();$('#signupOtpMessage').textContent='이메일 인증은 완료됐습니다. 비밀번호를 설정해 회원가입을 마쳐 주세요.';$('#authShell').classList.remove('hidden');$('#appShell').classList.add('hidden');$('#onboardingShell').classList.add('hidden');
  }

  function isGuest(){return !!DB.user()?.is_anonymous}
  function guestLabel(user=DB.user()){return `게스트-${String(user?.id||'').replaceAll('-','').slice(-4).toUpperCase()}`}
  async function startGuest(){
    const btn=$('#guestLoginOpen');setBusy(btn,true,'게스트 공간 만드는 중…');$('#authMessage').textContent='';
    try{
      const data=await DB.signInGuest(),name=guestLabel(data.user);
      state.profile=await withError(()=>DB.ensureProfile(),'게스트 프로필 만들기');
      if(!state.profile.onboarding_completed_at)state.profile=await withError(()=>DB.completeOnboarding(name,name),'게스트 공간 만들기');
      if(!state.profile.terms_accepted_at)state.profile=await withError(()=>DB.acceptTerms('2026-09-09'),'게스트 약관 동의 저장');
      await enterApp();toast(`${name}로 체험을 시작했습니다.`);
    }catch(err){console.error('게스트 로그인',err);$('#authMessage').textContent=authErrorMessage(err,'guest')}
    finally{setBusy(btn,false)}
  }

  function avatarLetter(name){return String(name||'L').trim().slice(0,1).toUpperCase()||'L'}
  function avatarContent(name,path='',url=''){const source=url||(path?Storage.publicUrl(path):'');return `<span class="avatar-letter">${esc(avatarLetter(name))}</span>${source?`<img class="avatar-photo" src="${esc(source)}" alt="">`:''}`}
  function avatarMarkup(name,path='',extra='',tier='none',color='sage',crownColor=''){const kind=Frame.safeTier(tier),palette=Frame.safeColor(color,kind),crown=['crown','blossom'].includes(kind)?Frame.safeCrownColor(crownColor):'';return `<div class="avatar${extra?` ${extra}`:''}" data-frame-tier="${kind}" data-frame-color="${palette}" data-frame-crown-color="${crown}"><span class="avatar-face">${avatarContent(name,path)}</span>${Frame.art(kind)}</div>`}
  function renderAvatar(element,name,path='',url='',tier='none',color='sage',crownColor=''){if(element){element.innerHTML=`<span class="avatar-face">${avatarContent(name,path,url)}</span>`;Frame.decorate(element,tier,color,crownColor)}}
  const supportTotal=()=>Number(state.supportStatus?.total_amount||0);
  function renderFrameEditor(){
    const p=state.profile,tier=Frame.safeTier(state.frameDraftTier),color=Frame.safeColor(state.frameDraftColor,tier),ornament=Frame.safeCrownColor(state.frameDraftCrownColor),total=supportTotal();
    // What is already in use stays selectable even when the support total could not be loaded; the server checks again on save.
    const owned=[...Frame.unlockedTiers(total),Frame.safeTier(p.avatar_frame_tier)],rainbow=Frame.canUseRainbow(total)||[p.avatar_frame_color,p.avatar_crown_color].includes('rainbow'),decorated=['crown','blossom'].includes(tier);
    $('#frameTierOptions').innerHTML=SettingsUI.frames({tiers:Frame.tiers,owned,tier,cost:Frame.requirements,avatar:value=>avatarMarkup(p.display_name,p.avatar_path,'',value,color,ornament)});
    $('#frameColorOptions').innerHTML=SettingsUI.colors({kind:'frame',values:Frame.colorsFor(tier),selected:color,rainbow});
    $('#frameOrnamentGroup').classList.toggle('hidden',!decorated);$('#frameOrnamentLabel').textContent=tier==='crown'?'왕관 색':'꽃송이 색';
    if(decorated)$('#frameOrnamentOptions').innerHTML=SettingsUI.colors({kind:'ornament',values:Frame.colors,selected:ornament,rainbow});
  }
  function renderCosmeticsPreview(){const p=state.profile;renderAvatar($('#cosmeticsAvatar'),p.display_name,p.avatar_path,'',state.frameDraftTier,state.frameDraftColor,state.frameDraftCrownColor);$('#cosmeticsName').textContent=p.display_name||'사용자';showTitleBadge($('#cosmeticsTitlePreview'),state.titleDraft)}
  function showTitleBadge(element,title){const label=Shelter.titleLabel(title);element.textContent=label;element.classList.toggle('hidden',!label)}
  function renderOwnedTitles(){const owned=new Set(state.availableTitles.map(Shelter.safeTitle).filter(Boolean));$('#titleOptions').innerHTML=SettingsUI.titles(Shelter.TITLE_ORDER.filter(code=>owned.has(code)).map(code=>({code,label:Shelter.titleLabel(code)})),Shelter.safeTitle(state.titleDraft))}
  function renderCosmetics(){renderFrameEditor();renderOwnedTitles();renderCosmeticsPreview()}
  function pickCosmetic(e){
    const pick=name=>e.target.closest('[data-'+name+'-choice]');let el,again;
    if((el=pick('frame'))){state.frameDraftTier=Frame.safeTier(el.dataset.frameChoice);again='[data-frame-choice="'+el.dataset.frameChoice+'"]'}
    else if((el=pick('color'))||(el=pick('ornament'))){
      if(el.getAttribute('aria-disabled')==='true'){toast('무지개 색은 누적 5,000원부터 쓸 수 있어요.');return true}
      if(el.dataset.colorChoice!==undefined){state.frameDraftColor=Frame.safeColor(el.dataset.colorChoice,state.frameDraftTier);again='[data-color-choice="'+el.dataset.colorChoice+'"]'}
      else{state.frameDraftCrownColor=Frame.safeCrownColor(el.dataset.ornamentChoice);again='[data-ornament-choice="'+el.dataset.ornamentChoice+'"]'}
    }
    else if((el=pick('title'))){state.titleDraft=Shelter.safeTitle(el.dataset.titleChoice);again='[data-title-choice="'+el.dataset.titleChoice+'"]'}
    else return false;
    renderCosmetics();$('#settingsCosmetics '+again)?.focus({preventScroll:true});return true;
  }
  function clearProfilePhotoDraft(){if(state.profilePhotoPreviewUrl)URL.revokeObjectURL(state.profilePhotoPreviewUrl);state.profilePhotoPreviewUrl='';state.profilePhotoFile=null;state.profilePhotoRemove=false;const input=$('#settingsAvatarInput');if(input)input.value=''}
  function renderProfilePhotoEditor(){const p=state.profile;if(!p)return;renderAvatar($('#settingsAvatar'),p.display_name,state.profilePhotoRemove?'':p.avatar_path,state.profilePhotoPreviewUrl,p.avatar_frame_tier,p.avatar_frame_color,p.avatar_crown_color);$('#settingsAvatarRemove').classList.toggle('hidden',!state.profilePhotoPreviewUrl&&(state.profilePhotoRemove||!p.avatar_path))}
  function selectProfilePhoto(event){const file=event.currentTarget.files?.[0];if(!file)return;if(!/^image\/(jpeg|png|webp)$/i.test(file.type||'')){event.currentTarget.value='';return toast('JPG, PNG, WebP 사진만 선택할 수 있습니다.')}if(file.size>cfg.MAX_IMAGE_BYTES){event.currentTarget.value='';return toast('프로필 사진은 12MB 이하만 선택할 수 있습니다.')}if(state.profilePhotoPreviewUrl)URL.revokeObjectURL(state.profilePhotoPreviewUrl);state.profilePhotoFile=file;state.profilePhotoRemove=false;state.profilePhotoPreviewUrl=URL.createObjectURL(file);renderProfilePhotoEditor()}
  function removeProfilePhoto(){if(state.profilePhotoPreviewUrl)URL.revokeObjectURL(state.profilePhotoPreviewUrl);state.profilePhotoPreviewUrl='';state.profilePhotoFile=null;state.profilePhotoRemove=true;const input=$('#settingsAvatarInput');if(input)input.value='';renderProfilePhotoEditor()}
  function applyTheme(theme){const t=['light','dark'].includes(theme)?theme:'system';document.documentElement.dataset.theme=t;localStorage.setItem(`lab:theme:${DB.user()?.id||'guest'}`,t)}
  function fillProfileUI(){const p=state.profile,u=DB.user();if(!p||!u)return;const guest=isGuest();$('#sideLabName').textContent=p.lab_name;$('#sideUserName').textContent=p.display_name;$('#sideUserEmail').textContent=guest?'게스트 체험 · 이 기기 전용':(u.email||'');$('#sideTitleBadge').innerHTML=Shelter.titleBadge(p.active_title);renderAvatar($('#sideAvatar'),p.display_name,p.avatar_path,'',p.avatar_frame_tier,p.avatar_frame_color,p.avatar_crown_color);const more=MoreProfile.view(p,u),moreName=$('#user-name'),moreAvatar=$('#user-avatar-initial'),moreStreak=$('#user-streak');if(moreName)moreName.textContent=`${more.displayName} 님`;if(moreAvatar)moreAvatar.innerHTML=avatarContent(more.displayName,more.avatarPath);if(moreStreak)moreStreak.textContent=more.streakText;const savedTheme=localStorage.getItem(`lab:theme:${u.id}`)||'system';fillSettingsList(p,u,guest,savedTheme);applyTheme(savedTheme);document.title=`${p.lab_name} · 하루를 담다`}
  function fillSettingsList(p,u,guest,theme){
    renderAvatar($('#settingsCardAvatar'),p.display_name,p.avatar_path,'',p.avatar_frame_tier,p.avatar_frame_color,p.avatar_crown_color);$('#settingsCardName').textContent=p.display_name||'사용자';$('#settingsCardLab').textContent=p.lab_name||'';showTitleBadge($('#settingsCardTitle'),p.active_title);
    $('#publicProfileToggle').setAttribute('aria-checked',String(!!p.public_profile));$('#publicProfileToggle').disabled=!cfg.PUBLIC_SHARING_ENABLED;
    $$('[data-theme-choice]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.themeChoice===theme)));
    const zone=localStorage.getItem(`lab:timezone:${u.id}`)||'Asia/Seoul';$('#settingsTimezone').innerHTML=SettingsUI.zoneOptions(zone);$('#settingsTimezoneText').textContent=SettingsUI.zoneName(zone);
    $('#settingsEmail').textContent=guest?'게스트 체험':(u.email||'계정 이메일');$('#settingsEmailNote').textContent=guest?'이 기기에서만 쓸 수 있어요.':'로그인한 계정';
    $('#logoutName').textContent=guest?'게스트 체험 끝내기':'로그아웃';$('#logoutName').classList.toggle('text-[#B45650]',guest);$('#logoutName').classList.toggle('text-[#1A1C1A]',!guest);$('#logoutNote').classList.toggle('hidden',!guest);
  }
  function showOnboarding(){
    const p=state.profile,u=DB.user(),name=(p?.display_name&&p.display_name!=='사용자')?p.display_name:String(u?.user_metadata?.display_name||'').trim();
    const safeName=name||'';$('#authShell').classList.add('hidden');$('#appShell').classList.add('hidden');$('#onboardingShell').classList.remove('hidden');
    $('#onboardingName').value=safeName;$('#onboardingLabName').value=(p?.lab_name&&p.lab_name!=='나의 하루')?p.lab_name:safeName;updateOnboardingPreview();
    setTimeout(()=>$('#onboardingName').focus(),0);
  }
  function updateOnboardingPreview(){const name=$('#onboardingName').value.trim(),lab=$('#onboardingLabName').value.trim();$('#onboardingPreviewName').textContent=lab||name||'나의 공간'}
  async function submitOnboarding(e){
    e.preventDefault();const name=$('#onboardingName').value.trim(),lab=$('#onboardingLabName').value.trim(),btn=$('#onboardingSubmit');$('#onboardingMessage').textContent='';
    if(!name){$('#onboardingMessage').textContent='이름을 입력해 주세요.';return}if(!lab){$('#onboardingMessage').textContent='공간 이름을 입력해 주세요.';return}
    setBusy(btn,true,'하루 공간 만드는 중…');try{state.profile=await withError(()=>DB.completeOnboarding(name,lab),'하루 공간 만들기');$('#onboardingShell').classList.add('hidden');$('#appShell').classList.remove('hidden');fillProfileUI();await route('today',{silent:true});await Notify?.init(DB.user()?.id);await refreshNotificationBadge();toast(`${state.profile.lab_name}이 준비됐어요.`)}catch(err){$('#onboardingMessage').textContent=err.message||'연구실을 만들지 못했습니다.'}finally{setBusy(btn,false)}
  }
  async function enterApp(){
    const authUser=DB.user();if(authUser&&(authUser.user_metadata?.signup_complete===false||authUser.user_metadata?.signup_complete==='false')){resumeSignupCompletion(authUser);return}
    state.profile=await withError(()=>DB.ensureProfile(),'프로필 불러오기');
    $('#authShell').classList.add('hidden');
    if(!state.profile.onboarding_completed_at){showOnboarding()}else{$('#onboardingShell').classList.add('hidden');$('#appShell').classList.remove('hidden');fillProfileUI();await route('today',{silent:true});await Notify?.init(DB.user()?.id);await refreshNotificationBadge();const pending=Notify?.consumePending();if(pending)await handleNotificationAction(pending)}
    DB.onAuthChange(async session=>{if(!session){$('#appShell').classList.add('hidden');$('#onboardingShell').classList.add('hidden');$('#authShell').classList.remove('hidden')} });
  }

  const pageTitles={today:['오늘','오늘을 한눈에'],'today-settings':['오늘 화면 설정','홈 블록 순서와 노출 관리'],records:['기록','생각을 놓치지 않는 곳'],calendar:['캘린더','날짜로 보는 하루'],personal:['가계부','돈의 흐름 한눈에'],workout:['운동 기록','운동과 단백질 기록'],shelter:['1 to 25','하루 쉼터 · 타임어택 미니게임'],forge:['검 강화하기','하루 쉼터 · 전설의 대장간'],lab:['아이디어','떠오른 생각 보관함'],diary:['일기','기분과 함께 남기는 하루'],books:['독서록','읽고 남긴 생각'],goals:['목표 설정','방향을 정하는 곳'],search:['통합 검색','내 기록을 한곳에서'],notifications:['알림함','놓치지 말아야 할 소식'],contact:['운영자 문의','궁금한 점을 물어보세요'],bug:['버그 제보','불편을 알려주세요'],support:['후원','하루를 담다 응원하기'],more:['더보기',''],square:['광장','함께 나누는 이야기'],settings:['설정','내 공간 관리']};
  // What the forge page needs from the app: windows that follow the back button, the square terms and the public profile flag.
  const forgeHost={openModal,closeModal,toast,ensureTerms:()=>ensureCommunityTerms(),publicProfile:()=>!!state.profile?.public_profile,shared:()=>{if(state.profile)state.profile.public_profile=true}};
  async function route(page,opt={}){
    document.body.dataset.activePage=page;
    if(!pageTitles[page])page='today';if(!opt.fromHistory&&state.page!==page){history.pushState({haruPage:page},'',location.href)}state.page=page;
    $$('[data-page]').forEach(el=>el.classList.toggle('active',el.dataset.page===page));$$('[data-go]').forEach(el=>el.classList.toggle('active',el.dataset.go===page));
    $('#topbarTitle').textContent=pageTitles[page][0];$('#topbarSub').textContent=pageTitles[page][1];if(!opt.silent)window.scrollTo({top:0,behavior:'smooth'});
    try{if(page==='contact'||page==='bug')await loadHelp(page);else if(page==='today')await loadToday();else if(page==='today-settings')await loadTodaySettings();else if(page==='records')await loadRecords();else if(page==='calendar')await loadCalendar();else if(page==='personal'){state.labTab='finance';await loadLab()}else if(page==='workout')await window.HaruWorkoutUI.load();else if(page==='shelter')await Shelter.open(state.profile);else if(page==='forge')await Forge.open(forgeHost,opt.fromHistory?history.state?.haruForge:'');else if(page==='lab'){state.labTab='ideas';await loadLab()}else if(page==='diary')await loadDiary();else if(page==='books')await loadBooks();else if(page==='goals')await loadGoalsPage();else if(page==='search')await loadGlobalSearch(!!opt.fromHistory);else if(page==='notifications')await loadNotifications();else if(page==='support')await loadSupport();else if(page==='square')await loadSquare();else if(page==='settings')await loadSettings()}catch(error){console.error(`${page} 화면 불러오기`,error)}
  }

  function todoKey(){return `lab:today-todos:${DB.user()?.id||'guest'}:${DB.today()}`}
  async function migrateLocalTodos(){const key=todoKey();let rows=[];try{rows=JSON.parse(localStorage.getItem(key)||'[]')}catch{}if(!Array.isArray(rows)||!rows.length)return;while(rows.length){const item=rows[0],saved=await DB.addTodo(item.title,DB.today());if(item.done)await DB.toggleTodo(saved.id,true);rows.shift();rows.length?localStorage.setItem(key,JSON.stringify(rows)):localStorage.removeItem(key)}toast('이 기기의 오늘 할 일을 계정에 옮겼습니다.')}
  function renderTodos(){const rows=state.todos,done=rows.filter(x=>x.completed).length;$('#todayTodoCount').textContent=`${done}/${rows.length} 완료`;$('#todayTodos').innerHTML=rows.length?rows.map(Views.todayTodoRow).join(''):Views.todayEmpty('오늘 할 일을 적어보세요.')}
  function applyTodayLayout(){state.todayLayout=TodayLayout.normalize(state.profile?.today_layout||state.todayLayout);const stack=$('#page-today .stitch-today-stack'),empty=$('#todayLayoutEmpty');for(const item of state.todayLayout){const section=stack.querySelector(`[data-today-section="${item.id}"]`);if(!section)continue;section.hidden=!item.enabled;stack.insertBefore(section,empty)}empty.hidden=state.todayLayout.some(x=>x.enabled)}
  function renderTodaySettings(moved=''){$('#todaySettingsList').innerHTML=TodaySettingsUI.view({status:state.todaySettings.status,layout:state.todayLayout,defaults:TodayLayout.defaults(),moved})}
  async function loadTodaySettings(){
    const view=state.todaySettings,seq=++view.seq;view.status='loading';renderTodaySettings();
    try{await view.saving;const profile=await withError(()=>DB.ensureProfile(),'오늘 화면 설정 불러오기');if(seq!==view.seq)return;state.profile=profile;state.todayLayout=TodayLayout.normalize(profile.today_layout);view.status='ready'}catch{if(seq!==view.seq)return;view.status='error'}
    renderTodaySettings();
  }
  // Shows the change at once and saves it. Changes made during a save are sent together in the next one; a failed save goes back to the last saved layout.
  function changeTodayLayout(layout,moved='',say=''){
    const view=state.todaySettings;if(!view.saving)view.saved=state.todayLayout;
    state.todayLayout=layout;state.profile={...state.profile,today_layout:layout};renderTodaySettings(moved);$('#todaySettingsStatus').textContent=say;
    clearTimeout(view.timer);if(moved)view.timer=setTimeout(()=>$('[data-layout-row="'+moved+'"]')?.classList.remove('bg-[#E8F1EC]'),900);
    view.next=layout;if(!view.saving)view.saving=saveTodayLayout().finally(()=>{view.saving=null});
  }
  async function saveTodayLayout(){
    const view=state.todaySettings;
    while(view.next){
      const layout=view.next;view.next=null;
      try{await withError(()=>DB.updateProfile({today_layout:layout}),'오늘 화면 설정 저장');view.saved=layout}
      catch{view.next=null;state.todayLayout=view.saved;state.profile={...state.profile,today_layout:view.saved};if(view.status==='ready')renderTodaySettings();if(state.page==='today')applyTodayLayout();toast('바꾼 설정을 저장하지 못해 되돌렸습니다.')}
    }
  }
  function handleTodaySettingsClick(e){
    const toggle=e.target.closest('[data-layout-toggle]'),move=e.target.closest('[data-layout-move]');
    if(toggle){const id=toggle.dataset.layoutToggle;changeTodayLayout(state.todayLayout.map(x=>x.id===id?{...x,enabled:!x.enabled}:x));$('[data-layout-toggle="'+id+'"]')?.focus({preventScroll:true});return}
    if(move){
      const from=Number(move.dataset.layoutMove),delta=Number(move.dataset.delta),id=state.todayLayout[from].id;changeTodayLayout(TodayLayout.move(state.todayLayout,from,delta),id,TodaySettingsUI.label(id)+', '+(from+delta+1)+'번째로 옮김');
      const row=$('[data-layout-row="'+id+'"]');(row.querySelector('[data-delta="'+delta+'"]:not(:disabled)')||row.querySelector('[data-layout-move]:not(:disabled)')).focus({preventScroll:true});return;
    }
    if(e.target.closest('[data-layout-retry]')){void loadTodaySettings();return}
    if(e.target.closest('#todaySettingsReset')&&confirm('표시할 항목과 순서를 기본값으로 되돌릴까요?'))changeTodayLayout(TodayLayout.defaults(),'','기본값으로 되돌렸습니다.');
  }
  async function loadTodayProtein(){const rows=await DB.listProtein(DB.today()),total=rows.reduce((sum,row)=>sum+Number(row.grams||0),0);$('#todayProteinTotal').textContent=`오늘 ${Number(total.toFixed(1))} g`}
  async function loadTodayBudget(){
    // Stitch budget gauge: remaining / total and a bar of the remaining share (over budget shows the overage in coral).
    const won=n=>`${Math.round(Number(n)||0).toLocaleString('ko-KR')}원`;
    const month=DB.today().slice(0,7),[budget,rows]=await Promise.all([DB.getMonthBudget(month),DB.listFinance()]),summary=Finance.budgetSummary(rows,month,budget.items||{}),remaining=$('#todayBudgetRemaining'),bar=$('#todayBudgetBar');
    const over=summary.configured&&summary.remaining<0,share=summary.configured&&summary.budget>0?Math.min(100,Math.max(0,summary.remaining/summary.budget*100)):0;
    remaining.innerHTML=!summary.configured?'<span class="font-normal text-[#8E928F]">예산 미설정</span>':over?`<span class="text-[#B45650]">${won(Math.abs(summary.remaining))} 초과</span> <span class="font-normal text-[#8E928F] text-[11px]">/ ${won(summary.budget)}</span>`:`${won(summary.remaining)} <span class="font-normal text-[#8E928F] text-[11px]">/ ${won(summary.budget)}</span>`;
    if(bar)bar.style.width=`${Number(share.toFixed(1))}%`;
  }
  async function addTodayProtein(){const grams=$('#todayProteinGrams'),label=$('#todayProteinLabel'),btn=$('#todayProteinAdd');setBusy(btn,true,'추가 중…');try{await withError(()=>DB.addProtein(DB.today(),label.value,grams.value),'단백질 기록');label.value='';grams.value='';await loadTodayProtein()}finally{setBusy(btn,false)}}
  function setTodayFinanceType(type){const value=type==='income'?'income':'expense';$('#todayFinanceType').value=value;$$('[data-today-finance-type]').forEach(button=>{const on=button.dataset.todayFinanceType===value;button.setAttribute('aria-pressed',String(on));for(const cls of ['font-semibold','bg-white','text-[#1E3A2F]','shadow-sm'])button.classList.toggle(cls,on);for(const cls of ['font-medium','text-[#8E928F]'])button.classList.toggle(cls,!on)});$('#todayFinanceAdd').textContent=value==='income'?'수입 저장하기':'지출 저장하기';syncFinanceCategories('todayFinanceCategory',value)}
  async function addTodayFinance(){const amount=Number($('#todayFinanceAmount').value.replace(/[^0-9]/g,''));if(!Number.isFinite(amount)||amount<=0)return toast('금액을 입력해 주세요.');const btn=$('#todayFinanceAdd');setBusy(btn,true,'저장 중…');try{await withError(()=>DB.addFinance({tx_type:$('#todayFinanceType').value,title:$('#todayFinanceTitle').value,amount,tx_date:DB.today(),category:$('#todayFinanceCategory').value}),'가계부 저장');setTodayFinanceType('expense');$('#todayFinanceTitle').value='';$('#todayFinanceAmount').value='';$('#todayFinanceCategory').selectedIndex=0;if(state.todayLayout.find(x=>x.id==='budget')?.enabled)await loadTodayBudget();toast('가계부에 저장했습니다.')}finally{setBusy(btn,false)}}
  async function addTodo(){const input=$('#todayTodoInput'),title=input.value.trim();if(!title)return toast('오늘 할 일을 입력해 주세요.');const btn=$('#todayTodoAdd');setBusy(btn,true,'추가 중…');try{await withError(()=>DB.addTodo(title,DB.today()),'오늘 할 일 추가');input.value='';state.todos=await DB.listTodos(DB.today());renderTodos()}finally{setBusy(btn,false)}}
  async function loadToday(){
    // Stitch Today: header/goals fixed, blocks follow 오늘 화면 설정. Habits include rest-day ones (disabled) and streaks need ~2 months of checks.
    applyTodayLayout();const day=DB.today(),[weekStart]=Cal.weekBounds(day),historyStart=shiftDay(day,-60)<weekStart?shiftDay(day,-60):weekStart;await migrateLocalTodos();const [data,countdowns,todos,history]=await withError(()=>Promise.all([DB.dashboard(day),DB.listImportantEvents(day),DB.listTodos(day),DB.checksForRange(historyStart,day)]),'오늘 불러오기'),p=state.profile,weekChecks=history.filter(c=>c.day>=weekStart);state.todos=todos;$('#todayDate').textContent=new Intl.DateTimeFormat('ko-KR',{month:'long',day:'numeric',weekday:'long'}).format(new Date(`${day}T12:00:00`));$('#greetingTitle').textContent=`좋은 하루 되세요, ${p.display_name} 님`;const quotes=['오늘의 작은 한 걸음이 내일의 나를 만듭니다.','완벽하지 않아도 꾸준한 하루는 충분히 빛납니다.','지금 할 수 있는 일부터 천천히 시작해 보세요.','나를 돌보는 시간도 오늘의 중요한 일정입니다.','작은 기록이 모여 나만의 계절이 됩니다.'];$('#todayQuote').textContent=quotes[Math.floor(new Date(`${day}T12:00:00`).getTime()/86400000)%quotes.length];
    const final=data.goals.find(g=>g.kind==='final'),monthly=data.goals.find(g=>g.kind==='monthly');$('#todayFinalGoal').textContent=final?.title||'아직 최종 목표가 없습니다.';$('#todayMonthlyGoal').textContent=monthly?.title||'이번 달 목표를 정해보세요.';
    const checkMap=new Map(data.checks.map(c=>[c.habit_id,c.completed]));$('#todayHabits').innerHTML=data.habits.length?data.habits.map(h=>Views.todayHabitRow({id:h.id,name:h.name,schedule:h.schedule,checked:!!checkMap.get(h.id),rest:Cal.isHabitRestDay(day,h),progress:h.schedule?.type==='weekly_n'?Cal.weeklyProgress(h,day,weekChecks,day):null,streak:Cal.habitStreak(h,history,day),dots:Cal.weekDots(h,weekChecks,day),day})).join(''):Views.todayEmpty('습관 설정에서 체크리스트를 추가해 보세요.');
    $('#todayEvents').innerHTML=data.events.length?data.events.map(Views.todayEventRow).join(''):Views.todayEmpty('오늘 일정이 없습니다.');
    const ddayAction=$('#todayDdayAction');if(countdowns.length){const nearest=countdowns[0],days=Math.ceil((new Date(`${nearest.start_date}T12:00:00`)-new Date(`${day}T12:00:00`))/86400000),remaining=countdowns.length-1;$('#todayCountdowns').innerHTML=`${esc(nearest.name)} <span class="font-bold text-[#1E3A2F]">${days===0?'D-DAY':`D-${days}`}</span>${remaining?` <span class="text-[#8E928F] text-[12px] font-normal">(외 ${remaining}개)</span>`:''}`;ddayAction.dataset.todayCountdownDay=nearest.start_date;ddayAction.setAttribute('aria-label',`${nearest.name} 날짜의 캘린더 열기`)}else{$('#todayCountdowns').innerHTML='<span class="text-[#8E928F]">중요한 날짜가 없습니다</span>';delete ddayAction.dataset.todayCountdownDay;ddayAction.setAttribute('aria-label','중요한 날짜가 없습니다')}
    renderTodos();const enabled=new Set(state.todayLayout.filter(x=>x.enabled).map(x=>x.id)),extras=[];if(enabled.has('protein'))extras.push(loadTodayProtein());if(enabled.has('budget'))extras.push(loadTodayBudget());if(extras.length)await withError(()=>Promise.all(extras),'오늘 추가 항목 불러오기');
  }
  async function quickRecord(){const body=$('#quickRecordText').value.trim();if(!body)return toast('짧은 기록을 적어 주세요.');const btn=$('#quickRecordSave');setBusy(btn,true,'저장 중…');try{await withError(()=>DB.createRecord({category:'생각',body,entry_date:DB.today()}),'빠른 기록');$('#quickRecordText').value='';toast('나의 기록에 저장했습니다.')}finally{setBusy(btn,false)}}

  async function recordsForSimplePages(){const [records,pubs]=await withError(()=>Promise.all([DB.listRecords(),cfg.COMMUNITY_ENABLED?DB.listOwnPublications():Promise.resolve([])]),'기록 불러오기');state.records=records;state.ownPublications=pubs;return records}
  const diaryDraftKey=(id=state.diaryEdit?.id)=>`diary:${DB.user()?.id||'guest'}${id?`:edit:${id}`:''}`;
  function diaryDraftPayload(){return{entry_date:$('#diaryDate').value,mood:$('#diaryMood').value,title:$('#diaryTitle').value,body:$('#diaryBody').value,updated_at:Date.now()}}
  function queueDiaryDraft(task){const pending=(state.diaryDraftWrite||Promise.resolve()).catch(()=>{}).then(task);state.diaryDraftWrite=pending;return pending}
  function scheduleDiaryDraft(){clearTimeout(state.diaryDraftTimer);const key=diaryDraftKey(),payload=diaryDraftPayload();$('#diaryDraftState').textContent='임시저장 중…';state.diaryDraftTimer=setTimeout(async()=>{try{await queueDiaryDraft(()=>Drafts.set(key,payload));if(key===diaryDraftKey())$('#diaryDraftState').textContent='이 기기에 임시저장됨'}catch{if(key===diaryDraftKey())$('#diaryDraftState').textContent='임시저장 실패'}},650)}
  async function preserveDiaryDraft(){clearTimeout(state.diaryDraftTimer);state.diaryDraftTimer=null;await queueDiaryDraft(()=>Drafts.set(diaryDraftKey(),diaryDraftPayload()))}
  async function restoreDiaryDraft(id=null){try{await (state.diaryDraftWrite||Promise.resolve()).catch(()=>{});const d=await Drafts.get(diaryDraftKey(id));if(!d||state.diaryEdit?.id!==(id||undefined))return;if(id||(!$('#diaryTitle').value&&!$('#diaryBody').value)){$('#diaryDate').value=d.entry_date||DB.today();$('#diaryMood').value=d.mood||'';$('#diaryTitle').value=d.title||'';$('#diaryBody').value=d.body||'';syncDiaryComposer();if(d.title||d.body)$('#diaryDraftState').textContent='이전 임시저장을 복원했습니다.'}}catch{}}
  function clearDiaryFiles(){state.newDiaryFiles.forEach(x=>x.url&&URL.revokeObjectURL(x.url));state.newDiaryFiles=[];$('#diaryImages').value=''}
  function renderDiaryFiles(){const existing=(state.diaryEdit?.record_media||[]).sort((a,b)=>a.sort_order-b.sort_order);$('#diaryPhotoPreview').innerHTML=DiaryUI.thumbs(existing,state.newDiaryFiles,id=>state.recordUrls.get(id)||'');$('#diaryPhotoAdd').classList.toggle('hidden',existing.length+state.newDiaryFiles.length>=6)}
  function previewDiaryFiles(){const chosen=[...($('#diaryImages').files||[])],existing=state.diaryEdit?.record_media?.length||0;if(existing+state.newDiaryFiles.length+chosen.length>6){$('#diaryImages').value='';return toast('일기 사진은 모두 합쳐 최대 6장까지 추가할 수 있어요.')}for(const f of chosen){if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>10*1024*1024){$('#diaryImages').value='';return toast('JPG, PNG, WebP 사진을 장당 10MB 이하로 선택해 주세요.')}}state.newDiaryFiles.push(...chosen.map(file=>({file,url:URL.createObjectURL(file)})));$('#diaryImages').value='';renderDiaryFiles()}
  function resetDiary(clearDraft=true){const key=diaryDraftKey();clearTimeout(state.diaryDraftTimer);state.diaryDraftTimer=null;state.diaryEdit=null;clearDiaryFiles();$('#diaryDate').value=DB.today();$('#diaryMood').value='';$('#diaryTitle').value='';$('#diaryBody').value='';$('#diarySave').textContent='일기 저장';$('#diaryCancel').classList.add('hidden');$('#diaryDraftState').textContent='임시저장 준비';renderDiaryFiles();syncDiaryComposer();return clearDraft&&DB.user()?queueDiaryDraft(()=>Drafts.del(key)).catch(()=>{}):Promise.resolve()}
  function diaryFilters(){return{query:$('#diarySearch').value,date:$('#diarySearchDate').value,mood:$('#diarySearchMood').value}}
  function renderDiary(){const all=state.records.filter(r=>r.category==='일상'),filters=diaryFilters(),active=Object.values(filters).some(Boolean),rows=Diary.filterRows(all,filters),pubs=publishedMap('diary'),composing=!$('#diaryComposer').classList.contains('hidden');$('#diarySearchSummary').textContent=active?`검색 결과 ${rows.length}개`:`전체 ${all.length}개`;$('#diarySearchDateText').textContent=filters.date?DiaryUI.shortDate(filters.date):'날짜';$('#diarySearchCard').classList.toggle('hidden',composing||!all.length);const host=$('#diaryList');host.innerHTML=rows.length?rows.map(r=>DiaryUI.card(r,{published:pubs.has(r.id),urlOf:id=>state.recordUrls.get(id)||''})).join(''):DiaryUI.empty(all.length&&active?'search':'none');activateCollapsibleText(host)}
  // Stitch 일기 composer: opens in place of the top row and search card; the hidden #diaryMood select keeps the stored mood text.
  function syncDiaryComposer(){$('#diaryComposerTitle').textContent=state.diaryEdit?'일기 수정':'새 일기';$('#diarySave').textContent=state.diaryEdit?'수정 저장':'일기 저장';$('#diaryDateText').textContent=DiaryUI.dateLabel($('#diaryDate').value)||'날짜 선택';DiaryUI.syncMood($('#diaryMood'),$('#diaryMoodChips'))}
  function openDiaryComposer(){$('#diaryComposer').classList.remove('hidden');$('#diaryTopRow').classList.add('hidden');$('#diarySearchCard').classList.add('hidden');syncDiaryComposer()}
  function closeDiaryComposer(){$('#diaryComposer').classList.add('hidden');$('#diaryTopRow').classList.remove('hidden');renderDiary()}
  async function openNewDiary(){if(state.diaryEdit){try{await preserveDiaryDraft()}catch{toast('수정 중인 임시저장을 보관하지 못했습니다. 다시 시도해 주세요.');return}await resetDiary(false);await restoreDiaryDraft()}openDiaryComposer();$('#diaryComposer').scrollIntoView({behavior:'smooth',block:'start'});$('#diaryTitle').focus({preventScroll:true})}
  // × keeps a new diary's autosaved draft; while editing it works like 취소.
  async function closeDiary(){if(state.diaryEdit){await resetDiary(true);await restoreDiaryDraft()}closeDiaryComposer()}
  function resetDiarySearch(){$('#diarySearch').value='';$('#diarySearchDate').value='';$('#diarySearchMood').value='';renderDiary();$('#diarySearch').focus()}
  async function loadDiary(){if(!$('#diaryDate').value)$('#diaryDate').value=DB.today();const rows=(await recordsForSimplePages()).filter(r=>r.category==='일상');await prepareRecordUrls(rows);renderDiary();await restoreDiaryDraft()}
  async function startDiaryEdit(id){const r=state.records.find(x=>x.id===id);if(!r)return;try{await preserveDiaryDraft()}catch{toast('작성 중인 임시저장을 보관하지 못했습니다. 다시 시도해 주세요.');return}if(state.diaryEdit?.id!==id)clearDiaryFiles();state.diaryEdit=r;$('#diaryDate').value=r.entry_date;$('#diaryMood').value=r.mood||'';$('#diaryTitle').value=r.title||'';$('#diaryBody').value=r.body||'';$('#diarySave').textContent='수정 저장';$('#diaryCancel').classList.remove('hidden');$('#diaryDraftState').textContent='기존 일기 수정 중';renderDiaryFiles();await restoreDiaryDraft(id);openDiaryComposer();$('#diaryComposer').scrollIntoView({behavior:'smooth',block:'start'})}
  async function saveDiary(){const body=$('#diaryBody').value.trim(),title=$('#diaryTitle').value.trim(),files=state.newDiaryFiles.map(x=>x.file),existing=state.diaryEdit?.record_media?.length||0;if(!body&&!title&&!files.length&&!existing)return toast('일기 내용이나 사진을 남겨 주세요.');const btn=$('#diarySave'),wasEdit=!!state.diaryEdit;setBusy(btn,true,files.length?'사진 업로드 중…':'저장 중…');let row=null;try{const payload={category:'일상',mood:$('#diaryMood').value,entry_date:$('#diaryDate').value||DB.today(),title,body,tags:['일기']};row=wasEdit?await withError(()=>DB.updateRecord(state.diaryEdit.id,payload),'일기 수정'):await withError(()=>DB.createRecord(payload),'일기 저장');if(files.length)await withError(()=>Storage.uploadRecordImages(row.id,files,existing),'일기 사진 업로드');await resetDiary(true);closeDiaryComposer();await loadDiary();toast(wasEdit?'일기를 수정했습니다.':'일기를 저장했습니다.')}catch(e){if(row&&!wasEdit)toast('일기는 저장됐지만 사진 업로드를 마치지 못했습니다. 일기에서 다시 수정해 주세요.')}finally{setBusy(btn,false);syncDiaryComposer()}}
  async function removeDiaryMedia(id){const r=state.diaryEdit,m=r?.record_media?.find(x=>x.id===id);if(!m||!confirm('이 사진을 일기에서 삭제할까요?'))return;await withError(()=>Storage.removeRecordMedia(m),'일기 사진 삭제');await loadDiary();startDiaryEdit(r.id);toast('사진을 삭제했습니다.')}

  function bookMeta(record,prefix){return (record.tags||[]).find(t=>t.startsWith(`${prefix}:`))?.slice(prefix.length+1)||''}
  // '저자:미입력' is how older entries stored a blank author.
  const bookAuthor=r=>{const author=bookMeta(r,'저자');return author==='미입력'?'':author};
  async function loadBooks(){await recordsForSimplePages();renderBooks();await restoreBookDraft()}
  function renderBooks(){
    const all=state.records.filter(r=>r.category==='독서'),q=$('#bookSearch').value.trim().toLowerCase(),status=$('#bookFilter').value,pubs=publishedMap('book'),composing=!$('#bookComposer').classList.contains('hidden');
    const rows=all.filter(r=>(!status||bookMeta(r,'상태')===status)&&(!q||[r.title,bookAuthor(r),r.body].join(' ').toLowerCase().includes(q))).sort((a,b)=>String(b.entry_date).localeCompare(String(a.entry_date)));
    $('#bookSummary').textContent=q?`검색 결과 ${rows.length}권`:status?`${status} ${rows.length}권`:`전체 ${all.length}권`;$('#bookSearchCard').classList.toggle('hidden',composing||!all.length);
    const host=$('#bookList');host.innerHTML=rows.length?rows.map(r=>BookUI.card(r,{author:bookAuthor(r),status:bookMeta(r,'상태'),rating:bookMeta(r,'평점'),audience:pubs.get(r.id)?.audience||''})).join(''):BookUI.empty(!all.length?'none':q?'search':'status');activateCollapsibleText(host);
  }
  const bookDraftKey=(id=state.bookEdit?.id)=>`book:${DB.user()?.id||'guest'}${id?`:edit:${id}`:''}`;
  function bookDraftPayload(){return{title:$('#bookTitle').value,author:$('#bookAuthor').value,status:$('#bookStatus').value,rating:$('#bookRating').value,body:$('#bookNote').value,updated_at:Date.now()}}
  function queueBookDraft(task){const pending=(state.bookDraftWrite||Promise.resolve()).catch(()=>{}).then(task);state.bookDraftWrite=pending;return pending}
  function scheduleBookDraft(){clearTimeout(state.bookDraftTimer);const key=bookDraftKey(),payload=bookDraftPayload();$('#bookDraftState').textContent='임시저장 중…';state.bookDraftTimer=setTimeout(async()=>{try{await queueBookDraft(()=>Drafts.set(key,payload));if(key===bookDraftKey())$('#bookDraftState').textContent='이 기기에 임시저장됨'}catch{if(key===bookDraftKey())$('#bookDraftState').textContent='임시저장 실패'}},650)}
  async function preserveBookDraft(){clearTimeout(state.bookDraftTimer);state.bookDraftTimer=null;await queueBookDraft(()=>Drafts.set(bookDraftKey(),bookDraftPayload()))}
  async function restoreBookDraft(id=null){try{await (state.bookDraftWrite||Promise.resolve()).catch(()=>{});const d=await Drafts.get(bookDraftKey(id));if(!d||state.bookEdit?.id!==(id||undefined))return;if(id||(!$('#bookTitle').value&&!$('#bookAuthor').value&&!$('#bookNote').value)){$('#bookTitle').value=d.title||'';$('#bookAuthor').value=d.author||'';$('#bookStatus').value=d.status||'읽고 싶음';$('#bookRating').value=d.rating||'';$('#bookNote').value=d.body||'';syncBookComposer();if(d.title||d.author||d.body)$('#bookDraftState').textContent='이전 임시저장을 복원했습니다.'}}catch{}}
  function setBookTitleError(on){$('#bookTitleError').classList.toggle('hidden',!on);$('#bookTitle').setAttribute('aria-invalid',String(on))}
  // Stitch 독서록 composer: opens in place of the top row and search card.
  function syncBookComposer(){$('#bookComposerTitle').textContent=state.bookEdit?'독서록 수정':'새 책';$('#bookSave').textContent=state.bookEdit?'수정 저장':'저장';$('#bookCancel').classList.toggle('hidden',!state.bookEdit);BookUI.syncStatus($('#bookStatus'),$('#bookStatusButtons'));BookUI.syncRating($('#bookRating'),$('#bookStars'),$('#bookRatingClear'))}
  function openBookComposer(){$('#bookComposer').classList.remove('hidden');$('#bookTopRow').classList.add('hidden');$('#bookSearchCard').classList.add('hidden');syncBookComposer();$('#bookComposer').scrollIntoView({behavior:'smooth',block:'start'})}
  function closeBookComposer(){$('#bookComposer').classList.add('hidden');$('#bookTopRow').classList.remove('hidden');renderBooks()}
  function resetBook(clearDraft=true){const key=bookDraftKey();clearTimeout(state.bookDraftTimer);state.bookDraftTimer=null;state.bookEdit=null;$('#bookTitle').value='';$('#bookAuthor').value='';$('#bookNote').value='';$('#bookStatus').value='읽고 싶음';$('#bookRating').value='';$('#bookDraftState').textContent='임시저장 준비';setBookTitleError(false);syncBookComposer();return clearDraft&&DB.user()?queueBookDraft(()=>Drafts.del(key)).catch(()=>{}):Promise.resolve()}
  async function openNewBook(){if(state.bookEdit){try{await preserveBookDraft()}catch{toast('수정 중인 임시저장을 보관하지 못했습니다. 다시 시도해 주세요.');return}await resetBook(false);await restoreBookDraft()}openBookComposer();$('#bookTitle').focus({preventScroll:true})}
  // × keeps a new book's autosaved draft; while editing it works like 취소 and brings that draft back.
  async function closeBook(){if(state.bookEdit){await resetBook(true);await restoreBookDraft()}else setBookTitleError(false);closeBookComposer()}
  function resetBookSearch(){$('#bookSearch').value='';$('#bookFilter').value='';renderBooks()}
  async function startBookEdit(id){const r=state.records.find(x=>x.id===id);if(!r)return;try{await preserveBookDraft()}catch{toast('작성 중인 임시저장을 보관하지 못했습니다. 다시 시도해 주세요.');return}state.bookEdit=r;$('#bookTitle').value=r.title||'';$('#bookAuthor').value=bookAuthor(r);$('#bookStatus').value=bookMeta(r,'상태')||'읽고 싶음';$('#bookRating').value=bookMeta(r,'평점');$('#bookNote').value=r.body||'';$('#bookDraftState').textContent='기존 독서록 수정 중';setBookTitleError(false);await restoreBookDraft(id);openBookComposer()}
  async function saveBook(){
    const title=$('#bookTitle').value.trim(),author=$('#bookAuthor').value.trim(),note=$('#bookNote').value.trim(),status=$('#bookStatus').value,rating=$('#bookRating').value;if(!title){setBookTitleError(true);$('#bookTitle').focus();return}
    const btn=$('#bookSave'),wasEdit=!!state.bookEdit,kept=(state.bookEdit?.tags||[]).filter(t=>!/^(저자|상태|평점):/.test(t)),payload={category:'독서',entry_date:state.bookEdit?.entry_date||DB.today(),title,body:note,tags:[...(author?[`저자:${author}`]:[]),`상태:${status}`,...(rating?[`평점:${rating}`]:[]),...kept]};
    setBusy(btn,true,'저장 중…');try{if(wasEdit)await withError(()=>DB.updateRecord(state.bookEdit.id,payload),'독서록 수정');else await withError(()=>DB.createRecord(payload),'독서록 저장');await resetBook(true);closeBookComposer();await loadBooks();toast(wasEdit?'독서록을 수정했습니다.':'독서록을 저장했습니다.')}finally{setBusy(btn,false);syncBookComposer()}
  }

  async function deleteSimpleRecord(id,returnPage){if(!confirm('이 항목과 첨부 파일을 삭제할까요?'))return;const r=state.records.find(x=>x.id===id),paths=(r?.record_media||[]).map(m=>m.storage_path);await withError(()=>DB.deleteRecord(id),'항목 삭제');if(paths.length)await Storage.removePrivatePaths(paths).catch(e=>console.warn('첨부 파일 정리 실패',e));if(returnPage==='diary')await loadDiary();else{if(state.bookEdit?.id===id){await resetBook(true);closeBookComposer()}await loadBooks()}toast('삭제했습니다.')}
  async function openRecordPage(id){await route('records');await startRecordEdit(id)}

  // 검색: its own index, so the other pages' lists stay untouched. Coming back from a result keeps the results and the scroll position.
  async function loadGlobalSearch(back=false){
    const search=state.search,seq=++search.seq;if(!back){search.kind='all';search.limit=SearchUI.PAGE;search.scroll=0}if(search.status!=='ready')search.status='loading';renderGlobalSearch();if(back)window.scrollTo({top:search.scroll,behavior:'instant'});
    try{const [records,events,ideas,finance]=await withError(()=>Promise.all([DB.listRecords(),DB.listEventsForMonth('2000-01-01','2100-12-31'),DB.listIdeas(),DB.listFinance()]),'통합 검색 준비');if(seq!==search.seq)return;search.items=SearchUI.build({records,events,ideas,finance});search.status='ready'}catch{if(seq!==search.seq)return;if(search.status!=='ready')search.status='error'}
    renderGlobalSearch();
  }
  function renderGlobalSearch(){
    const search=state.search,query=$('#globalSearch').value,shown=SearchUI.view({...search,query,today:DB.today()});if(search.status==='ready')search.kind=shown.kind;
    $('#globalSearchResults').innerHTML=shown.html;$('#globalSearchStatus').textContent=shown.say;$('#globalSearchClear').classList.toggle('hidden',!query);
  }
  function handleSearchClick(e){
    const search=state.search,open=e.target.closest('[data-search-open]'),kind=e.target.closest('[data-search-kind]');
    if(open){void openSearchItem(open.dataset.searchOpen);return}
    if(kind){search.kind=kind.dataset.searchKind;search.limit=SearchUI.PAGE;renderGlobalSearch();$('[data-search-kind="'+search.kind+'"]')?.focus({preventScroll:true});return}
    if(e.target.closest('[data-search-more]')){const from=search.limit;search.limit+=SearchUI.PAGE;renderGlobalSearch();$$('#globalSearchResults [data-search-open]')[from]?.focus({preventScroll:true});return}
    if(e.target.closest('[data-search-retry]')){void loadGlobalSearch(true);return}
    if(e.target.closest('#globalSearchClear')){$('#globalSearch').value='';search.kind='all';search.limit=SearchUI.PAGE;renderGlobalSearch();$('#globalSearch').focus()}
  }
  // Opens the page a result lives on with its filters cleared, then brings that item into view.
  async function openSearchItem(key){
    const [kind,id]=key.split(':'),item=state.search.items.find(x=>x.kind===kind&&String(x.id)===id);if(!item)return;
    const clear=(...ids)=>ids.forEach(x=>{$('#'+x).value=''}),page=SearchUI.KINDS[kind].page,css=CSS.escape(id);state.search.scroll=window.scrollY;
    const month=()=>new Date(Number(item.date.slice(0,4)),Number(item.date.slice(5,7))-1,1);
    if(kind==='diary')clear('diarySearch','diarySearchDate','diarySearchMood');
    else if(kind==='record'){clear('recordSearch');$('#recordFilter').value='전체'}
    else if(kind==='book')clear('bookSearch','bookFilter');
    else if(kind==='idea')clear('labSearch');
    else if(kind==='event'){state.calendarView=month();state.selectedDay=new Date(item.date+'T00:00:00')}
    else{clear('financeSearchName','financeSearchDate','financeSearchType','financeSearchCategory');state.financeView=month();state.financeTarget=item.id;$('#financeListPanel').open=true}
    await route(page);if(state.page!==page)return;
    const el={diary:()=>$('[data-diary-card="'+css+'"]'),record:()=>$('[data-record-card="'+css+'"]'),book:()=>$('[data-book-card="'+css+'"]'),idea:()=>$('[data-idea-card="'+css+'"]')||(String(state.ideaEdit?.id)===id?$('#ideaComposer'):null),event:()=>$('#selectedEvents [data-event-toggle="'+css+'"]')?.closest('.rounded-xl'),finance:()=>$('#transactionList [data-edit-finance="'+css+'"]')?.closest('.rounded-xl')}[kind]();
    if(!el)return toast('찾은 글을 열지 못했습니다. 지워졌거나 아직 불러오지 못했습니다.');
    el.scrollIntoView({behavior:'instant',block:el.offsetHeight<window.innerHeight*.6?'center':'start'});el.tabIndex=-1;el.focus({preventScroll:true});el.classList.add('search-target');setTimeout(()=>el.classList.remove('search-target'),1800);
  }

  // 오늘 일정·남은 할 일 live only on this device: their read marks are kept per item, and each key carries its date.
  function readNotificationKey(){return `lab:notifications-read-keys:${DB.user()?.id||'guest'}`}
  function readNotificationKeys(){try{return new Set(JSON.parse(localStorage.getItem(readNotificationKey())||'[]'))}catch{return new Set()}}
  function rememberRead(keys){const items=readNotificationKeys();keys.forEach(key=>{items.delete(key);items.add(key)});localStorage.setItem(readNotificationKey(),JSON.stringify([...items].slice(-300)))}
  function dismissedNotificationKey(){return `lab:notifications-dismissed:${DB.user()?.id||'guest'}`}
  function dismissedNotifications(){try{return new Set(JSON.parse(localStorage.getItem(dismissedNotificationKey())||'[]'))}catch{return new Set()}}
  function rememberDismissed(key){const items=dismissedNotifications();items.add(key);localStorage.setItem(dismissedNotificationKey(),JSON.stringify([...items].slice(-300)))}
  async function notificationSources(){
    const day=DB.today(),communityEnabled=Notify?.settings().communityEnabled!==false,[data,todos,messages,activity]=await Promise.all([DB.dashboard(day),DB.listTodos(day),DB.operatorMessages(),communityEnabled?DB.activityNotifications():Promise.resolve([])]),dismissed=dismissedNotifications(),seen=readNotificationKeys(),today=[],news=[];
    const addToday=item=>{if(!dismissed.has(item.key))today.push({...item,group:'today',action:'today',read:seen.has(item.key)})};
    for(const event of data.events.filter(e=>!e.done))addToday({key:`event:${day}:${event.id}`,icon:'event',title:'오늘 일정',body:event.name});
    const undone=todos.filter(x=>!x.completed);if(undone.length)addToday({key:`todos:${day}`,icon:'todos',title:'남은 할 일',body:`완료하지 않은 할 일이 ${undone.length}개 있습니다.`});
    for(const x of messages){if(communityEnabled&&x.title?.startsWith('제보 답변 ·'))continue;const key=`operator:${x.id}`,answer=!!x.title?.includes('답변');if(!dismissed.has(key))news.push({key,icon:answer?'reply':'notice',title:x.title||'공지',body:x.body,createdAt:x.created_at,read:!!x.read,action:answer?'contact':'notifications',operatorId:x.id})}
    for(const x of activity.filter(x=>!x.dismissed)){const comment=x.kind==='comment';news.push({key:x.notification_key,icon:comment?'comment':'reply',title:String(x.title||'').replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u,''),body:x.body,createdAt:x.created_at,read:!!x.read,action:comment?'publication':'contact',publicationId:x.publication_id,contactId:x.contact_id})}
    news.sort((a,b)=>new Date(b.createdAt||0)-new Date(a.createdAt||0));return{items:[...today,...news],messages,activity};
  }
  function setNotificationBadge(show){$('#notificationBadge')?.classList.toggle('hidden',!show);$('#todayNotificationDot')?.classList.toggle('hidden',!show)}
  async function refreshNotificationBadge(){try{const {items}=await notificationSources();setNotificationBadge(items.some(x=>!x.read))}catch(error){console.warn('알림 뱃지 확인 실패',error)}}
  // Opening the page reads nothing: a tap reads one notification, 모두 읽음 reads the rest.
  async function loadNotifications(){const source=await withError(notificationSources,'알림 불러오기');state.notifications=source.items;state.operatorUnread=source.messages.filter(x=>!x.read).map(x=>x.id);renderNotifications()}
  function syncNotificationSummary(){const items=state.notifications||[],unread=items.some(x=>!x.read);$('#notificationSummary').textContent=NoticeUI.summary(items);$('#notificationReadAll').classList.toggle('hidden',!unread);setNotificationBadge(unread)}
  function renderNotifications(){const host=$('#notificationList');host.innerHTML=NoticeUI.list(state.notifications||[]);activateCollapsibleText(host);syncNotificationSummary()}
  async function readAllNotifications(){const btn=$('#notificationReadAll');btn.disabled=true;try{await withError(()=>Promise.all([DB.readOperatorMessages(state.operatorUnread||[]),DB.readAllActivityNotifications()]),'알림 읽음 저장');rememberRead((state.notifications||[]).filter(x=>x.group==='today').map(x=>x.key));await loadNotifications();toast('알림을 모두 읽었습니다.')}catch{}finally{btn.disabled=false}}
  async function readNotification(item,row){if(!item||item.read)return;try{if(item.group==='today')rememberRead([item.key]);else if(item.operatorId){await DB.readOperatorMessages([item.operatorId]);state.operatorUnread=(state.operatorUnread||[]).filter(id=>id!==item.operatorId)}else await DB.markNotification(item.key,false);item.read=true;NoticeUI.markRead(row);syncNotificationSummary()}catch(error){console.warn('알림 읽음 저장 실패',error)}}
  function notificationCommentHtml(c,replies=[]){return NoticeUI.comment(c,{avatar:avatarMarkup(c.display_name,c.avatar_path,'comment-avatar',c.avatar_frame_tier,c.avatar_frame_color,c.avatar_crown_color),badge:Shelter.titleBadge(c.active_title),reply:!!c.parent_id})+replies.map(r=>notificationCommentHtml(r)).join('')}
  async function openNotificationPublication(publicationId){const [publication,comments]=await withError(()=>Promise.all([DB.ownPublication(publicationId),DB.comments(publicationId)]),'광장 게시글 불러오기');if(!publication)return toast('게시글을 찾을 수 없습니다.');const host=$('#notificationPublicationDetail'),roots=comments.filter(c=>!c.parent_id),children=new Map();comments.filter(c=>c.parent_id).forEach(c=>children.set(c.parent_id,[...(children.get(c.parent_id)||[]),c]));host.innerHTML=NoticeUI.post(publication,{source:sourceLabel(publication.source_type),count:comments.length,comments:roots.map(c=>notificationCommentHtml(c,children.get(c.id)||[])).join('')});activateCollapsibleText(host);openModal('notificationPublicationModal');host.parentElement.scrollTop=0}
  async function openDiaryFromNotification(){await route('diary');await openNewDiary()}
  async function handleNotificationAction(action={}){const type=action.type||action.action;if(type==='today')return route('today');if(type==='diary')return openDiaryFromNotification();if(type==='publication'&&action.publicationId)return openNotificationPublication(action.publicationId);if(type==='contact'){state.help.contact.want=action.contactId||'';return route('contact')}}
  async function activateNotification(row){const item=(state.notifications||[]).find(x=>x.key===row.dataset.notificationKey);if(!item)return;const reading=readNotification(item,row);if(item.action==='notifications'){row.querySelector('[data-toggle-copy]:not(.hidden)')?.click();return reading}await reading;if(item.action==='publication')await openNotificationPublication(item.publicationId);else await handleNotificationAction({type:item.action,contactId:item.contactId})}
  async function deleteNotification(row){const item=(state.notifications||[]).find(x=>x.key===row.dataset.notificationKey);if(!item)return;try{if(item.key.startsWith('comment:')||item.key.startsWith('support:'))await withError(()=>DB.markNotification(item.key,true),'알림 삭제');else rememberDismissed(item.key);state.notifications=state.notifications.filter(x=>x!==item);renderNotifications()}catch{}}

  // 문의 and 버그 제보 share one list: 20 rows at a time, and a row opens its own text together with the replies.
  function renderHelp(kind){$(`#${kind}List`).innerHTML=HelpUI.list({kind,...state.help[kind]})}
  async function loadHelp(kind){
    const guest=isGuest(),want=state.help[kind].want||'';
    $(`#page-${kind} [data-help-guest]`).classList.toggle('hidden',!guest);[`#${kind}Form`,`#${kind}Sent`].forEach(id=>$(id).classList.toggle('hidden',guest));if(guest)return;
    const view=state.help[kind]={status:'loading',rows:[],more:false,open:'',replies:{}},current=()=>state.help[kind]===view;renderHelp(kind);
    try{
      await addTickets(kind,view);
      // A reply notification opens its own message, even when it is further down the list.
      for(let page=0;want&&current()&&view.more&&page<10&&!view.rows.some(row=>row.id===want);page++)await addTickets(kind,view);
      if(!current())return;view.status='ready';
    }catch(error){console.error('보낸 내용 불러오기',error);if(!current())return;view.status=view.rows.length?'ready':'error'}
    if(want&&view.rows.some(row=>row.id===want)){await openTicket(kind,want);if(current()&&state.page===kind)$(`[data-ticket="${want}"]`)?.scrollIntoView({block:'center'})}else renderHelp(kind);
  }
  async function addTickets(kind,view){const rows=await DB.myTickets(kind,view.rows.length),known=new Set(view.rows.map(row=>row.id));view.more=rows.length>20;view.rows.push(...rows.slice(0,20).filter(row=>!known.has(row.id)))}
  async function moreTickets(kind,button){const view=state.help[kind];setBusy(button,true,'불러오는 중이에요.');try{await withError(()=>addTickets(kind,view),'목록 더 보기');if(state.help[kind]===view)renderHelp(kind)}catch{setBusy(button,false)}}
  async function openTicket(kind,id){const view=state.help[kind];view.open=view.open===id?'':id;renderHelp(kind);if(view.open)await loadReplies(kind,id)}
  async function loadReplies(kind,id,more=false){
    const view=state.help[kind],before=more?view.replies[id].rows:[];if(!more){view.replies[id]={status:'loading'};renderHelp(kind)}
    try{const rows=await DB.mySupportReplies(id,before.length);view.replies[id]={status:'ready',rows:[...before,...rows.slice(0,50)],more:rows.length>50}}
    catch(error){console.error('답변 불러오기',error);if(more)toast('답변을 불러오지 못했어요.');else view.replies[id]={status:'error'}}
    if(state.help[kind]===view)renderHelp(kind);
  }
  function handleHelpClick(event){
    const kind=event.currentTarget.dataset.helpList,button=event.target.closest('button');if(!button)return;
    const id=button.closest('[data-ticket]')?.dataset.ticket;
    if(button.matches('[data-ticket-toggle]'))openTicket(kind,id).then(()=>{},()=>{});
    else if(button.matches('[data-ticket-more]'))moreTickets(kind,button);
    else if(button.matches('[data-ticket-reload]'))loadHelp(kind);
    else if(button.matches('[data-reply-retry]'))loadReplies(kind,id);
    else if(button.matches('[data-reply-more]')){button.disabled=true;loadReplies(kind,id,true)}
  }
  function helpError(kind,field,on){const input=$(`#${kind}${field}`);on?input.setAttribute('aria-invalid','true'):input.removeAttribute('aria-invalid');$(`#${kind}${field}Error`).classList.toggle('hidden',!on)}
  function syncHelpForm(event){const kind=event.currentTarget.dataset.helpForm;$(`#${kind}Count`).textContent=`${$(`#${kind}Body`).value.length}/3000`;for(const field of ['Title','Body'])if($(`#${kind}${field}`).value.trim())helpError(kind,field,false)}
  async function submitHelp(event){
    event.preventDefault();const form=event.currentTarget,kind=form.dataset.helpForm,button=$(`#${kind}Submit`);if(button.disabled)return;
    const title=$(`#${kind}Title`).value.trim(),body=$(`#${kind}Body`).value.trim();helpError(kind,'Title',!title);helpError(kind,'Body',!body);
    if(!title||!body){$(`#${kind}${title?'Body':'Title'}`).focus();return}
    setBusy(button,true,'보내는 중…');
    try{await withError(()=>kind==='bug'?DB.submitBugReport(title,body,$('#bugScreen').value):DB.submitContact(title,body),kind==='bug'?'버그 제보':'운영자 문의')}catch{return}finally{setBusy(button,false)}
    form.reset();$(`#${kind}Count`).textContent='0/3000';toast(kind==='bug'?'제보를 보냈어요. 고맙습니다.':'문의를 보냈어요.');await loadHelp(kind);
  }

  const recordDraftKey=(id=state.recordEdit?.id)=>`record:${DB.user()?.id||'guest'}${id?`:edit:${id}`:''}`;
  function draftPayload(){return{category:'생각',mood:'',entry_date:$('#recordDate').value||DB.today(),title:'',body:$('#recordBody').value,tags:$('#recordTags').value,edit_id:state.recordEdit?.id||null,updated_at:Date.now()}}
  function queueRecordDraft(task){const pending=(state.recordDraftWrite||Promise.resolve()).catch(()=>{}).then(task);state.recordDraftWrite=pending;return pending}
  function scheduleDraft(){clearTimeout(state.draftTimer);const key=recordDraftKey(),payload=draftPayload();$('#draftState').textContent='임시저장 중…';state.draftTimer=setTimeout(async()=>{try{await queueRecordDraft(()=>Drafts.set(key,payload));if(key===recordDraftKey())$('#draftState').textContent='이 기기에 임시저장됨'}catch{if(key===recordDraftKey())$('#draftState').textContent='임시저장 실패'}},650)}
  async function preserveRecordDraft(){clearTimeout(state.draftTimer);state.draftTimer=null;await queueRecordDraft(()=>Drafts.set(recordDraftKey(),draftPayload()))}
  async function restoreDraft(id=null){try{await (state.recordDraftWrite||Promise.resolve()).catch(()=>{});const key=recordDraftKey(id),d=await Drafts.get(key);if(!id&&d?.edit_id){await queueRecordDraft(()=>Drafts.set(recordDraftKey(d.edit_id),d));await queueRecordDraft(()=>Drafts.del(key));return}if(!d||state.recordEdit?.id!==(id||undefined)||(d.edit_id||null)!==(id||null)||(!d.body&&!d.tags))return;if(id||!$('#recordBody').value){$('#recordDate').value=d.entry_date||DB.today();$('#recordBody').value=d.body||'';$('#recordTags').value=d.tags||'';syncRecordComposer();$('#draftState').textContent='이전 임시저장을 복원했습니다.'}}catch{}}
  function clearPreviewUrls(){state.newRecordFiles.forEach(x=>{if(x.url)URL.revokeObjectURL(x.url)});state.newRecordFiles=[]}
  function renderNewRecordFiles(){const saved=state.recordEdit?.record_media||[],total=saved.length+state.newRecordFiles.length,host=$('#recordPhotoPreview');host.innerHTML=RecordUI.thumbs(saved,state.newRecordFiles,id=>state.recordUrls.get(id)||'');host.classList.toggle('hidden',!total);$('#recordPhotoAddText').textContent=total?`사진 추가 ${total}/${cfg.RECORD_IMAGE_LIMIT}`:'사진 추가'}
  function previewRecordFiles(){const files=[...$('#recordImages').files];if((state.recordEdit?.record_media?.length||0)+state.newRecordFiles.length+files.length>cfg.RECORD_IMAGE_LIMIT){toast(`사진은 최대 ${cfg.RECORD_IMAGE_LIMIT}장까지 선택할 수 있어요.`);$('#recordImages').value='';return}if(files.some(f=>f.size>cfg.MAX_IMAGE_BYTES)){toast('12MB를 넘는 사진이 있습니다.');$('#recordImages').value='';return}state.newRecordFiles=[...state.newRecordFiles,...files.map(file=>({file,url:URL.createObjectURL(file)}))];$('#recordImages').value='';renderNewRecordFiles()}
  function resetRecordComposer(clearDraft=true){const key=recordDraftKey();clearTimeout(state.draftTimer);state.draftTimer=null;state.recordEdit=null;clearPreviewUrls();$('#recordImages').value='';$('#recordDate').value=DB.today();$('#recordBody').value='';$('#recordTags').value='';$('#recordComposerTitle').textContent='새 기록';$('#recordCancelEdit').classList.add('hidden');$('#recordSave').textContent='저장';$('#draftState').textContent='임시저장 준비';renderNewRecordFiles();syncRecordComposer();return clearDraft&&DB.user()?queueRecordDraft(()=>Drafts.del(key)).catch(()=>{}):Promise.resolve()}
  async function loadRecords(){
    if(!$('#recordDate').value)$('#recordDate').value=DB.today();const records=await withError(()=>DB.listRecords(),'기록 불러오기');state.records=records;state.ownPublications=cfg.COMMUNITY_ENABLED?await DB.listOwnPublications().catch(()=>[]):[];await migrateLocalFavorites();await prepareRecordUrls(records);renderRecords();await restoreDraft();
  }
  // One signing request covers up to 200 photos, so a long list does not send one request per photo.
  async function signMedia(target,media){target.clear();if(!media.length)return;const urls=await Storage.signedPrivateMany(media.map(m=>m.storage_path));for(const m of media)target.set(m.id,urls.get(m.storage_path)||'')}
  function prepareRecordUrls(records){return signMedia(state.recordUrls,records.flatMap(r=>(r.record_media||[]).slice(0,6)))}
  function publishedMap(type){return new Map(state.ownPublications.filter(p=>p.source_type===type).map(p=>[p.source_id,p]))}
  // Favorites are stored on the record (records.favorite) so they follow the account across devices and backups.
  // Older versions kept them in this device's localStorage; they are moved to the server once and the local key is removed.
  function favoriteKey(){return `lab:favorites:${DB.user()?.id||'guest'}`}
  function favoriteIds(){return new Set(state.records.filter(r=>r.favorite).map(r=>r.id))}
  async function migrateLocalFavorites(){let ids=[];try{ids=JSON.parse(localStorage.getItem(favoriteKey())||'[]')}catch{ids=[]}if(!Array.isArray(ids)||!ids.length){try{localStorage.removeItem(favoriteKey())}catch{}return}const known=new Map(state.records.map(r=>[r.id,r]));for(const id of ids.filter(x=>typeof x==='string')){const r=known.get(id);if(r?.favorite)continue;try{const saved=await DB.setRecordFavorite(id,true);if(r&&saved)r.favorite=true}catch(error){console.warn('즐겨찾기 이전 실패',error);return}}try{localStorage.removeItem(favoriteKey())}catch{}}
  const favoriteInFlight=new Set();
  async function toggleFavorite(id){const r=state.records.find(x=>x.id===id);if(!r||favoriteInFlight.has(id))return;const next=!r.favorite;r.favorite=next;renderRecords();favoriteInFlight.add(id);try{await withError(()=>DB.setRecordFavorite(id,next),'즐겨찾기 저장')}catch{r.favorite=!next;renderRecords()}finally{favoriteInFlight.delete(id)}}
  function renderRecords(){
    const q=$('#recordSearch').value.trim().toLowerCase(),filter=$('#recordFilter').value,sort=$('#recordSort')?.value||'newest',pubs=publishedMap('record'),favs=favoriteIds();let rows=state.records.filter(r=>r.category!=='일상'&&r.category!=='독서').filter(r=>(filter!=='즐겨찾기'||favs.has(r.id))&&(!q||[r.body,(r.tags||[]).join(' ')].join(' ').toLowerCase().includes(q)));rows.sort((a,b)=>sort==='oldest'?String(a.entry_date).localeCompare(String(b.entry_date))||String(a.created_at).localeCompare(String(b.created_at)):String(b.entry_date).localeCompare(String(a.entry_date))||String(b.created_at).localeCompare(String(a.created_at)));
    const all=state.records.filter(r=>r.category!=='일상'&&r.category!=='독서').length,onlyFav=filter==='즐겨찾기',composing=!$('#recordComposer').classList.contains('hidden');$('#recordSummary').textContent=q?`검색 결과 ${rows.length}개`:onlyFav?`즐겨찾기 ${rows.length}개`:`전체 ${all}개`;$('#recordSearchCard').classList.toggle('hidden',composing||!all);RecordUI.syncFilter($('#recordFilter'),$('#recordFilterTabs'));
    const host=$('#recordList');host.innerHTML=rows.length?rows.map(r=>RecordUI.card(r,{audience:pubs.get(r.id)?.audience||'',favorite:favs.has(r.id),urlOf:id=>state.recordUrls.get(id)||''})).join(''):RecordUI.empty(!all?'none':q?'search':'favorites');activateCollapsibleText(host);
  }
  async function startRecordEdit(id){const r=state.records.find(x=>x.id===id);if(!r||r.category==='일상'||r.category==='독서')return;try{await preserveRecordDraft()}catch{toast('작성 중인 임시저장을 보관하지 못했습니다. 다시 시도해 주세요.');return}
    // Reopening the same record (after deleting or moving a saved photo) keeps the photos picked but not uploaded yet.
    if(state.recordEdit?.id!==id)clearPreviewUrls();state.recordEdit=r;$('#recordCancelEdit').classList.remove('hidden');$('#recordSave').textContent='수정 저장';$('#recordDate').value=r.entry_date;$('#recordBody').value=r.body||'';$('#recordTags').value=(r.tags||[]).join(', ');$('#draftState').textContent='기존 기록 수정 중';renderNewRecordFiles();await restoreDraft(id);openRecordComposer();$('#recordComposer').scrollIntoView({behavior:'smooth',block:'start'})}
  // Stitch 기록 composer: opens in place of the top row and search card.
  function syncRecordComposer(){$('#recordComposerTitle').textContent=state.recordEdit?'기록 수정':'새 기록';$('#recordSave').textContent=state.recordEdit?'수정 저장':'저장';$('#recordDateText').textContent=RecordUI.composerDate($('#recordDate').value)||'날짜 선택'}
  function openRecordComposer(){$('#recordComposer').classList.remove('hidden');$('#recordTopRow').classList.add('hidden');$('#recordSearchCard').classList.add('hidden');syncRecordComposer()}
  function closeRecordComposer(){$('#recordComposer').classList.add('hidden');$('#recordTopRow').classList.remove('hidden');renderRecords()}
  async function openNewRecord(){if(state.recordEdit){try{await preserveRecordDraft()}catch{toast('수정 중인 임시저장을 보관하지 못했습니다. 다시 시도해 주세요.');return}await resetRecordComposer(false);await restoreDraft()}openRecordComposer();$('#recordComposer').scrollIntoView({behavior:'smooth',block:'start'});$('#recordBody').focus({preventScroll:true})}
  // × keeps a new record's autosaved draft; while editing it works like 취소.
  async function closeRecord(){if(state.recordEdit){await resetRecordComposer(true);await restoreDraft()}closeRecordComposer()}
  function resetRecordSearch(){$('#recordSearch').value='';$('#recordFilter').value='전체';renderRecords();$('#recordSearch').focus()}
  async function moveExistingMedia(id,direction){const r=state.recordEdit;if(!r)return;const ordered=[...(r.record_media||[])].sort((a,b)=>a.sort_order-b.sort_order),i=ordered.findIndex(x=>x.id===id),j=direction==='up'?i-1:i+1;if(i<0||j<0||j>=ordered.length)return;[ordered[i],ordered[j]]=[ordered[j],ordered[i]];await withError(()=>DB.reorderRecordMedia(r.id,ordered.map(x=>x.id)),'사진 순서 저장');await loadRecords();startRecordEdit(r.id);toast('사진 순서를 저장했습니다.')}
  async function saveRecord(){
    const payload=draftPayload(),files=state.newRecordFiles.map(x=>x.file),btn=$('#recordSave'),wasEdit=!!state.recordEdit,existingCount=state.recordEdit?.record_media?.length||0;if(!payload.body.trim()&&!files.length&&!existingCount)return toast('내용 또는 사진을 남겨 주세요.');setBusy(btn,true,files.length?'사진 업로드 중…':'저장 중…');
    let row=null;try{row=wasEdit?await withError(()=>DB.updateRecord(state.recordEdit.id,payload),'기록 수정'):await withError(()=>DB.createRecord(payload),'기록 저장');if(files.length)await withError(()=>Storage.uploadRecordImages(row.id,files,existingCount),'사진 업로드');await resetRecordComposer(true);closeRecordComposer();await loadRecords();toast(wasEdit?'기록을 수정했습니다.':'기록을 저장했습니다.')}catch(e){if(row&&!wasEdit)toast('글은 저장되었지만 사진 처리 중 문제가 생겼습니다. 기록 목록에서 다시 편집할 수 있어요.')}finally{setBusy(btn,false);syncRecordComposer()}
  }
  async function removeExistingMedia(id){const r=state.recordEdit,m=r?.record_media?.find(x=>x.id===id);if(!m)return;if(!confirm('이 사진을 기록에서 삭제할까요?'))return;await withError(()=>Storage.removeRecordMedia(m),'사진 삭제');await loadRecords();startRecordEdit(r.id);toast('사진을 삭제했습니다.')}
  async function deleteRecord(id){if(!confirm('이 기록과 첨부 사진을 삭제할까요?'))return;const r=state.records.find(x=>x.id===id),paths=(r?.record_media||[]).map(m=>m.storage_path);try{await withError(()=>DB.deleteRecord(id),'기록 삭제');let cleanupFailed=false;if(paths.length)try{await Storage.removePrivatePaths(paths)}catch(e){cleanupFailed=true;console.warn(e)}await loadRecords();toast(cleanupFailed?'기록은 삭제됐고, 일부 파일 정리는 다음 점검에서 다시 확인합니다.':'기록을 삭제했습니다.')}catch{}}

  function monthBounds(view){const start=new Date(view.getFullYear(),view.getMonth(),1),end=new Date(view.getFullYear(),view.getMonth()+1,0);return[dateKey(start),dateKey(end)]}
  function calendarGridBounds(view){const first=new Date(view.getFullYear(),view.getMonth(),1),start=new Date(first);start.setDate(1-first.getDay());const end=new Date(start);end.setDate(start.getDate()+41);return[dateKey(start),dateKey(end)]}
  async function loadCalendar(){const [gridStart,gridEnd]=calendarGridBounds(state.calendarView);const [events,habits,checks,records]=await withError(()=>Promise.all([DB.listEventsForMonth(gridStart,gridEnd),DB.listHabits(),DB.checksForRange(shiftDay(gridStart,-6),gridEnd),DB.listRecords()]),'캘린더 불러오기');state.calendarEvents=events;state.habits=habits;state.habitChecks=checks;state.records=records;renderCalendar();renderSelectedDay()}
  function moveCalendar(n){state.calendarView.setMonth(state.calendarView.getMonth()+n);state.calendarView.setDate(1);state.selectedDay=new Date(state.calendarView);loadCalendar().catch(()=>{})}
  function moodClass(value=''){if(value.includes('좋음'))return'good';if(value.includes('평온'))return'calm';if(value.includes('슬픔')||value.includes('아쉬움'))return'sad';if(value.includes('힘듦'))return'hard';return value?'normal':''}
  function renderCalendar(){
    // Stitch calendar grid: number colored by weekday, ring on the selected day, two badges + "+N개", habit check/dot.
    const v=state.calendarView,first=new Date(v.getFullYear(),v.getMonth(),1),offset=first.getDay(),start=new Date(v.getFullYear(),v.getMonth(),1-offset),gridStart=dateKey(start),today=DB.today(),selected=dateKey(state.selectedDay),calendarItems=[...state.calendarEvents,...Cal.holidayEvents(gridStart,42)],layout=Cal.buildEventLayout(calendarItems,gridStart,42,2);
    $('#calendarMonth').textContent=`${v.getFullYear()}년 ${v.getMonth()+1}월`;
    let out='';
    for(let i=0;i<42;i++){
      const d=new Date(start);d.setDate(start.getDate()+i);
      const k=dateKey(d),cell=layout.get(k);
      out+=Views.calendarCell({day:k,dayNum:d.getDate(),col:i%7,isCurr:d.getMonth()===v.getMonth(),isSel:k===selected,slots:(cell?.slots||[]).filter(Boolean).map(slot=>slot.event),hidden:cell?.hidden||0,status:Cal.habitDayStatus(k,state.habits,state.habitChecks,today)});
    }
    $('#calendarDays').innerHTML=out;
  }
  function checksMapFor(day){return new Map(state.habitChecks.filter(c=>c.day===day).map(c=>[c.habit_id,c.completed]))}
  const habitScheduleLabel=s=>s?.type==='weekdays'?'평일':s?.type==='selected_weekdays'?`선택 요일 ${(s.days||[]).map(d=>['일','월','화','수','목','금','토'][d]).join('·')}`:s?.type==='weekly_n'?`주 ${s.count||1}회`:'매일';
  function habitScheduleValue(){const type=$('#habitSchedule').value,start_date=state.habitEdit?(state.habitEdit.schedule?.start_date||Cal.habitStartDay(state.habitEdit)):DB.today();if(type==='weekly_n')return{type,count:clamp(Number($('#habitWeeklyCount').value)||1,1,7),start_date};if(type==='selected_weekdays'){const days=$$('#habitWeekdayPicker input:checked').map(x=>Number(x.value));return days.length?{type,days,start_date}:null}return{type,start_date}}
  function resetHabitEditor(){state.habitEdit=null;$('#habitNewName').value='';$('#habitSchedule').value='daily';$('#habitWeeklyCount').value='3';$('#habitWeeklyCountWrap').classList.add('hidden');$('#habitWeekdayPicker').classList.add('hidden');$$('#habitWeekdayPicker input').forEach(x=>x.checked=false);$('#habitComposerTitle').textContent='새 습관 추가';$('#habitAdd').textContent='추가';$('#habitCancel').classList.add('hidden')}
  function startHabitEdit(id){const h=state.habits.find(x=>x.id===id);if(!h)return;state.habitEdit=h;$('#habitNewName').value=h.name;$('#habitSchedule').value=h.schedule?.type||'daily';$('#habitWeeklyCount').value=h.schedule?.count||3;$('#habitWeeklyCountWrap').classList.toggle('hidden',$('#habitSchedule').value!=='weekly_n');$('#habitWeekdayPicker').classList.toggle('hidden',$('#habitSchedule').value!=='selected_weekdays');$$('#habitWeekdayPicker input').forEach(x=>x.checked=(h.schedule?.days||[]).includes(Number(x.value)));$('#habitComposerTitle').textContent='습관 항목 수정';$('#habitAdd').textContent='습관 수정 저장';$('#habitCancel').classList.remove('hidden');const config=$('#habitConfig');if(config)config.open=true;$('#habitNewName').focus()}
  function renderSelectedDay(){
    // Stitch selected-day card + habit checklist. Rest-day habits are listed but disabled; the calendar check counts only due habits.
    const day=dateKey(state.selectedDay),userEvents=state.calendarEvents.filter(e=>e.start_date<=day&&e.end_date>=day).sort(Cal.compareEvents),holiday=Cal.holidayFor(day),events=[...(holiday?[{id:`holiday:${day}`,name:holiday,start_date:day,end_date:day,color_key:'rose',system:true,holiday:true}]:[]),...userEvents],checks=checksMapFor(day),selectedDate=new Date(`${day}T12:00:00`),weekday=['일요일','월요일','화요일','수요일','목요일','금요일','토요일'][selectedDate.getDay()];
    $('#selectedDayTitle').textContent=`${selectedDate.getFullYear()}년 ${selectedDate.getMonth()+1}월 ${selectedDate.getDate()}일 ${weekday}`;
    $('#selectedEventCount').textContent=`${events.length}건의 일정`;
    $('#selectedHabitSubDate').textContent=`${selectedDate.getMonth()+1}.${selectedDate.getDate()} 기준`;
    if(!state.eventEdit){$('#eventStart').value=day;$('#eventEnd').value=day}
    $('#selectedEvents').innerHTML=events.length?events.map(Views.calendarEventRow).join(''):Views.calendarEventsEmpty();
    // Fixed-schedule habits stay listed on rest days (disabled); 주 N회 habits disappear after the weekly target, as before.
    const habitOptions={includeBeforeStart:day<DB.today()},dayHabits=state.habits.filter(h=>h.schedule?.type!=='weekly_n'||Cal.habitRunsOn(day,h,state.habitChecks,habitOptions));
    $('#selectedHabits').innerHTML=dayHabits.length?dayHabits.map(h=>{const rest=Cal.isHabitRestDay(day,h,habitOptions),progress=h.schedule?.type==='weekly_n'?Cal.weeklyProgress(h,day,state.habitChecks,day):null,label=rest?'쉬는 날':progress?`이번 주 ${progress.completed}/${progress.target} · 월요일에 다시 시작`:habitScheduleLabel(h.schedule);return Views.calendarHabitRow({id:h.id,name:h.name,label,checked:!!checks.get(h.id),rest,day})}).join(''):Views.calendarHabitsEmpty();
    $('#habitTemplateList').innerHTML=state.habits.map(h=>Views.calendarHabitSettingRow({id:h.id,name:h.name,label:habitScheduleLabel(h.schedule)})).join('')||'<div class="py-2 text-center text-[11px] text-[#999]">설정한 항목이 없습니다.</div>';
  }
  function shiftDay(day,amount=1){const d=new Date(`${day}T12:00:00`);d.setDate(d.getDate()+amount);return dateKey(d)}
  async function moveEventNext(button){const important=button.dataset.eventImportant==='true',color=button.dataset.eventColor||'forest';await withError(()=>DB.updateEvent(button.dataset.moveEvent,button.dataset.eventName,shiftDay(button.dataset.eventStart),shiftDay(button.dataset.eventEnd),important,color),'일정 넘기기');toast('일정을 다음 날로 넘겼습니다.');if(state.page==='today')await loadToday();else await loadCalendar()}
  // 목표: cards to read, one form per goal to write. An open form keeps its text and its month while the page reloads.
  const goalForms={final:{form:'finalGoalForm',title:'finalGoalInput',note:'finalGoalReason'},monthly:{form:'monthlyGoalForm',title:'monthlyGoalInput',note:'monthlyGoalAction'}};
  function goalValues(kind){const f=goalForms[kind];return{title:$('#'+f.title).value.trim(),note:$('#'+f.note).value.trim(),deadline:kind==='final'?$('#finalGoalDeadline').value:''}}
  function setGoalError(kind,on){const input=$('#'+goalForms[kind].title);input.setAttribute('aria-invalid',String(on));$('#'+input.id+'Error').classList.toggle('hidden',!on)}
  function renderGoals(){
    const period=DB.monthKey(),g=GoalUI.split(state.goals,period),past=$('#pastGoalView');
    $('#finalGoalView').innerHTML=GoalUI.finalCard(g.final,DB.today());$('#monthlyGoalView').innerHTML=GoalUI.monthlyCard(g.monthly,period,g.last);past.innerHTML=GoalUI.pastCard(g.past,!!past.querySelector('details')?.open);
    for(const kind of ['final','monthly']){const open=!!state.goalEdit[kind];$('#'+kind+'GoalView').classList.toggle('hidden',open);$('#'+goalForms[kind].form).classList.toggle('hidden',!open)}
    activateCollapsibleText($('#page-goals'));
  }
  function openGoalForm(kind,carry=false){
    const period=kind==='final'?'':DB.monthKey(),g=GoalUI.split(state.goals,DB.monthKey()),goal=g[kind],from=carry?g.last:goal,f=goalForms[kind],exists=GoalUI.filled(goal);
    $('#'+f.title).value=from?.title||'';$('#'+f.note).value=from?.note||'';if(kind==='final')$('#finalGoalDeadline').value=goal?.deadline||'';
    $('#'+f.form+'Title').textContent=(kind==='final'?'최종 목표':GoalUI.monthLabel(period))+(exists?' 수정':'');$('[data-goal-delete="'+kind+'"]').classList.toggle('hidden',!exists);setGoalError(kind,false);
    state.goalEdit[kind]={period,id:exists?goal.id:null,before:JSON.stringify(goalValues(kind))};renderGoals();$('#'+f.form).scrollIntoView({behavior:'smooth',block:'start'});if(!exists)$('#'+f.title).focus({preventScroll:true});
  }
  function closeGoalForm(kind){const edit=state.goalEdit[kind];if(!edit)return;if(edit.before!==JSON.stringify(goalValues(kind))&&!confirm('저장하지 않은 내용이 있습니다. 닫을까요?'))return;state.goalEdit[kind]=null;renderGoals()}
  async function saveGoal(kind){
    const edit=state.goalEdit[kind],values=goalValues(kind),btn=$('[data-goal-save="'+kind+'"]');if(!edit||btn.disabled)return;
    if(!values.title){setGoalError(kind,true);$('#'+goalForms[kind].title).focus();return}
    btn.disabled=true;
    try{const saved=await withError(()=>DB.saveGoal({kind,period:edit.period,...values}),'목표 저장');state.goals=[...state.goals.filter(g=>!(g.kind===kind&&g.period_key===saved.period_key)),saved];state.goalEdit[kind]=null;renderGoals();toast('목표를 저장했습니다.')}catch{}finally{btn.disabled=false}
  }
  async function deleteGoal(kind){
    const edit=state.goalEdit[kind],btn=$('[data-goal-delete="'+kind+'"]');if(!edit?.id||btn.disabled||!confirm('이 목표를 지울까요? 지운 목표는 되돌릴 수 없습니다.'))return;
    btn.disabled=true;try{await withError(()=>DB.deleteGoal(edit.id),'목표 삭제');state.goals=state.goals.filter(g=>g.id!==edit.id);state.goalEdit[kind]=null;renderGoals();toast('목표를 지웠습니다.')}catch{}finally{btn.disabled=false}
  }
  function handleGoalClick(e){const hit=name=>e.target.closest('[data-goal-'+name+']');let el;if((el=hit('edit')))openGoalForm(el.dataset.goalEdit);else if(hit('carry'))openGoalForm('monthly',true);else if((el=hit('cancel')))closeGoalForm(el.dataset.goalCancel);else if((el=hit('save')))void saveGoal(el.dataset.goalSave);else if((el=hit('delete')))void deleteGoal(el.dataset.goalDelete)}
  async function loadGoalsPage(){state.goals=await withError(()=>DB.loadGoals(),'목표 불러오기');renderGoals()}
  // The Stitch form offers its four tag colors; older events saved as sage/violet open as their closest Stitch color.
  const selectedEventColor=()=>Cal.sanitizeColor($('#eventColor')?.value);
  function setEventColor(value='forest'){const key=Cal.sanitizeColor(value),select=$('#eventColor');if(select)select.value=({sage:'forest',violet:'blue'})[key]||key}
  async function addEvent(){const name=$('#eventName').value.trim(),start=$('#eventStart').value,end=$('#eventEnd').value||start,important=$('#eventImportant').checked,color=selectedEventColor();if(!name)return toast('일정 내용을 입력해 주세요.');if(!start||!end||end<start)return toast('일정 날짜 범위를 확인해 주세요.');if(state.eventEdit){await withError(()=>DB.updateEvent(state.eventEdit.id,name,start,end,important,color),'일정 수정');state.eventEdit=null;$('#eventAdd').textContent='저장하기';$('#eventComposerTitle').textContent='일정 추가';$('#eventCancel').classList.add('hidden');toast('일정을 수정했습니다.')}else{await withError(()=>DB.addEvent(name,start,end,important,color),'일정 추가');toast('일정을 추가했습니다.')}$('#eventName').value='';$('#eventImportant').checked=false;setEventColor();await loadCalendar()}
  function startEventEdit(id){$('#eventComposer').open=true;const e=state.calendarEvents.find(x=>x.id===id);if(!e)return;state.eventEdit=e;$('#eventName').value=e.name;$('#eventStart').value=e.start_date;$('#eventEnd').value=e.end_date;$('#eventImportant').checked=!!e.important;setEventColor(e.color_key);$('#eventComposerTitle').textContent='일정 수정';$('#eventAdd').textContent='일정 수정';$('#eventCancel').classList.remove('hidden');$('#eventName').focus()}
  function cancelEventEdit(){state.eventEdit=null;$('#eventName').value='';$('#eventImportant').checked=false;setEventColor();$('#eventComposerTitle').textContent='일정 추가';$('#eventAdd').textContent='저장하기';$('#eventCancel').classList.add('hidden');renderSelectedDay()}
  async function toggleEvent(id,done){const updated=await withError(()=>DB.toggleEvent(id,!done),'일정 체크');if(state.page==='today'){await loadToday();return}const index=state.calendarEvents.findIndex(event=>event.id===id);if(index>=0)state.calendarEvents[index]={...state.calendarEvents[index],...updated};renderCalendar();renderSelectedDay()}
  async function toggleHabit(id,day){const current=state.page==='today'?null:checksMapFor(day).get(id);let done=current;if(state.page==='today'){const d=await DB.dashboard(day);done=new Map(d.checks.map(c=>[c.habit_id,c.completed])).get(id)}await withError(()=>DB.setHabitCheck(id,day,!done),'체크 저장');if(state.page==='today')await loadToday();else await loadCalendar()}

  async function loadLab(){let loaded;try{loaded=await withError(()=>Promise.all([DB.listProjects(),DB.listIdeas(),DB.listWorks(),DB.listFinance()]),'내 공간 불러오기')}catch(error){if(!state.ideasLoaded){state.ideasFailed=true;renderIdeas()}throw error}const [projects,ideas,works,finance]=loaded;state.ideasLoaded=true;state.ideasFailed=false;state.projects=projects;state.ideas=ideas;state.works=works;state.finance=finance;state.ownPublications=cfg.COMMUNITY_ENABLED?await DB.listOwnPublications().catch(()=>[]):[];await prepareIdeaUrls(ideas).catch(error=>console.warn('아이디어 사진 주소',error));renderLabTabs();renderProjects();renderIdeas();await renderWorks();renderFinance();renderAllLab()}
  function switchLabTab(tab){state.labTab=tab;renderLabTabs();if(state.page!=='lab')route('lab').catch(()=>{})}
  function renderLabTabs(){$$('#labTabs [data-module]').forEach(b=>b.classList.toggle('active',b.dataset.module===state.labTab));$$('#page-lab .module-pane').forEach(p=>p.classList.toggle('active',p.id===`module-${state.labTab}`));}
  function renderAllLab(){const q=$('#labSearch')?.value.trim();if(!$('#labSearchResults'))return;const p=state.projects.filter(x=>labMatches(x,['title','summary'])).map(x=>`<article class="project-card"><span class="chip">프로젝트</span><h3>${esc(x.title)}</h3><p>${esc(x.summary||'')}</p><button class="btn secondary small" data-open-project="${x.id}">열기</button></article>`);const i=state.ideas.filter(x=>labMatches(x,['title','body','next_step'])).map(x=>`<article class="idea-card"><span class="chip">아이디어</span><h3>${esc(x.title)}</h3><p>${esc(x.body||'')}</p></article>`);const w=state.works.filter(x=>labMatches(x,['title','description','category'])).map(x=>`<article class="work-card"><span class="chip">작업물</span><h3>${esc(x.title)}</h3><p>${esc(x.description||'')}</p></article>`);$('#labSearchResults').innerHTML=p.concat(i,w).join('')||`<div class="empty">${q?'검색 결과가 없습니다.':'프로젝트·아이디어·작업물을 한눈에 볼 수 있습니다.'}</div>`}
  const labMatches=(x,fields)=>{const q=$('#labSearch')?.value.trim().toLowerCase();return !q||fields.some(k=>String(x?.[k]||'').toLowerCase().includes(q))};
  function renderProjects(){const rows=state.projects.filter(p=>labMatches(p,['title','summary','problem','result','learning']));$('#projectList').innerHTML=rows.length?rows.map(p=>`<article class="project-card"><div class="row"><span class="chip">${statusLabel(p.status)}</span><span class="spacer"></span></div><div class="project-kicker">PROJECT</div><h3>${esc(p.title)}</h3><p>${esc(p.summary||'프로젝트 설명을 추가해 보세요.')}</p><div class="record-actions"><button class="btn secondary small" data-open-project="${p.id}">상세 편집</button></div></article>`).join(''):'<div class="empty">조건에 맞는 프로젝트가 없습니다.</div>'}
  async function addProject(){const title=$('#projectTitle').value.trim();if(!title)return toast('프로젝트 이름을 입력해 주세요.');await withError(()=>DB.addProject({title,summary:$('#projectSummary').value.trim(),status:$('#projectStatus').value,progress:0}),'프로젝트 만들기');$('#projectTitle').value='';$('#projectSummary').value='';await loadLab();toast('프로젝트를 만들었습니다.')}
  function openProject(id){const p=state.projects.find(x=>x.id===id);if(!p)return;state.projectEdit=p;$('#projectModalTitle').textContent=p.title;$('#pdSummary').value=p.summary||'';$('#pdRole').value=p.role||'';$('#pdPeriod').value=p.period||'';$('#pdType').value=p.project_type||'';$('#pdContribution').value=p.contribution||'';$('#pdProblem').value=p.problem||'';$('#pdProcess').value=p.process||'';$('#pdResult').value=p.result||'';$('#pdLearning').value=p.learning||'';$('#pdSkills').value=(p.skills||[]).join(', ');$('#pdStatus').value=p.status;openModal('projectModal')}
  async function saveProjectDetail(){const p=state.projectEdit;if(!p)return;const btn=$('#projectDetailSave');setBusy(btn,true,'저장 중…');try{await withError(()=>DB.updateProject(p.id,{summary:$('#pdSummary').value.trim(),role:$('#pdRole').value.trim(),period:$('#pdPeriod').value.trim(),project_type:$('#pdType').value.trim(),contribution:$('#pdContribution').value.trim(),problem:$('#pdProblem').value.trim(),process:$('#pdProcess').value.trim(),result:$('#pdResult').value.trim(),learning:$('#pdLearning').value.trim(),skills:$('#pdSkills').value.trim(),status:$('#pdStatus').value}),'프로젝트 저장');await uploadPendingProjectFiles(p);dismissModal('projectModal');await loadLab();toast('프로젝트를 저장했습니다.')}finally{setBusy(btn,false)}}
  function prepareIdeaUrls(ideas){return signMedia(state.ideaUrls,ideas.flatMap(idea=>(idea.idea_media||[]).slice(0,cfg.RECORD_IMAGE_LIMIT)))}
  // Stitch 아이디어 composer: opens in place of the top row and search box. Unsaved text of a new idea survives × and a detour into editing.
  const ideaMedia=()=>(state.ideaEdit?.idea_media||[]).filter(m=>!state.ideaRemoved.has(m.id));
  function renderIdeaFiles(){const saved=ideaMedia(),count=saved.length+state.newIdeaFiles.length,host=$('#ideaPhotoPreview');host.classList.toggle('hidden',!count);host.innerHTML=IdeaUI.thumbs(saved,state.newIdeaFiles,{urlOf:id=>state.ideaUrls.get(id)||'',limit:cfg.RECORD_IMAGE_LIMIT,busy:state.ideaSaving});$('#ideaPhotoLimit').classList.toggle('hidden',count<cfg.RECORD_IMAGE_LIMIT);$('#ideaPhotoAdd').classList.toggle('hidden',!!count||state.ideaSaving)}
  function previewIdeaFiles(){const input=$('#ideaImages'),files=[...input.files];if(ideaMedia().length+state.newIdeaFiles.length+files.length>cfg.RECORD_IMAGE_LIMIT){toast(`사진은 최대 ${cfg.RECORD_IMAGE_LIMIT}장까지 선택할 수 있어요.`);input.value='';return}if(files.some(file=>file.size>cfg.MAX_IMAGE_BYTES)){toast('12MB를 넘는 사진이 있습니다.');input.value='';return}if(files.some(file=>!/^image\/(jpeg|png|webp)$/i.test(file.type||''))){toast('JPG, PNG, WebP 사진만 추가할 수 있어요.');input.value='';return}state.newIdeaFiles.push(...files.map(file=>({file,url:URL.createObjectURL(file)})));input.value='';renderIdeaFiles()}
  function clearIdeaFiles(){state.newIdeaFiles.forEach(item=>URL.revokeObjectURL(item.url));state.newIdeaFiles=[];$('#ideaImages').value='';renderIdeaFiles()}
  function renderIdeas(){
    const q=$('#labSearch').value.trim(),all=state.ideas.length,failed=state.ideasFailed,composing=!$('#ideaComposer').classList.contains('hidden'),rows=state.ideas.filter(i=>labMatches(i,['title','body'])),host=$('#ideaList');
    $('#ideaSummary').textContent=failed?'':q?`검색 결과 ${rows.length}개`:`전체 ${all}개`;$('#ideaTopRow').classList.toggle('hidden',composing);$('#ideaSearchBox').classList.toggle('hidden',composing||failed||!all);$('#ideaSearchClear').classList.toggle('hidden',!q);
    host.innerHTML=failed?IdeaUI.empty('error'):rows.length?rows.filter(i=>i.id!==state.ideaEdit?.id).map(i=>IdeaUI.card(i,{urlOf:id=>state.ideaUrls.get(id)||''})).join(''):IdeaUI.empty(all?'search':'none');
    activateCollapsibleText(host);
    // A title longer than two lines also needs 더보기, even when the memo fits.
    requestAnimationFrame(()=>host.querySelectorAll('.idea-title').forEach(title=>{if(title.scrollHeight>title.clientHeight+1)title.closest('article').querySelector('[data-toggle-copy]').classList.remove('hidden')}));
  }
  function resetIdeaSearch(){$('#labSearch').value='';$('#labSearch').dispatchEvent(new Event('input'))}
  function showIdeaTitleError(on){$('#ideaTitleError').classList.toggle('hidden',!on);if(on){$('#ideaTitle').setAttribute('aria-invalid','true');$('#ideaTitle').focus()}else $('#ideaTitle').removeAttribute('aria-invalid')}
  function setIdeaSaving(on){const photos=state.newIdeaFiles.length;state.ideaSaving=on;setBusy($('#ideaAdd'),on);for(const id of ['ideaTitle','ideaBody','ideaCancel','ideaClose'])$('#'+id).disabled=on;$('#ideaStatus').textContent=photos?'사진 올리는 중…':'저장 중…';$('#ideaStatus').classList.toggle('hidden',!on);renderIdeaFiles()}
  function openIdeaComposer(){const editing=!!state.ideaEdit;$('#ideaComposerTitle').textContent=editing?'아이디어 수정':'새 아이디어';$('#ideaAdd').textContent=editing?'수정 저장':'저장';$('#ideaCancel').classList.toggle('hidden',!editing);$('#ideaClose').classList.toggle('hidden',editing);$('#ideaBody').toggleAttribute('data-editing',editing);showIdeaTitleError(false);$('#ideaComposer').classList.remove('hidden');renderIdeaFiles();renderIdeas();$('#ideaComposer').scrollIntoView({block:'start',behavior:'smooth'})}
  function ideaEditDirty(){const idea=state.ideaEdit;return !!idea&&($('#ideaTitle').value.trim()!==idea.title||$('#ideaBody').value.trim()!==(idea.body||'').trim()||!!state.newIdeaFiles.length||!!state.ideaRemoved.size)}
  const keepIdeaEdit=()=>ideaEditDirty()&&!confirm('고치던 내용을 저장하지 않고 닫을까요?');
  function leaveIdeaEdit(){const draft=state.ideaDraft;clearIdeaFiles();state.ideaEdit=null;state.ideaRemoved.clear();state.ideaDraft=null;$('#ideaTitle').value=draft?.title||'';$('#ideaBody').value=draft?.body||'';state.newIdeaFiles=draft?.files||[]}
  function closeIdeaComposer(){if(state.ideaSaving)return;if(state.ideaEdit)leaveIdeaEdit();$('#ideaComposer').classList.add('hidden');renderIdeas()}
  function openNewIdea(){if(state.ideaSaving)return;if(state.ideaEdit){if(keepIdeaEdit())return;leaveIdeaEdit()}openIdeaComposer();$('#ideaTitle').focus({preventScroll:true})}
  function startIdeaEdit(id){const idea=state.ideas.find(item=>item.id===id);if(!idea||state.ideaSaving)return;if(state.ideaEdit){if(keepIdeaEdit())return;clearIdeaFiles();state.ideaRemoved.clear()}else{state.ideaDraft={title:$('#ideaTitle').value,body:$('#ideaBody').value,files:state.newIdeaFiles};state.newIdeaFiles=[]}state.ideaEdit=idea;$('#ideaTitle').value=idea.title;$('#ideaBody').value=idea.body||'';openIdeaComposer()}
  // Text first, then new photos, then the photos marked for removal. After each step the editor reflects what is stored, so a retry never repeats it.
  async function saveIdeaEdit(){
    const idea=state.ideaEdit,title=$('#ideaTitle').value.trim(),paths=[];if(!title)return showIdeaTitleError(true);setIdeaSaving(true);
    try{
      const body=$('#ideaBody').value.trim();await withError(()=>DB.updateIdea(idea.id,{title,body}),'아이디어 수정');Object.assign(idea,{title,body});
      if(state.newIdeaFiles.length){const start=1+Math.max(-1,...(idea.idea_media||[]).map(m=>m.sort_order)),rows=await withError(()=>Storage.uploadIdeaImages(idea.id,state.newIdeaFiles.map(item=>item.file),start),'아이디어 사진 업로드');rows.forEach((row,n)=>state.ideaUrls.set(row.id,state.newIdeaFiles[n].url));idea.idea_media=[...(idea.idea_media||[]),...rows];state.newIdeaFiles=[]}
      for(const media of (idea.idea_media||[]).filter(m=>state.ideaRemoved.has(m.id))){await withError(()=>DB.removeIdeaMedia(media.id),'아이디어 사진 삭제');idea.idea_media=idea.idea_media.filter(m=>m!==media);state.ideaRemoved.delete(media.id);paths.push(media.storage_path)}
    }finally{setIdeaSaving(false);if(paths.length)Storage.removePrivatePaths(paths).catch(error=>console.warn('아이디어 사진 파일 정리',error))}
    closeIdeaComposer();toast('아이디어를 수정했습니다.');await loadLab();
  }
  async function addIdea(){
    if(state.ideaSaving)return;if(state.ideaEdit)return saveIdeaEdit();
    const title=$('#ideaTitle').value.trim(),files=state.newIdeaFiles.map(item=>item.file);if(!title)return showIdeaTitleError(true);let row=null;setIdeaSaving(true);
    try{row=await withError(()=>DB.addIdea({title,body:$('#ideaBody').value.trim()}),'아이디어 저장');if(files.length)await withError(()=>Storage.uploadIdeaImages(row.id,files),'아이디어 사진 업로드')}
    catch(error){if(row){await DB.deleteIdea(row.id).catch(()=>{});toast('사진 저장을 마치지 못해 아이디어 저장을 취소했습니다. 다시 시도해 주세요.')}throw error}
    finally{setIdeaSaving(false)}
    // Saved: from here on a failed reload must not undo it.
    $('#ideaTitle').value='';$('#ideaBody').value='';clearIdeaFiles();closeIdeaComposer();toast('아이디어를 저장했습니다.');await loadLab();
  }
  async function deleteIdea(id){const idea=state.ideas.find(item=>item.id===id),paths=(idea?.idea_media||[]).map(media=>media.storage_path).filter(Boolean);await withError(()=>DB.deleteIdea(id),'아이디어 삭제');let cleanupFailed=false;if(paths.length)try{await Storage.removePrivatePaths(paths)}catch(error){cleanupFailed=true;console.warn(error)}await loadLab();toast(cleanupFailed?'아이디어는 삭제됐고 사진 파일 정리는 다음 점검에서 다시 확인합니다.':'아이디어를 삭제했습니다.')}
  async function convertIdea(id){await withError(()=>DB.convertIdea(id),'프로젝트 전환');state.labTab='projects';await loadLab();toast('프로젝트로 전환했습니다.')}
  async function renderWorks(){const cards=[];for(const w of state.works.filter(x=>labMatches(x,['title','description','category']))){let download='';if(w.file_path){download=`<button class="btn secondary small" data-download-work="${w.id}">파일 다운로드</button>`}cards.push(`<article class="work-card"><div class="row"><span class="chip">${esc(w.category)}</span><span class="spacer"></span><button class="link-btn" data-edit-work="${w.id}">수정</button><button class="link-btn danger" data-delete-work="${w.id}">삭제</button></div><h3>${esc(w.title)}</h3><p>${esc(w.description||'설명 없음')}</p><div class="record-actions">${download}${w.link&&safeUrl(w.link)?`<a class="btn secondary small" href="${esc(safeUrl(w.link))}" target="_blank" rel="noopener noreferrer">관련 링크</a>`:''}</div></article>`)}$('#workList').innerHTML=cards.length?cards.join(''):'<div class="empty">조건에 맞는 작업물이 없습니다.</div>'}
  async function addWork(){const title=$('#workTitle').value.trim(),file=$('#workFile').files[0];if(!title)return toast('작업물 제목을 입력해 주세요.');if(!file&&!$('#workLink').value.trim())return toast('파일이나 관련 링크 중 하나를 추가해 주세요.');const btn=$('#workAdd');setBusy(btn,true,file?'파일 업로드 중…':'저장 중…');let meta=null;try{if(file)meta=await withError(()=>Storage.uploadWorkFile(file),'작업물 파일 업로드');await withError(()=>DB.addWork({category:$('#workCategory').value,title,description:$('#workDescription').value.trim(),link:$('#workLink').value.trim(),file_path:meta?.path,file_name:file?.name,file_size:meta?.size,file_type:meta?.type}),'작업물 저장');$('#workTitle').value='';$('#workDescription').value='';$('#workLink').value='';$('#workFile').value='';await loadLab();toast('작업물을 저장했습니다.')}catch(e){if(meta?.path)await Storage.removePrivatePaths([meta.path]).catch(()=>{});throw e}finally{setBusy(btn,false)}}
  async function editWork(id){const w=state.works.find(x=>x.id===id);if(!w)return;const title=prompt('작업물 제목',w.title);if(title===null)return;const description=prompt('설명',w.description||'');if(description===null)return;const link=prompt('관련 링크(선택)',w.link||'');if(link===null)return;await withError(()=>DB.updateWork(id,{category:w.category,title,description,link}),'작업물 수정');await loadLab();toast('작업물을 수정했습니다.')}
  async function deleteWork(id){if(!confirm('작업물을 삭제할까요?'))return;const w=state.works.find(x=>x.id===id);await withError(()=>DB.deleteWork(id),'작업물 삭제');let cleanupFailed=false;if(w?.file_path)try{await Storage.removePrivatePaths([w.file_path])}catch(e){cleanupFailed=true;console.warn(e)}await loadLab();toast(cleanupFailed?'작업물은 삭제됐고 파일 정리는 다음 점검에서 다시 확인합니다.':'작업물을 삭제했습니다.')}
  function financeFilters(){return{query:$('#financeSearchName').value,date:$('#financeSearchDate').value,type:$('#financeSearchType').value,category:$('#financeSearchCategory').value}}
  let financeAnalysisType='expense';
  const recurringUI=window.HaruRecurringUI.create({db:DB,onSaved:()=>loadLab()});
  const budgetUI=window.HaruBudgetUI.create({db:DB,finance:Finance,onChange:()=>renderFinance()});
  // Stitch 가계부 (2026-11-20): donut + category rows. Widths/colors are set through CSSOM (CSP blocks style attributes).
  function renderFinanceAnalysis(month,income,expense){
    const type=financeAnalysisType,total=type==='expense'?expense:income,totals=new Map();
    month.filter(x=>x.tx_type===type).forEach(x=>{const name=x.category||'기타';totals.set(name,(totals.get(name)||0)+Number(x.amount))});
    const rows=[...totals].filter(([,value])=>value>0).sort((a,b)=>b[1]-a[1]);
    for(const [name,button] of [['expense','#financeAnalysisExpense'],['income','#financeAnalysisIncome']]){const on=name===type,b=$(button);b.setAttribute('aria-pressed',String(on));for(const cls of ['font-bold','bg-white','text-[#1E3A2F]','shadow-sm'])b.classList.toggle(cls,on);for(const cls of ['font-semibold','text-[#8E928F]'])b.classList.toggle(cls,!on)}
    const host=$('#financeCategorySummary');
    host.innerHTML=rows.length?Views.financeAnalysis(rows,total,type):`<p class="text-xs text-[#8E928F] leading-relaxed text-center py-4">선택한 달의 ${type==='expense'?'지출':'수입'} 내역이 없습니다.</p>`;
    host.querySelectorAll('[data-analysis-color]').forEach(el=>{el.style.backgroundColor=Views.ANALYSIS_COLORS[Number(el.dataset.analysisColor)]});
    host.querySelectorAll('[data-analysis-bar]').forEach(el=>{el.style.width=`${el.dataset.analysisBar}%`});
  }
  const financeCategoriesFor=type=>FINANCE_CATEGORIES[type]||[];
  function renderFinance(){
    recurringUI.render();
    const view=state.financeView,mk=`${view.getFullYear()}-${String(view.getMonth()+1).padStart(2,'0')}`,month=state.finance.filter(x=>x.tx_date?.startsWith(mk)),income=month.filter(x=>x.tx_type==='income').reduce((s,x)=>s+Number(x.amount),0),expense=month.filter(x=>x.tx_type==='expense').reduce((s,x)=>s+Number(x.amount),0),net=income-expense;
    $('#financeMonthLabel').textContent=`${view.getFullYear()}년 ${view.getMonth()+1}월`;
    budgetUI.render(mk,state.finance,Finance.budgetCategories(month,mk));
    $('#financeIncome').textContent=Views.won(income);$('#financeExpense').textContent=Views.won(expense);
    const netEl=$('#financeNet');netEl.textContent=`${net>0?'+':net<0?'-':''}${Views.won(net)}`;netEl.classList.toggle('text-[#B45650]',net<0);netEl.classList.toggle('text-[#1E3A2F]',net>=0);
    renderFinanceAnalysis(month,income,expense);
    const filters=financeFilters(),active=Object.values(filters).some(Boolean),rows=Finance.filterRows(month,filters);
    $('#financeSearchSummary').textContent=active?`검색 결과 ${rows.length}개`:`선택한 달 ${month.length}개`;
    $('#financeSearchToggle').textContent=active?'기록 검색 · 적용 중':'기록 검색';
    if(state.financeEdit&&!rows.some(x=>x.id===state.financeEdit))state.financeEdit=null;
    // 80 rows at a time; another month or filter starts over. An item opened from 검색 is always inside the shown part.
    const listKey=JSON.stringify([mk,filters]);if(listKey!==state.financeListKey){state.financeListKey=listKey;state.financeLimit=80}
    state.financeLimit=Math.max(state.financeLimit,rows.findIndex(x=>x.id===state.financeTarget)+1);
    const shown=rows.slice(0,state.financeLimit),more=rows.length>shown.length?`<button type="button" data-finance-more class="w-full min-h-[44px] rounded-xl bg-white border border-[#E9E8E5] text-[13px] font-medium text-[#1E3A2F]">내역 더 보기 (${shown.length}/${rows.length})</button>`:'';
    $('#transactionList').innerHTML=rows.length?Views.financeTxList(shown,state.financeEdit,financeCategoriesFor)+more:Views.financeEmpty(month.length&&active?'조건에 맞는 가계부 기록이 없습니다.':'선택한 달의 가계부 기록이 없습니다.');
  }
  function resetFinanceSearch(){$('#financeSearchName').value='';$('#financeSearchDate').value='';$('#financeSearchType').value='';$('#financeSearchCategory').value='';renderFinance();$('#financeSearchName').focus()}
  function moveFinanceMonth(delta){state.financeView=new Date(state.financeView.getFullYear(),state.financeView.getMonth()+delta,1);$('#financeSearchDate').value='';renderFinance()}
  // Same lists as the recurring form: income and expense use their own categories.
  const FINANCE_CATEGORIES={expense:['식비','교통','쇼핑','생활','교육','세금','기타'],income:['급여','용돈','기타']};
  function syncFinanceCategories(selectId='financeCategory',typeValue=$('#financeType')?.value){if(typeof selectId!=='string')selectId='financeCategory',typeValue=$('#financeType')?.value;const select=$('#'+selectId),type=typeValue==='income'?'income':'expense';if(!select)return;const list=FINANCE_CATEGORIES[type],current=select.value;select.innerHTML=list.map(name=>`<option>${name}</option>`).join('');select.value=list.includes(current)?current:list[0]}
  async function addFinance(){const type=$('#financeType').value,category=$('#financeCategory').value,title=$('#financeTitle').value.trim()||category,amount=Number($('#financeAmount').value.replace(/[^0-9]/g,'')),date=$('#financeDate').value||DB.today();if(!Number.isFinite(amount)||amount<=0)return toast('금액을 입력해 주세요.');await withError(()=>DB.addFinance({tx_type:type,title,amount,tx_date:date,category}),'가계부 저장');$('#financeTitle').value='';$('#financeAmount').value='';await loadLab();toast('가계부에 저장했습니다.')}
  // Inline edit (Stitch 가계부): the row turns into an editor in place; no prompt() pop-ups.
  function startFinanceEdit(id){if(!state.finance.some(v=>v.id===id))return;state.financeEdit=id;renderFinance();$(`[data-finance-edit-row="${CSS.escape(id)}"] [data-finance-edit-field="title"]`)?.focus()}
  async function saveFinanceEdit(button){const id=button.dataset.financeEditSave,x=state.finance.find(v=>v.id===id),row=button.closest('[data-finance-edit-row]');if(!x||!row)return;const field=name=>row.querySelector(`[data-finance-edit-field="${name}"]`).value,title=field('title').trim()||field('category'),amount=Number(field('amount').replace(/[^0-9]/g,'')),date=field('tx_date');if(!Number.isFinite(amount)||amount<=0)return toast('금액을 입력해 주세요.');if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return toast('날짜를 확인해 주세요.');setBusy(button,true,'저장 중…');try{await withError(()=>DB.updateFinance(id,{tx_type:x.tx_type,title,amount,tx_date:date,category:field('category')}),'가계부 수정');state.financeEdit=null;await loadLab();toast('가계부 기록을 수정했습니다.')}finally{setBusy(button,false)}}
  // Type toggle + category chips; the hidden #financeType/#financeCategory selects keep the saved values.
  function renderFinanceChips(){const select=$('#financeCategory');$('#financeCategoryChips').innerHTML=[...select.options].map(o=>Views.financeChip(o.value,o.value===select.value)).join('')}
  function setFinanceType(type){const value=type==='income'?'income':'expense';$('#financeType').value=value;$$('[data-finance-type]').forEach(button=>{const on=button.dataset.financeType===value;button.setAttribute('aria-pressed',String(on));for(const cls of ['font-bold','bg-white','text-[#1E3A2F]','shadow-sm'])button.classList.toggle(cls,on);for(const cls of ['font-semibold','text-[#8E928F]'])button.classList.toggle(cls,!on)});$('#financeAdd').textContent=value==='income'?'수입 저장하기':'지출 저장하기';syncFinanceCategories('financeCategory',value);renderFinanceChips()}

  function publicationPayload(source,type){const title=type==='diary'?(source.title||'오늘의 일기'):type==='book'?(source.title||'독서록'):(source.title||'기록'),meta={category:source.category,mood:source.mood,tags:source.tags,entry_date:source.entry_date};if(type==='book')meta.author=bookMeta(source,'저자');return{title,body:source.body||'',meta}}
  function publicationBookAuthor(pub){if(pub?.source_type!=='book')return'';const author=pub.meta?.author||(pub.meta?.tags||[]).find(tag=>String(tag).startsWith('저자:'))?.slice(3)||'';return author==='미입력'?'':author}
  function publicationMedia(pub){const saved=Array.isArray(pub?.meta?.public_media)?pub.meta.public_media:[],items=saved.map(item=>typeof item==='string'?{path:item,name:'공유 사진'}:{path:item?.path,name:item?.name||'공유 사진'}).filter(item=>item.path);if(pub?.cover_path&&!items.some(item=>item.path===pub.cover_path))items.unshift({path:pub.cover_path,name:'공유 사진'});return items.slice(0,6)}
  function publicationMediaPaths(pub){return [...new Set(publicationMedia(pub).map(item=>item.path))]}
  function openPublish(type,id){if(!cfg.PUBLIC_SHARING_ENABLED)return toast('광장 공유 기능을 사용할 수 없습니다.');if(!['record','diary','book'].includes(type))return toast('이 항목은 광장에 공유할 수 없습니다.');if(!ensureCommunityTerms())return;state.publishTarget={type,id};$('#publishAudience').value='public';$('#publishMedia').checked=true;openModal('publishModal')}
  async function publishCurrent(){if(!ensureCommunityTerms())return;const t=state.publishTarget;if(!t)return;const btn=$('#publishConfirm');setBusy(btn,true,'공유 준비 중…');const newPublicPaths=[];let oldPub=null;try{const source=await DB.getSource(t.type,t.id);oldPub=await DB.getPublicationForSource(t.type,t.id);const payload=publicationPayload(source,t.type),shareMedia=$('#publishMedia').checked,media=shareMedia?(source.record_media||[]).sort((a,b)=>a.sort_order-b.sort_order).slice(0,6):[];for(const item of media){const path=await Storage.copyPrivateToPublic(item.storage_path,item.original_name,t.type);newPublicPaths.push(path)}
      payload.meta.public_media=newPublicPaths.map((path,index)=>({path,name:media[index]?.original_name||`공유 사진 ${index+1}`}));payload.cover_path=newPublicPaths[0]||null;
      await DB.upsertPublication({source_type:t.type,source_id:t.id,audience:$('#publishAudience').value,title:payload.title,body:payload.body,meta:payload.meta,cover_path:payload.cover_path});const keep=new Set(newPublicPaths),oldPaths=[...publicationMediaPaths(oldPub),oldPub?.meta?.public_file_path].filter(Boolean);await Promise.allSettled([...new Set(oldPaths)].filter(path=>!keep.has(path)).map(path=>Storage.removePublic(path)));state.profile=await DB.ensureProfile();fillProfileUI();dismissModal('publishModal');await refreshCurrent();toast(newPublicPaths.length>1?`사진 ${newPublicPaths.length}장과 함께 광장에 공유했습니다.`:'광장에 공유했습니다. 원본은 개인 연구실에 그대로 남아 있습니다.')}catch(e){await Promise.allSettled(newPublicPaths.map(path=>Storage.removePublic(path)));toast(e?.message||'광장 공유에 실패했습니다.');console.error(e)}finally{setBusy(btn,false)}}
  async function unpublish(type,id){if(!confirm('광장 공유를 취소할까요? 개인 연구실 원본은 삭제되지 않습니다.'))return;const pub=await DB.getPublicationForSource(type,id);await withError(()=>DB.unpublish(type,id),'공유 취소');const paths=[...publicationMediaPaths(pub),pub?.meta?.public_file_path].filter(Boolean);await Promise.allSettled([...new Set(paths)].map(path=>Storage.removePublic(path)));await refreshCurrent();toast('광장에서 내렸습니다.')}
  async function refreshCurrent(){if(state.page==='records')await loadRecords();else if(state.page==='diary')await loadDiary();else if(state.page==='books')await loadBooks();else if(state.page==='square')await loadSquare();else if(state.page==='today')await loadToday()}

  // 광장 (Stitch 2026-11-20). Markup lives in HaruStitchViews; this block only supplies data and state.
  const SQ_CHIP_ON=`${Views.CHIP_ON} whitespace-nowrap`,SQ_CHIP_OFF=`${Views.CHIP_OFF} whitespace-nowrap`;
  const fmtShortDate=v=>v?new Intl.DateTimeFormat('ko-KR',{month:'2-digit',day:'2-digit'}).format(new Date(v)):'';
  function syncCounter(el){const target=el?.dataset.countTarget&&document.getElementById(el.dataset.countTarget);if(target)target.textContent=`${el.value.length} / ${el.maxLength}`}
  async function loadSquare(){if(!cfg.COMMUNITY_ENABLED){$('#squareTabs').classList.add('hidden');$('#squareFeedback').classList.add('hidden');$('#squareDiscover').classList.remove('hidden');$('#communityComposer').classList.add('hidden');$('#squareCategories').classList.add('hidden');$('#squareFeed').innerHTML=Views.squareEmpty('광장을 준비하고 있습니다.',true);return}$('#squareTabs').classList.remove('hidden');$('#squareCategories').classList.remove('hidden');if(state.squareTab==='feedback')return loadFeatures();const rows=await withError(()=>DB.feed(state.squareTab,state.squareCategory),'광장 불러오기');renderFeed(rows)}
  function syncSquareComposer(){const hidden=state.squareTab==='feedback'||state.squareCategory==='forge';$('#communityComposer').classList.toggle('hidden',hidden)}
  function syncSquareCategories(){$$('#squareCategories [data-square-category]').forEach(b=>{const on=b.dataset.squareCategory===state.squareCategory;b.className=on?SQ_CHIP_ON:SQ_CHIP_OFF;b.setAttribute('aria-pressed',String(on))})}
  function switchSquare(tab){state.squareTab=tab;$$('#squareTabs [data-square]').forEach(b=>{const on=b.dataset.square===tab;b.className=on?Views.SQ_TAB_ON:Views.SQ_TAB_OFF;b.setAttribute('aria-pressed',String(on))});$('#squareDiscover').classList.toggle('hidden',tab==='feedback');$('#squareFeedback').classList.toggle('hidden',tab!=='feedback');syncSquareComposer();loadSquare().catch(()=>{})}
  function forgeReaction(p){if(p.source_type!=='forge')return '';return ['destroy','obituary'].includes(p.meta?.forge_event)?'🌼 헌화하기':'👍 멋져요'}
  function squareEmptyText(){if(state.squareTab==='following')return '팔로우한 연구실의 새 공유가 아직 없습니다.';if(state.squareCategory==='forge')return '아직 대장간 소식이 없습니다.';return state.squareCategory==='all'?'아직 광장에 공유된 내용이 없습니다.':`아직 공유된 ${sourceLabel(state.squareCategory)}이 없습니다.`}
  function activateSquareMore(root){requestAnimationFrame(()=>{root.querySelectorAll('[data-square-text]').forEach(text=>{const button=text.parentElement.querySelector('[data-square-more]');if(!button)return;text.classList.add('line-clamp-4');button.textContent='더보기';button.setAttribute('aria-expanded','false');button.classList.toggle('hidden',text.scrollHeight<=text.clientHeight+1)})})}
  function renderFeed(rows){
    const host=$('#squareFeed');
    if(!rows.length){host.innerHTML=Views.squareEmpty(squareEmptyText());return}
    const me=DB.user().id;
    host.innerHTML=rows.map(p=>Views.squareCard(p,{own:p.user_id===me,avatar:avatarMarkup(p.display_name,p.avatar_path,'square-avatar',p.avatar_frame_tier,p.avatar_frame_color,p.avatar_crown_color),title:Shelter.titleBadge(p.active_title),media:publicationMedia(p).map(item=>({url:Storage.publicUrl(item.path),name:item.name})),bookAuthor:publicationBookAuthor(p),profileUrl:`./public.html?slug=${encodeURIComponent(p.slug)}`,time:fmtTime(p.published_at),forgeHtml:p.source_type==='forge'?Forge.publicationCard(p):'',forgeLabel:forgeReaction(p),likeLabel:p.source_type==='forge'?(p.meta?.forge_event==='destroy'?'조의를 표합니다':'축하해요'):'좋아요'})).join('');
    activateSquareMore(host);
  }
  async function toggleFollow(userId,on){if(!ensureCommunityTerms())return;await withError(()=>DB.toggleFollow(userId,on),'팔로우');await loadSquare()}
  async function toggleLike(pubId,on){if(!ensureCommunityTerms())return;const card=$(`[data-publication-card="${pubId}"]`);if(card?.querySelector('.forge-certificate.obituary')){card.classList.remove('flowering');void card.offsetWidth;card.classList.add('flowering')}await withError(()=>DB.toggleLike(pubId,on),'좋아요');await loadSquare()}
  function setCommentToggle(pubId,open){const button=$(`[data-comments="${pubId}"]`);if(!button)return;button.setAttribute('aria-expanded',String(open));button.classList.toggle('text-[#1E3A2F]',open);button.classList.toggle('font-semibold',open);button.classList.toggle('text-[#424844]',!open);button.querySelector('[data-comment-arrow]')?.classList.toggle('rotate-180',open)}
  async function openComments(pubId){const panel=$(`[data-comment-panel="${pubId}"]`);if(!panel)return;const opening=panel.classList.contains('hidden');panel.classList.toggle('hidden',!opening);setCommentToggle(pubId,opening);if(!opening){clearReply(pubId);return}const rows=await withError(()=>DB.comments(pubId),'댓글 불러오기');state.commentThreads.set(pubId,rows);renderComments(pubId)}
  function renderComment(c,replies=[],pubId,first=false){const ctx={avatar:avatarMarkup(c.display_name,c.avatar_path,'square-comment-avatar',c.avatar_frame_tier,c.avatar_frame_color,c.avatar_crown_color),title:Shelter.titleBadge(c.active_title),mine:c.user_id===DB.user().id,time:fmtTime(c.created_at)};return Views.squareComment(c,ctx,pubId,!!c.parent_id,first)+replies.map(r=>renderComment(r,[],pubId)).join('')}
  function renderComments(pubId){const panel=$(`[data-comment-panel="${pubId}"]`),rows=state.commentThreads.get(pubId)||[];if(!panel)return;const roots=rows.filter(c=>!c.parent_id),children=new Map();rows.filter(c=>c.parent_id).forEach(c=>children.set(c.parent_id,[...(children.get(c.parent_id)||[]),c]));panel.querySelector('[data-comment-list]').innerHTML=roots.length?roots.map((c,i)=>renderComment(c,children.get(c.id)||[],pubId,i===0)).join(''):Views.squareCommentsEmpty()}
  async function refreshCommentThread(pubId){const rows=await DB.comments(pubId);state.commentThreads.set(pubId,rows);renderComments(pubId);const count=$(`[data-comments="${pubId}"] .count`);if(count)count.textContent=String(rows.length);$(`[data-comments="${pubId}"]`)?.setAttribute('aria-label',`댓글 ${rows.length}개 보기`);return rows}
  function startReply(pubId,commentId,name){const panel=$(`[data-comment-panel="${pubId}"]`),input=$(`[data-comment-input="${pubId}"]`);state.replyTo={publicationId:pubId,commentId};const line=panel?.querySelector('[data-reply-line]');if(line){line.querySelector('[data-reply-label]').textContent=`${name}님에게 답글 남기는 중`;line.classList.remove('hidden')}if(input){input.placeholder=`${name}님에게 답글 남기기`;input.focus()}}
  function clearReply(pubId){if(state.replyTo?.publicationId===pubId)state.replyTo=null;$(`[data-comment-panel="${pubId}"] [data-reply-line]`)?.classList.add('hidden');const input=$(`[data-comment-input="${pubId}"]`);if(input)input.placeholder='댓글을 입력하세요'}
  const commentInFlight=new Set();
  async function submitComment(pubId){if(!ensureCommunityTerms())return;const input=$(`[data-comment-input="${pubId}"]`),body=input?.value.trim();if(!body||commentInFlight.has(pubId))return;const parent=state.replyTo?.publicationId===pubId?state.replyTo.commentId:null;commentInFlight.add(pubId);try{await withError(()=>DB.addComment(pubId,body,parent),'댓글 등록')}finally{commentInFlight.delete(pubId)}input.value='';clearReply(pubId);await refreshCommentThread(pubId);toast(parent?'답글을 남겼습니다.':'댓글을 남겼습니다.')}
  async function deleteComment(commentId,pubId){if(!confirm('이 댓글을 삭제할까요?'))return;await withError(()=>DB.deleteComment(commentId),'댓글 삭제');await refreshCommentThread(pubId)}
  async function addCommunityPost(){if(!ensureCommunityTerms())return;const input=$('#communityPostBody'),body=input.value.trim();if(!body)return toast('자유글 내용을 입력해 주세요.');const btn=$('#communityPostSubmit');setBusy(btn,true,'올리는 중…');try{await withError(()=>DB.addCommunityPost(body),'자유글 등록');input.value='';syncCounter(input);$('#communityComposer').open=false;state.squareCategory='community';syncSquareCategories();await loadSquare();toast('자유글을 광장에 올렸습니다.')}finally{setBusy(btn,false)}}
  async function loadFeatures(){const rows=await withError(()=>DB.features(),'개선 제안 불러오기');$('#featureList').innerHTML=rows.length?rows.map(f=>Views.squareFeature(f,fmtShortDate(f.created_at))).join(''):Views.squareEmpty('첫 개선 제안을 남겨보세요.')}
  async function addFeature(){if(!ensureCommunityTerms())return;const title=$('#featureTitle').value.trim(),body=$('#featureBody').value.trim();if(!title)return toast('제안 제목을 입력해 주세요.');await withError(()=>DB.addFeature(title,body),'개선 제안 등록');$('#featureTitle').value='';$('#featureBody').value='';syncCounter($('#featureTitle'));syncCounter($('#featureBody'));$('#featureComposer').open=false;await loadFeatures();toast('개선 제안을 올렸습니다.')}
  function openReport(type,id,userId,label='광장 콘텐츠'){state.reportTarget={type,id,userId,label};$('#reportTargetLabel').textContent=`${label}을 신고합니다. 신고 내용은 공개되지 않습니다.`;$('#reportReason').value='spam';$('#reportDetails').value='';$('#reportBlockUser').checked=false;$('#reportBlockRow').classList.toggle('hidden',!userId||userId===DB.user().id);openModal('reportModal')}
  async function submitReport(){const t=state.reportTarget;if(!t)return;const btn=$('#reportSubmit');setBusy(btn,true,'접수 중…');try{await withError(()=>DB.reportContent({target_type:t.type,target_id:t.id,target_user_id:t.userId,reason:$('#reportReason').value,details:$('#reportDetails').value.trim()}),'신고 접수');if($('#reportBlockUser').checked&&t.userId&&t.userId!==DB.user().id)await DB.blockUser(t.userId).catch(()=>{});dismissModal('reportModal');state.reportTarget=null;toast('신고가 비공개로 접수되었습니다.');if(state.page==='square')await loadSquare()}finally{setBusy(btn,false)}}
  async function blockUser(userId,name='사용자'){if(!userId||userId===DB.user().id)return;if(!confirm(`${name}님을 차단할까요? 서로의 광장 콘텐츠와 상호작용이 앱에서 숨겨집니다.`))return;await withError(()=>DB.blockUser(userId),'사용자 차단');toast('사용자를 차단했습니다.');if(state.page==='square')await loadSquare();if(state.page==='settings')await loadBlockedUsers()}
  async function loadBlockedUsers(){state.settings.blocked=cfg.COMMUNITY_ENABLED?await DB.blockedUsers().catch(()=>null):[];renderBlockedUsers()}
  function renderBlockedUsers(){const rows=state.settings.blocked;$('#blockedSection').classList.toggle('hidden',!cfg.COMMUNITY_ENABLED);$('#blockedCount').textContent=rows?`${rows.length}명`:'';$('#blockedUsers').innerHTML=SettingsUI.blocked(rows,row=>avatarMarkup(row.display_name,row.avatar_path,'shrink-0'))}
  async function unblockUser(userId){await withError(()=>DB.unblockUser(userId),'차단 해제');toast('차단을 해제했습니다.');await loadBlockedUsers()}

  async function refreshSupportStatus(){state.supportFailed=false;state.supportStatus=await DB.getSupportStatus().catch(error=>{console.error('후원 내역 불러오기',error);state.supportFailed=true;return{total_amount:0,certificate:null}});return state.supportStatus}
  function renderSupport(status=state.supportFailed?'error':'ready'){const amount=supportTotal();$('#supportTotal').innerHTML=HelpUI.total(status,amount);$('#supportRewards').innerHTML=HelpUI.rewards({status,amount,certificate:state.supportStatus?.certificate,avatar:tier=>avatarMarkup('하루',null,'',tier,'sage','gold')})}
  async function loadSupport(){renderSupport('loading');await refreshSupportStatus();renderSupport();const certificate=state.supportStatus?.certificate,key=`haru:pledge-seen:${DB.user()?.id||''}`;if(state.page==='support'&&certificate&&localStorage.getItem(key)!==String(certificate.certificate_no)){localStorage.setItem(key,String(certificate.certificate_no));setTimeout(openPledgeCertificate,0)}}
  function renderTitleBook(){
    const owned=new Set(state.availableTitles.map(Shelter.safeTitle).filter(Boolean)),codes=Shelter.TITLE_ORDER,chosen=state.titleBookCategory;
    $('#titleBookSummary').textContent=`${codes.length}개 중 ${owned.size}개 획득`;
    // A category without any title yet (성실한 일상) stays out of sight.
    $('#titleBookTabs').innerHTML=SettingsUI.bookTabs(Cosmetics.categories.filter(category=>codes.some(code=>Cosmetics.titleCategory(code)===category.id)),chosen);
    $('#titleBookList').innerHTML=SettingsUI.book(codes.filter(code=>chosen==='all'||Cosmetics.titleCategory(code)===chosen).map(code=>({...Shelter.TITLES[code],owned:owned.has(code)})));
  }
  function openPledgeCertificate(){const certificate=state.supportStatus?.certificate;if(!certificate)return toast('30,000원 후원 완료 후 서약서가 발급됩니다.');const name=state.profile?.display_name||'후원자';$('#pledgeCertificateNumber').textContent=Cosmetics.certificateNumber(certificate.certificate_no);$('#pledgeCertificateBody').textContent=`본 서약서는 ${name} 님의 소중한 응원 덕분에, 제작자 오준호가 하루를 담다를 절대 포기하거나 방치하지 않고 정성을 다해 가꾸어 나갈 것임을 엄숙히 보증합니다.`;$('#pledgeCertificateDate').textContent=`발행 일자 ${Cosmetics.certificateDate(certificate.issued_at)}`;openModal('pledgeCertificateModal')}
  const SETTINGS_VIEWS={'':'settingsMain',profile:'settingsProfile',cosmetics:'settingsCosmetics'};
  async function loadSettings(){
    const view=state.settings,seq=++view.seq,status=name=>{$('#settingsState').innerHTML=SettingsUI.message(name)};
    view.view='';clearProfilePhotoDraft();Object.values(SETTINGS_VIEWS).forEach(id=>$('#'+id).classList.add('hidden'));status('loading');
    try{
      await state.todaySettings.saving;
      const [profile,shelter]=await Promise.all([withError(()=>DB.ensureProfile(),'프로필 불러오기'),DB.shelterLeaderboard().catch(()=>({})),refreshSupportStatus(),loadBlockedUsers()]);
      if(seq!==view.seq)return;
      state.profile=profile;state.todayLayout=TodayLayout.normalize(profile.today_layout);state.availableTitles=[...new Set([...(profile.unlocked_titles||[]),...(shelter.available_titles||[]),...(profile.active_title?[profile.active_title]:[])])];
    }catch{if(seq===view.seq)status('error');return}
    status('ready');fillProfileUI();showSettings(SETTINGS_VIEWS[history.state?.haruSettings]?history.state.haruSettings:'');
  }
  // The list and its two forms (프로필 수정, 꾸미기) are one page; each form is its own history step so Back returns to the list.
  function showSettings(name){
    const p=state.profile;state.settings.view=name;for(const [key,id] of Object.entries(SETTINGS_VIEWS))$('#'+id).classList.toggle('hidden',key!==name);
    clearProfilePhotoDraft();
    if(name==='profile'){for(const [id,value] of [['settingsName',p.display_name],['settingsLabName',p.lab_name],['settingsBio',p.bio],['settingsSlug',p.slug]])$('#'+id).value=value||'';showSlugError('');updateSettingsCounts();renderProfilePhotoEditor()}
    if(name==='cosmetics'){state.frameDraftTier=Frame.safeTier(p.avatar_frame_tier);state.frameDraftColor=Frame.safeColor(p.avatar_frame_color,state.frameDraftTier);state.frameDraftCrownColor=Frame.safeCrownColor(p.avatar_crown_color);state.titleDraft=Shelter.safeTitle(p.active_title);renderCosmetics()}
    state.settings.before=settingsDraft();window.scrollTo({top:0,behavior:'instant'});
  }
  function settingsDraft(){return JSON.stringify(state.settings.view==='profile'?[...['settingsName','settingsLabName','settingsBio','settingsSlug'].map(id=>$('#'+id).value),!!state.profilePhotoFile,state.profilePhotoRemove&&!!state.profile.avatar_path]:[state.frameDraftTier,state.frameDraftColor,state.frameDraftCrownColor,state.titleDraft])}
  const mayLeaveSettings=()=>!state.settings.view||state.settings.before===settingsDraft()||confirm('저장하지 않은 내용이 있습니다. 닫을까요?');
  function openSettings(name){history.pushState({haruPage:'settings',haruSettings:name},'',location.href);showSettings(name)}
  function closeSettings(saved=false){if(!state.settings.view||(!saved&&!mayLeaveSettings()))return;showSettings('');if(history.state?.haruSettings)history.back()}
  function settingsHistory(name){if(name===state.settings.view||!SETTINGS_VIEWS[name])return;if(!mayLeaveSettings()){history.pushState({haruPage:'settings',haruSettings:state.settings.view},'',location.href);return}showSettings(name)}
  function updateSettingsCounts(){$$('[data-count-for]').forEach(el=>{const field=$('#'+el.dataset.countFor);el.textContent=field.value.length+'/'+field.maxLength})}
  function showSlugError(text){$('#settingsSlug').setAttribute('aria-invalid',String(!!text));const note=$('#settingsSlugNote');note.textContent=text||'영문 소문자, 숫자, -로 3자 이상 적어 주세요. 바꾸면 전에 공유한 주소는 열리지 않아요.';note.classList.toggle('text-[#B45650]',!!text);note.classList.toggle('text-[#8E928F]',!text)}
  function handleSettingsClick(e){
    const hit=selector=>e.target.closest(selector);let el;
    if((el=hit('[data-settings-open]')))openSettings(el.dataset.settingsOpen);
    else if(hit('[data-settings-close]'))closeSettings();
    else if(hit('[data-settings-retry]'))void loadSettings();
    else if((el=hit('[data-theme-choice]'))){applyTheme(el.dataset.themeChoice);$$('[data-theme-choice]').forEach(button=>button.setAttribute('aria-pressed',String(button===el)))}
    else if((el=hit('#blockedToggle'))){const open=el.getAttribute('aria-expanded')!=='true';el.setAttribute('aria-expanded',String(open));$('#blockedUsers').classList.toggle('hidden',!open)}
    else if(hit('[data-blocked-retry]'))void loadBlockedUsers();
    else pickCosmetic(e);
  }
  async function saveProfile(){
    const btn=$('#profileSave'),name=$('#settingsName').value.trim(),lab=$('#settingsLabName').value.trim(),slug=$('#settingsSlug').value.trim().toLowerCase(),bio=$('#settingsBio').value;
    if(!name){toast('이름을 적어 주세요.');$('#settingsName').focus();return}if(!lab){toast('공간 이름을 적어 주세요.');$('#settingsLabName').focus();return}
    if(slug!==state.profile.slug&&!SettingsUI.slugOk(slug)){showSlugError('영문 소문자, 숫자, -로 3자 이상 적어 주세요.');$('#settingsSlug').focus();return}
    const photo=state.profilePhotoFile,oldPath=state.profile.avatar_path||null;let uploadedPath=null;setBusy(btn,true,'저장 중…');
    try{
      if(photo)uploadedPath=await withError(()=>Storage.uploadProfileImage(photo),'프로필 사진 업로드');
      const avatarPath=uploadedPath||(state.profilePhotoRemove?null:oldPath);
      state.profile=await withError(()=>DB.updateProfile({display_name:name,lab_name:lab,...(slug===state.profile.slug?{}:{slug}),bio,avatar_path:avatarPath}),'프로필 저장');
      if(oldPath&&oldPath!==avatarPath)Storage.removePublic(oldPath).catch(error=>console.warn('이전 프로필 사진 정리 실패',error));
      fillProfileUI();if(state.settings.view==='profile')closeSettings(true);toast('프로필을 저장했습니다.');
    }catch(error){if(uploadedPath)await Storage.removePublic(uploadedPath).catch(()=>{});if(error?.cause?.code==='23505')showSlugError('이미 쓰고 있는 주소예요. 다른 ID를 적어 주세요.')}finally{setBusy(btn,false)}
  }
  async function saveCosmetics(){const btn=$('#cosmeticsSave');setBusy(btn,true,'저장 중…');try{state.profile=await withError(()=>DB.updateProfile({avatar_frame_tier:state.frameDraftTier,avatar_frame_color:state.frameDraftColor,avatar_crown_color:['crown','blossom'].includes(state.frameDraftTier)?(state.frameDraftCrownColor||null):null,active_title:Shelter.safeTitle(state.titleDraft)}),'테두리 · 칭호 저장');fillProfileUI();if(state.settings.view==='cosmetics')closeSettings(true);toast('테두리와 칭호를 저장했습니다.')}catch{}finally{setBusy(btn,false)}}
  async function togglePublicProfile(){
    const btn=$('#publicProfileToggle'),next=!state.profile.public_profile;btn.disabled=true;
    try{
      if(!next&&(await withError(()=>DB.listOwnPublications(),'공유한 글 확인')).length)return toast('공개 프로필을 끄려면 먼저 공유 중인 항목을 광장에서 내려주세요.');
      state.profile=await withError(()=>DB.updateProfile({public_profile:next}),'공개 프로필 설정');toast(next?'공개 프로필을 켰습니다.':'공개 프로필을 껐습니다.');
    }catch{}finally{fillProfileUI()}
  }
  async function exportData(){const btn=$('#exportData'),name=$('#exportDataName');btn.disabled=true;setBusy(name,true,'백업 파일 만드는 중…');try{const data=await withError(()=>DB.exportData(),'데이터 내보내기'),blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`personal-lab-export-${DB.today()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('백업 파일을 내보냈습니다.')}catch{}finally{setBusy(name,false);btn.disabled=false}}
  async function restoreDataFile(event){const input=event.currentTarget,file=input.files?.[0];if(!file)return;let serverAttempt=false;try{if(file.size>10*1024*1024)throw new Error('복원 파일은 10MB 이하여야 합니다.');let backup;try{backup=JSON.parse(await file.text())}catch{throw new Error('JSON 파일을 읽을 수 없습니다.')}if(!backup||![3,4].includes(backup.version)||!Array.isArray(backup.profiles)||backup.profiles.length!==1)throw new Error('지원하는 하루를 담다 백업 파일이 아닙니다.');if(backup.profiles[0]?.id!==DB.user().id)throw new Error('현재 로그인한 계정에서 만든 백업만 복원할 수 있습니다.');if(!confirm('백업의 개인 생활 데이터를 현재 계정에 합칠까요?\n\n현재 데이터는 삭제하지 않습니다. 첨부파일과 광장 활동은 자동 복원하지 않습니다.'))return;serverAttempt=true;const result=await withError(()=>DB.restoreData(backup),'데이터 복원');toast(`${Number(result.restored||0)}개 항목을 확인해 복원했습니다.`);budgetUI.invalidate();await refreshCurrent()}catch(e){if(!serverAttempt)toast(e.message||'데이터 복원에 실패했습니다.')}finally{input.value=''}}

  async function doLogout(){if(isGuest()&&!confirm('게스트 체험을 종료하면 이 익명 ID의 데이터와 광장 작성물을 다시 관리할 수 없습니다. 그래도 종료할까요?'))return;await Notify?.dispose();await DB.signOut();location.reload()}
  async function deleteAccount(){const btn=$('#deleteAccountConfirm');setBusy(btn,true,'삭제 중…');try{await withError(()=>DB.deleteAccount(),'계정 삭제');await DB.signOut().catch(()=>{});location.replace('./delete-account.html?deleted=1')}finally{setBusy(btn,false)}}

  function quick(type){dismissModal('quickModal');if(type==='record'){route('records').then(()=>$('#recordBody').focus())}else if(type==='event'){route('calendar').then(()=>$('#eventName').focus())}else if(type==='idea'){state.labTab='ideas';route('lab').then(()=>{openNewIdea()})}else if(type==='project'){state.labTab='projects';route('lab').then(()=>{$('#module-projects .module-add').open=true;$('#projectTitle').focus()})}else if(type==='finance'){state.labTab='finance';route('personal').then(()=>$('#financeAmount').focus())}}

  document.addEventListener('keydown',e=>{const go=e.target.closest?.('[data-go][role="button"],[data-select-day][role="button"],[data-habit-toggle][role="button"]');if(go&&(e.key==='Enter'||e.key===' ')){e.preventDefault();go.click()}});
  document.addEventListener('click',async e=>{
    const notificationDelete=e.target.closest('[data-notification-delete]');if(notificationDelete){e.stopPropagation();await deleteNotification(notificationDelete.closest('[data-notification-key]'));return}
    const notificationMain=e.target.closest('[data-notification-open]');if(notificationMain){await activateNotification(notificationMain.closest('[data-notification-key]'));return}
    const copyToggle=e.target.closest('[data-toggle-copy]');if(copyToggle){const wrap=copyToggle.closest('[data-collapsible]'),text=wrap?.querySelector('.collapsible-text'),expanding=!wrap?.classList.contains('expanded');if(!wrap||!text)return;if(wrap.dataset.notificationKey)void readNotification((state.notifications||[]).find(x=>x.key===wrap.dataset.notificationKey),wrap);wrap.classList.toggle('expanded',expanding);text.classList.toggle('clamped',!expanding);copyToggle.textContent=expanding?'접기':'더보기';copyToggle.setAttribute('aria-expanded',String(expanding));if(!expanding){const card=wrap.closest('article');if(card&&card.getBoundingClientRect().top<72)card.scrollIntoView({block:'start'})}return}
    const todayCountdown=e.target.closest('[data-today-countdown-day]');if(todayCountdown){const target=new Date(`${todayCountdown.dataset.todayCountdownDay}T00:00:00`);state.calendarView=new Date(target.getFullYear(),target.getMonth(),1);state.selectedDay=target;await route('calendar');return}
    const go=e.target.closest('[data-go]');if(go){e.preventDefault();const modal=go.closest('.modal-backdrop');if(modal)dismissModal(modal.id);if(go.dataset.labTab)state.labTab=go.dataset.labTab;route(go.dataset.go).catch(()=>{});return}
    const close=e.target.closest('[data-close-modal]');if(close){closeModal(close.dataset.closeModal);return}
    if(e.target.classList.contains('modal-backdrop')){closeModal(e.target.id);return}
    const quickBtn=e.target.closest('[data-quick]');if(quickBtn){quick(quickBtn.dataset.quick);return}
    const todoToggle=e.target.closest('[data-todo-toggle]');if(todoToggle){await withError(()=>DB.toggleTodo(todoToggle.dataset.todoToggle,todoToggle.dataset.done!=='true'),'오늘 할 일 변경');state.todos=await DB.listTodos(DB.today());renderTodos();return}
    const todoMove=e.target.closest('[data-todo-move]');if(todoMove){await withError(()=>DB.moveTodo(todoMove.dataset.todoMove,shiftDay(DB.today(),1)),'오늘 할 일 이동');state.todos=await DB.listTodos(DB.today());renderTodos();toast('내일 할 일로 옮겼습니다.');return}
    const todoDelete=e.target.closest('[data-todo-delete]');if(todoDelete){if(!confirm('이 할 일을 삭제할까요?'))return;await withError(()=>DB.deleteTodo(todoDelete.dataset.todoDelete),'오늘 할 일 삭제');state.todos=await DB.listTodos(DB.today());renderTodos();return}
    const openRecordBtn=e.target.closest('[data-open-record-page]');if(openRecordBtn){await openRecordPage(openRecordBtn.dataset.openRecordPage);return}
    const editDiary=e.target.closest('[data-edit-diary]');if(editDiary){startDiaryEdit(editDiary.dataset.editDiary);return}
    const editBook=e.target.closest('[data-edit-book]');if(editBook){startBookEdit(editBook.dataset.editBook);return}
    const delSimple=e.target.closest('[data-delete-simple-record]');if(delSimple){await deleteSimpleRecord(delSimple.dataset.deleteSimpleRecord,delSimple.dataset.returnPage);return}
    const rmDiaryNew=e.target.closest('[data-remove-new-diary-photo]');if(rmDiaryNew){const i=Number(rmDiaryNew.dataset.removeNewDiaryPhoto),item=state.newDiaryFiles[i];if(item?.url)URL.revokeObjectURL(item.url);state.newDiaryFiles.splice(i,1);renderDiaryFiles();return}
    const rmDiaryMedia=e.target.closest('[data-remove-diary-media]');if(rmDiaryMedia){await removeDiaryMedia(rmDiaryMedia.dataset.removeDiaryMedia);return}
    const titleBookTab=e.target.closest('[data-title-book-category]');if(titleBookTab){state.titleBookCategory=titleBookTab.dataset.titleBookCategory;renderTitleBook();return}
    const day=e.target.closest('[data-select-day]');if(day){state.selectedDay=new Date(`${day.dataset.selectDay}T00:00:00`);renderCalendar();renderSelectedDay();return}
    const habit=e.target.closest('[data-habit-toggle]');if(habit){await toggleHabit(habit.dataset.habitToggle,habit.dataset.day);return}
    const ev=e.target.closest('[data-event-toggle]');if(ev){await toggleEvent(ev.dataset.eventToggle,ev.dataset.done==='true');return}
    const editEvent=e.target.closest('[data-edit-event]');if(editEvent){startEventEdit(editEvent.dataset.editEvent);return}
    const editHabit=e.target.closest('[data-edit-habit]');if(editHabit){startHabitEdit(editHabit.dataset.editHabit);return}
    const delEvent=e.target.closest('[data-delete-event]');if(delEvent){if(!confirm('이 일정을 삭제할까요?'))return;await withError(()=>DB.deleteEvent(delEvent.dataset.deleteEvent),'일정 삭제');await loadCalendar();return}
    const moveEvent=e.target.closest('[data-move-event]');if(moveEvent){await moveEventNext(moveEvent);return}
    const delHabit=e.target.closest('[data-delete-habit]');if(delHabit){await withError(()=>DB.deleteHabit(delHabit.dataset.deleteHabit),'체크리스트 삭제');await loadCalendar();return}
    const editRecord=e.target.closest('[data-edit-record]');if(editRecord){startRecordEdit(editRecord.dataset.editRecord);return}
    const favRecord=e.target.closest('[data-favorite-record]');if(favRecord){toggleFavorite(favRecord.dataset.favoriteRecord);return}
    const delRecord=e.target.closest('[data-delete-record]');if(delRecord){await deleteRecord(delRecord.dataset.deleteRecord);return}
    const rmNew=e.target.closest('[data-remove-new-photo]');if(rmNew){const i=Number(rmNew.dataset.removeNewPhoto),item=state.newRecordFiles[i];if(item?.url)URL.revokeObjectURL(item.url);state.newRecordFiles.splice(i,1);renderNewRecordFiles();return}
    const rmExisting=e.target.closest('[data-remove-existing-photo]');if(rmExisting){await removeExistingMedia(rmExisting.dataset.removeExistingPhoto);return}
    const moveMedia=e.target.closest('[data-move-media]');if(moveMedia){await moveExistingMedia(moveMedia.dataset.moveMedia,moveMedia.dataset.direction);return}
    const light=e.target.closest('[data-lightbox]');if(light&&light.dataset.lightbox){const galleryHost=light.closest('[data-lightbox-gallery],.record-gallery'),gallery=[...(galleryHost||light.parentElement).querySelectorAll('[data-lightbox]')].map(x=>x.dataset.lightbox).filter(Boolean);state.lightboxUrls=gallery;state.lightboxIndex=Math.max(0,gallery.indexOf(light.dataset.lightbox));setLightboxScale(1);$('#lightboxImage').src=state.lightboxUrls[state.lightboxIndex];$('#lightbox').classList.add('show');history.pushState({haruPage:state.page,haruOverlay:'lightbox'},'',location.href);return}
    const openProj=e.target.closest('[data-open-project]');if(openProj){if(state.page!=='lab'){state.labTab='projects';await route('lab')}openProject(openProj.dataset.openProject);return}
    const rmIdeaNew=e.target.closest('[data-remove-new-idea-photo]');if(rmIdeaNew){const index=Number(rmIdeaNew.dataset.removeNewIdeaPhoto),item=state.newIdeaFiles[index];if(item?.url)URL.revokeObjectURL(item.url);state.newIdeaFiles.splice(index,1);renderIdeaFiles();return}
    const rmIdeaSaved=e.target.closest('[data-remove-idea-photo]');if(rmIdeaSaved){state.ideaRemoved.add(rmIdeaSaved.dataset.removeIdeaPhoto);renderIdeaFiles();return}
    if(e.target.closest('[data-idea-photo-add]')){$('#ideaImages').click();return}
    if(e.target.closest('[data-idea-search-reset]')){resetIdeaSearch();return}
    const ideaRetry=e.target.closest('[data-idea-retry]');if(ideaRetry){setBusy(ideaRetry,true,'불러오는 중…');await loadLab().catch(()=>{});return}
    const editIdea=e.target.closest('[data-edit-idea]');if(editIdea){startIdeaEdit(editIdea.dataset.editIdea);return}
    const delIdea=e.target.closest('[data-delete-idea]');if(delIdea){if(!state.ideaSaving&&confirm('아이디어와 첨부 사진을 삭제할까요?'))await deleteIdea(delIdea.dataset.deleteIdea);return}
    const conv=e.target.closest('[data-convert-idea]');if(conv){await convertIdea(conv.dataset.convertIdea);return}
    const dl=e.target.closest('[data-download-work]');if(dl){const w=state.works.find(x=>x.id===dl.dataset.downloadWork);if(w?.file_path)await Storage.downloadPrivate(w.file_path,w.file_name||'download').catch(err=>toast(err.message));return}
    const editWorkBtn=e.target.closest('[data-edit-work]');if(editWorkBtn){await editWork(editWorkBtn.dataset.editWork);return}
    const delWork=e.target.closest('[data-delete-work]');if(delWork){await deleteWork(delWork.dataset.deleteWork);return}
    const delFin=e.target.closest('[data-delete-finance]');if(delFin){if(!confirm('이 가계부 기록을 삭제할까요?'))return;await withError(()=>DB.deleteFinance(delFin.dataset.deleteFinance),'가계부 삭제');if(state.financeEdit===delFin.dataset.deleteFinance)state.financeEdit=null;await loadLab();return}
    if(e.target.closest('[data-finance-more]')){const from=state.financeLimit;state.financeLimit+=80;renderFinance();$$('#transactionList [data-edit-finance]')[from]?.focus({preventScroll:true});return}
    const editFin=e.target.closest('[data-edit-finance]');if(editFin){startFinanceEdit(editFin.dataset.editFinance);return}const finSave=e.target.closest('[data-finance-edit-save]');if(finSave){await saveFinanceEdit(finSave);return}if(e.target.closest('[data-finance-edit-cancel]')){state.financeEdit=null;renderFinance();return}const finChip=e.target.closest('[data-finance-category]');if(finChip){$('#financeCategory').value=finChip.dataset.financeCategory;renderFinanceChips();return}const finType=e.target.closest('[data-finance-type]');if(finType){setFinanceType(finType.dataset.financeType);return}
    const pub=e.target.closest('[data-publish]');if(pub){const [type,id]=pub.dataset.publish.split(':');openPublish(type,id);return}
    const unpub=e.target.closest('[data-unpublish]');if(unpub){const [type,id]=unpub.dataset.unpublish.split(':');await unpublish(type,id);return}
    const follow=e.target.closest('[data-follow]');if(follow){await toggleFollow(follow.dataset.follow,follow.dataset.on==='true');return}
    const like=e.target.closest('[data-like]');if(like){await toggleLike(like.dataset.like,like.dataset.on==='true');return}
    const comments=e.target.closest('[data-comments]');if(comments){await openComments(comments.dataset.comments);return}
    const reply=e.target.closest('[data-reply-comment]');if(reply){startReply(reply.dataset.replyPublication,reply.dataset.replyComment,reply.dataset.replyName);return}const replyCancel=e.target.closest('[data-reply-cancel]');if(replyCancel){clearReply(replyCancel.dataset.replyCancel);return}const sqMore=e.target.closest('[data-square-more]');if(sqMore){const text=sqMore.parentElement.querySelector('[data-square-text]'),expanding=sqMore.getAttribute('aria-expanded')!=='true';text?.classList.toggle('line-clamp-4',!expanding);sqMore.textContent=expanding?'접기':'더보기';sqMore.setAttribute('aria-expanded',String(expanding));return}
    const submitInline=e.target.closest('[data-submit-comment]');if(submitInline){await submitComment(submitInline.dataset.submitComment);return}
    const delComment=e.target.closest('[data-delete-comment]');if(delComment){await deleteComment(delComment.dataset.deleteComment,delComment.dataset.commentPublication);return}
    const report=e.target.closest('[data-report-type]');if(report){openReport(report.dataset.reportType,report.dataset.reportId||null,report.dataset.reportUser||null,report.dataset.reportLabel||'광장 콘텐츠');return}
    const block=e.target.closest('[data-block-user]');if(block){await blockUser(block.dataset.blockUser,block.dataset.blockName||'사용자');return}
    const unblock=e.target.closest('[data-unblock-user]');if(unblock){await unblockUser(unblock.dataset.unblockUser);return}
    const vote=e.target.closest('[data-vote]');if(vote){if(!ensureCommunityTerms())return;await DB.toggleFeatureVote(vote.dataset.vote,vote.dataset.on==='true');await loadFeatures();return}
    const copy=e.target.closest('[data-copy-link]');if(copy){const url=new URL(copy.dataset.copyLink,location.href).href;try{await navigator.clipboard.writeText(url);toast('공개 연구실 링크를 복사했습니다.')}catch{toast(url)}return}
  });

  function bind(){
    $('#page-today-settings').addEventListener('click',handleTodaySettingsClick);
    window.addEventListener('haru:notification-action',event=>void handleNotificationAction(event.detail));window.addEventListener('haru:notification-settings-saved',event=>{const result=event.detail?.result;if(result?.native&&result.permission!=='granted')toast('기기 알림 권한이 꺼져 있습니다. Android 설정에서 허용해 주세요.');else toast('알림 설정을 저장했습니다.');void refreshNotificationBadge()});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&DB.user())void refreshNotificationBadge()});
    $('#openTitleBook').addEventListener('click',()=>{state.titleBookCategory='all';renderTitleBook();openModal('titleBookModal')});
    $('#page-support').addEventListener('click',event=>{if(event.target.closest('[data-pledge-open]'))openPledgeCertificate();else if(event.target.closest('[data-support-retry]'))loadSupport()});
    $$('[data-help-list]').forEach(host=>host.addEventListener('click',handleHelpClick));$$('[data-help-form]').forEach(form=>{form.addEventListener('submit',submitHelp);form.addEventListener('input',syncHelpForm)});
    $('#pledgeCertificateSave').addEventListener('click',()=>Cosmetics.downloadCertificate(state.supportStatus,state.profile?.display_name||'후원자'));
    window.HaruWorkoutUI.init({db:DB,notify:toast});
    $('#todayHabitSettings').addEventListener('click',async()=>{await route('calendar');const settings=$('#habitConfig');settings.open=true;settings.scrollIntoView({behavior:'smooth',block:'start'})});
    $('#todayProteinOpen').addEventListener('click',async()=>{await route('workout');await window.HaruWorkoutUI.openProtein()});
    $('#todayProteinAdd').addEventListener('click',addTodayProtein);$('#todayFinanceAdd').addEventListener('click',addTodayFinance);$$('[data-today-finance-type]').forEach(button=>button.addEventListener('click',()=>setTodayFinanceType(button.dataset.todayFinanceType)));
    $('#todayFinanceAmount').addEventListener('input',e=>{const digits=e.target.value.replace(/[^0-9]/g,'');e.target.value=digits?Number(digits).toLocaleString('ko-KR'):''});
    ['record','diary'].forEach(name=>window.HaruWritingTemplates.bind({body:$('#'+name+'Body'),button:$('#'+name+'TemplateToggle'),panel:$('#'+name+'TemplateOptions'),hint:$('#'+name+'TemplateHint'),notify:toast}));
    $$('[data-auth-mode]').forEach(b=>b.addEventListener('click',()=>authMode(b.dataset.authMode)));$('#authForm').addEventListener('submit',submitAuth);$('#findAccount').addEventListener('click',()=>openModal('findAccountModal'));$('#forgotPassword').addEventListener('click',requestPasswordReset);$('#signupEmailAction').addEventListener('click',sendOrVerifySignupOtp);$('#signupOtpCode').addEventListener('input',e=>e.target.value=e.target.value.replace(/\D/g,'').slice(0,6));$('#signupOtpResend').addEventListener('click',resendSignupOtp);$('#signupDetailsEdit').addEventListener('click',()=>{resetSignupVerification();$('#authEmail').focus()});$('#guestLoginOpen').addEventListener('click',startGuest);$('#onboardingForm').addEventListener('submit',submitOnboarding);$('#onboardingName').addEventListener('input',()=>{if(!$('#onboardingLabName').dataset.custom)$('#onboardingLabName').value=$('#onboardingName').value.trim();updateOnboardingPreview()});$('#onboardingLabName').addEventListener('input',()=>{$('#onboardingLabName').dataset.custom='1';updateOnboardingPreview()});$('#onboardingLogout').addEventListener('click',doLogout);authMode('signin');
    $('#quickMain')?.addEventListener('click',()=>openModal('quickModal'));$('#quickRecordSave').addEventListener('click',quickRecord);$('#todayTodoAdd').addEventListener('click',addTodo);$('#todayTodoInput').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addTodo()}});$('#diaryDate').value=DB.today();$('#diarySave').addEventListener('click',saveDiary);$('#diaryCancel').addEventListener('click',closeDiary);$('#diaryNewBtn').addEventListener('click',openNewDiary);$('#diaryClose').addEventListener('click',closeDiary);$('#diaryMoodChips').addEventListener('click',e=>{const chip=e.target.closest('[data-diary-mood]');if(chip){DiaryUI.pickMood($('#diaryMood'),chip.dataset.diaryMood);syncDiaryComposer()}});['input','change'].forEach(type=>$('#diaryDate').addEventListener(type,syncDiaryComposer));$('#diaryList').addEventListener('click',e=>{if(e.target.closest('[data-diary-search-reset]'))resetDiarySearch()});$('#diaryImages').addEventListener('change',previewDiaryFiles);['#diaryDate','#diaryMood','#diaryTitle','#diaryBody'].forEach(sel=>$(sel).addEventListener('input',scheduleDiaryDraft));$('#diarySearch').addEventListener('input',renderDiary);$('#diarySearchDate').addEventListener('change',renderDiary);$('#diarySearchMood').addEventListener('change',renderDiary);$('#diarySearchReset').addEventListener('click',resetDiarySearch);$('#bookSave').addEventListener('click',saveBook);$('#bookCancel').addEventListener('click',closeBook);$('#bookClose').addEventListener('click',closeBook);$('#bookNewBtn').addEventListener('click',openNewBook);$('#bookSearch').addEventListener('input',renderBooks);$('#bookFilter').addEventListener('change',renderBooks);$('#bookSearchReset').addEventListener('click',resetBookSearch);$('#bookList').addEventListener('click',e=>{if(e.target.closest('[data-book-search-reset]'))resetBookSearch()});$('#bookList').addEventListener('toggle',e=>{if(e.target.open)e.target.querySelector('div')?.scrollIntoView({block:'nearest'})},true);['#bookTitle','#bookAuthor','#bookNote'].forEach(sel=>$(sel).addEventListener('input',scheduleBookDraft));$('#bookTitle').addEventListener('input',()=>setBookTitleError(false));const pickBook=(sel,value)=>{$(sel).value=value;syncBookComposer();scheduleBookDraft()};$('#bookStatusButtons').addEventListener('click',e=>{const b=e.target.closest('[data-book-status]');if(b)pickBook('#bookStatus',b.dataset.bookStatus)});$('#bookStars').addEventListener('click',e=>{const b=e.target.closest('[data-book-star]');if(b)pickBook('#bookRating',b.dataset.bookStar)});$('#bookRatingClear').addEventListener('click',()=>pickBook('#bookRating',''));$('#globalSearch').addEventListener('input',()=>{state.search.limit=SearchUI.PAGE;renderGlobalSearch()});$('#globalSearch').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing)e.target.blur()});$('#page-search').addEventListener('click',handleSearchClick);$('#notificationReadAll').addEventListener('click',readAllNotifications);
    ['#recordDate','#recordBody','#recordTags'].forEach(sel=>$(sel).addEventListener('input',scheduleDraft));$('#recordImages').addEventListener('change',previewRecordFiles);$('#recordSave').addEventListener('click',saveRecord);$('#recordCancelEdit').addEventListener('click',closeRecord);$('#recordClose').addEventListener('click',closeRecord);$('#recordNewBtn').addEventListener('click',openNewRecord);['input','change'].forEach(type=>$('#recordDate').addEventListener(type,syncRecordComposer));$('#recordFilterTabs').addEventListener('click',e=>{const tab=e.target.closest('[data-record-filter]');if(tab){$('#recordFilter').value=tab.dataset.recordFilter;renderRecords()}});$('#recordList').addEventListener('click',e=>{if(e.target.closest('[data-record-search-reset]'))resetRecordSearch()});$('#recordSearch').addEventListener('input',renderRecords);$('#recordFilter').addEventListener('change',renderRecords);$('#recordSort').addEventListener('change',renderRecords);
    $('#calPrev').addEventListener('click',()=>moveCalendar(-1));$('#calPrevMobile')?.addEventListener('click',()=>moveCalendar(-1));$('#calNext').addEventListener('click',()=>moveCalendar(1));$('#calNextMobile')?.addEventListener('click',()=>moveCalendar(1));$('#calToday').addEventListener('click',()=>{state.calendarView=new Date();state.calendarView.setDate(1);state.selectedDay=new Date();loadCalendar()});$('#eventAdd').addEventListener('click',addEvent);$('#financeType').addEventListener('change',syncFinanceCategories);syncFinanceCategories();setFinanceType('expense');setTodayFinanceType('expense');document.addEventListener('submit',event=>{const form=event.target.closest?.('[data-comment-form]');if(!form)return;event.preventDefault();void submitComment(form.dataset.commentForm)});$('#eventCancel').addEventListener('click',cancelEventEdit);$('#habitSchedule').addEventListener('change',()=>{const type=$('#habitSchedule').value;$('#habitWeeklyCountWrap').classList.toggle('hidden',type!=='weekly_n');$('#habitWeekdayPicker').classList.toggle('hidden',type!=='selected_weekdays')});$('#habitCancel').addEventListener('click',()=>{resetHabitEditor();renderSelectedDay()});$('#habitAdd').addEventListener('click',async()=>{const name=$('#habitNewName').value.trim();if(!name)return toast('체크리스트 이름을 입력해 주세요.');const schedule=habitScheduleValue();if(!schedule)return toast('요일을 하나 이상 선택해 주세요.');if(state.habitEdit){await withError(()=>DB.updateHabit(state.habitEdit.id,name,schedule),'체크리스트 수정');toast('체크리스트를 수정했습니다.')}else{await withError(()=>DB.addHabit(name,schedule),'체크리스트 추가');toast('체크리스트를 추가했습니다.')}resetHabitEditor();await loadCalendar()});$('#page-goals').addEventListener('click',handleGoalClick);for(const kind of ['final','monthly'])$('#'+goalForms[kind].title).addEventListener('input',()=>setGoalError(kind,false));
    $$('#labTabs [data-module]').forEach(b=>b.addEventListener('click',()=>switchLabTab(b.dataset.module)));$('#projectAdd').addEventListener('click',addProject);$('#projectDetailSave').addEventListener('click',saveProjectDetail);$('#projectDelete').addEventListener('click',async()=>{if(state.projectEdit&&confirm('프로젝트를 삭제할까요?')){await DB.deleteProject(state.projectEdit.id);dismissModal('projectModal');await loadLab()}});$('#ideaImages').addEventListener('change',previewIdeaFiles);$('#ideaAdd').addEventListener('click',addIdea);$('#ideaCancel').addEventListener('click',closeIdeaComposer);$('#ideaClose').addEventListener('click',closeIdeaComposer);$('#ideaNewBtn').addEventListener('click',openNewIdea);$('#ideaTitle').addEventListener('input',()=>showIdeaTitleError(false));$('#workAdd').addEventListener('click',addWork);$('#financeAdd').addEventListener('click',addFinance);$('#financePrevMonth').addEventListener('click',()=>moveFinanceMonth(-1));$('#financeNextMonth').addEventListener('click',()=>moveFinanceMonth(1));$('#financeThisMonth').addEventListener('click',()=>{state.financeView=new Date();$('#financeSearchDate').value='';renderFinance()});$('#financeAnalysisExpense').addEventListener('click',()=>{financeAnalysisType='expense';renderFinance()});$('#financeAnalysisIncome').addEventListener('click',()=>{financeAnalysisType='income';renderFinance()});$('#financeSearchName').addEventListener('input',renderFinance);$('#financeSearchDate').addEventListener('change',e=>{if(e.target.value){const [year,month]=e.target.value.split('-').map(Number);state.financeView=new Date(year,month-1,1)}renderFinance()});$('#financeSearchType').addEventListener('change',renderFinance);$('#financeSearchCategory').addEventListener('change',renderFinance);$('#financeSearchReset').addEventListener('click',resetFinanceSearch);$('#financeDate').value=DB.today();$('#financeAmount').addEventListener('input',e=>{const d=e.target.value.replace(/[^0-9]/g,'');e.target.value=d?Number(d).toLocaleString('ko-KR'):''});
    $$('#squareTabs [data-square]').forEach(b=>b.addEventListener('click',()=>switchSquare(b.dataset.square)));$$('[data-square-category]').forEach(b=>b.addEventListener('click',()=>{state.squareCategory=b.dataset.squareCategory;syncSquareCategories();syncSquareComposer();loadSquare().catch(()=>{})}));$$('#page-square [data-count-target]').forEach(el=>el.addEventListener('input',()=>syncCounter(el)));$('#communityPostSubmit').addEventListener('click',addCommunityPost);$('#featureSubmit').addEventListener('click',addFeature);$('#publishConfirm').addEventListener('click',publishCurrent);$('#communityTermsCheck').addEventListener('change',e=>$('#communityTermsAccept').disabled=!e.target.checked);$('#communityTermsAccept').addEventListener('click',acceptCommunityTerms);$('#reportSubmit').addEventListener('click',submitReport);
    $('#page-settings').addEventListener('click',handleSettingsClick);$('#settingsProfile').addEventListener('input',event=>{updateSettingsCounts();if(event.target.id==='settingsSlug')showSlugError('')});$('#settingsTimezone').addEventListener('change',event=>{const zone=event.target.value;localStorage.setItem(`lab:timezone:${DB.user().id}`,zone);$('#settingsTimezoneText').textContent=SettingsUI.zoneName(zone)});for(const id of ['notificationMorningTime','notificationEveningTime'])$('#'+id).addEventListener('click',event=>{try{event.currentTarget.showPicker?.()}catch{}});$('#settingsAvatarInput').addEventListener('change',selectProfilePhoto);$('#settingsAvatarRemove').addEventListener('click',removeProfilePhoto);$('#profileSave').addEventListener('click',saveProfile);$('#cosmeticsSave').addEventListener('click',saveCosmetics);globalThis.addEventListener('haru:profile-refresh',event=>{if(event.detail){state.profile=event.detail;fillProfileUI()}});$('#publicProfileToggle').addEventListener('click',togglePublicProfile);$('#exportData').addEventListener('click',exportData);$('#restoreDataFile').addEventListener('change',restoreDataFile);$('#logoutBtn').addEventListener('click',doLogout);$('#deleteAccountOpen').addEventListener('click',()=>{$('#deleteConfirmText').value='';$('#deleteAccountConfirm').disabled=true;openModal('deleteModal')});$('#deleteConfirmText').addEventListener('input',e=>$('#deleteAccountConfirm').disabled=e.target.value.trim()!=='삭제합니다');$('#deleteAccountConfirm').addEventListener('click',deleteAccount);$('#nativeWidgetSettings')?.classList.toggle('hidden',!nativeApp);
    const closeViewer=()=>history.state?.haruOverlay==='lightbox'?history.back():closeLightbox();$('#lightboxClose').addEventListener('click',closeViewer);$('#lightboxPrev').addEventListener('click',()=>moveLightbox(-1));$('#lightboxNext').addEventListener('click',()=>moveLightbox(1));$('#lightbox').addEventListener('click',e=>{if(e.target.id==='lightbox')closeViewer()});let pinchStart=0,pinchScale=1;const image=$('#lightboxImage'),distance=touches=>Math.hypot(touches[0].clientX-touches[1].clientX,touches[0].clientY-touches[1].clientY);image.addEventListener('touchstart',e=>{if(e.touches.length===2){pinchStart=distance(e.touches);pinchScale=state.lightboxScale;e.preventDefault()}},{passive:false});image.addEventListener('touchmove',e=>{if(e.touches.length===2&&pinchStart){setLightboxScale(pinchScale*distance(e.touches)/pinchStart);e.preventDefault()}},{passive:false});image.addEventListener('touchend',()=>{pinchStart=0});image.addEventListener('dblclick',()=>setLightboxScale(state.lightboxScale>1?1:2.5));document.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')moveLightbox(-1);if(e.key==='ArrowRight')moveLightbox(1);if(e.key==='Escape'){const overlay=history.state?.haruOverlay;if(overlay)history.back();else{$$('.modal-backdrop.show').forEach(m=>hideModal(m.id));closeLightbox()}}});
    $('#labSearch').addEventListener('input',()=>{renderProjects();renderIdeas();renderWorks();renderFinance();renderAllLab()});$('#projectProgress')?.closest('.field')?.classList.add('hidden');
    if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js?v=20261107-notifications-v1').catch(()=>{});
  }


  function setupDesignDisclosures(){
    document.addEventListener('click',e=>{document.querySelectorAll('.action-menu[open],[data-square-menu][open],[data-diary-menu][open],[data-record-menu][open],[data-idea-menu][open],[data-book-menu][open]').forEach(menu=>{if(!menu.contains(e.target)){menu.open=false}else if(e.target.closest('button')){menu.open=false;menu.querySelector('summary').focus()}})});
    document.addEventListener('toggle',e=>{if(e.target.matches?.('.action-menu,[data-square-menu],[data-diary-menu],[data-record-menu],[data-idea-menu],[data-book-menu]'))e.target.querySelector('summary').setAttribute('aria-expanded',String(e.target.open))},true);
    document.addEventListener('keydown',e=>{if(e.key==='Escape'){const menu=document.querySelector('.action-menu[open],[data-square-menu][open],[data-diary-menu][open],[data-record-menu][open],[data-idea-menu][open],[data-book-menu][open]');if(menu){menu.open=false;menu.querySelector('summary').focus();e.preventDefault()}}});
  }

  // Android hardware back: close overlays, then walk in-app history, then fall back to Today, and only then send the app to the background.
  function handleNativeBack(){
    if($('#lightbox')?.classList.contains('show')){closeLightbox();if(history.state?.haruOverlay)history.back();return'overlay'}
    const open=$$('.modal-backdrop.show');if(open.length){if(history.state?.haruOverlay)history.back();else open.forEach(m=>hideModal(m.id));return'overlay'}
    const appVisible=!$('#appShell')?.classList.contains('hidden');
    if(appVisible&&history.state&&!history.state.haruRoot&&history.state.haruPage){history.back();return'history'}
    if(appVisible&&state.page&&state.page!=='today'){void route('today',{fromHistory:true});return'today'}
    void window.Capacitor?.Plugins?.App?.minimizeApp?.();return'minimize'
  }
  // Hide the bottom navigation while the on-screen keyboard is open so inputs keep the visible space.
  let viewportBase=0;
  function updateKeyboardState(){const h=window.visualViewport?.height||window.innerHeight;viewportBase=Math.max(viewportBase,window.innerHeight,h);const el=document.activeElement,typing=!!el&&(el.isContentEditable||el.tagName==='TEXTAREA'||(el.tagName==='INPUT'&&!['checkbox','radio','button','submit','range','color','file'].includes(el.type))||el.tagName==='SELECT');document.documentElement.classList.toggle('keyboard-open',typing&&h<viewportBase*0.78)}
  function bindNativeShell(){
    window.addEventListener('orientationchange',()=>{viewportBase=0;setTimeout(updateKeyboardState,300)});
    (window.visualViewport||window).addEventListener('resize',updateKeyboardState);
    document.addEventListener('focusin',()=>setTimeout(updateKeyboardState,250));
    document.addEventListener('focusout',()=>setTimeout(updateKeyboardState,250));
    window.addEventListener('haru:exact-alarm-needed',()=>toast('정한 시각에 정확히 알리려면 알람 권한이 필요해요.',{label:'허용',run:()=>Notify?.requestExact?.()},{key:'exact-alarm',duration:10000}));
    const CapApp=window.Capacitor?.isNativePlatform?.()&&window.Capacitor?.Plugins?.App;
    if(CapApp){CapApp.addListener('backButton',()=>handleNativeBack());CapApp.addListener('appStateChange',({isActive})=>{if(isActive&&DB.user?.())void Notify?.refresh?.()})}
  }
  async function boot(){setupDesignDisclosures();bind();history.replaceState({haruPage:'today',haruRoot:true},'',location.href);bindNativeShell();window.addEventListener('haru:widgets-dirty',()=>WidgetBridge?.schedule());document.addEventListener('click',async event=>{const button=event.target.closest('[data-widget-pin]');if(!button)return;const result=await WidgetBridge?.requestPin(button.dataset.widgetPin);toast(result?.requested?'홈 화면에 추가할 위젯을 확인해 주세요.':'이 런처에서는 위젯 바로 추가를 지원하지 않습니다.')});window.addEventListener('popstate',event=>{$$('.modal-backdrop.show').forEach(m=>hideModal(m.id));closeLightbox();const page=event.state?.haruPage||'today';if(page!==state.page)void route(page,{silent:true,fromHistory:true});else if(page==='settings')settingsHistory(event.state?.haruSettings||'');else if(page==='forge')Forge.showView(event.state?.haruForge||'')});updateNetwork();if(DB.initError){$('#authMessage').textContent=DB.initError;$('#authShell').classList.remove('hidden');return}try{const session=await DB.getSession();if(session){await enterApp();WidgetBridge?.schedule()}else $('#authShell').classList.remove('hidden')}catch(e){console.error(e);$('#authMessage').textContent='초기 연결에 실패했습니다. 네트워크 또는 Supabase 설정을 확인해 주세요.';$('#authShell').classList.remove('hidden')}}
  function showPendingProjectFiles(){const inp=$('#projectProcessFiles'),host=$('#projectPendingFileList');if(!inp||!host)return;const files=[...(inp.files||[])];host.innerHTML=files.length?`<small class="muted">저장할 파일 ${files.length}개</small>${files.map(f=>`<div class="file-row pending"><span>${esc(f.name)}</span><small>저장 대기</small></div>`).join('')}`:''}
  async function uploadPendingProjectFiles(project=state.projectEdit){const p=project,inp=$('#projectProcessFiles');if(!p||!inp?.files?.length)return;await Storage.uploadProjectFiles(p.id,[...inp.files]);inp.value='';showPendingProjectFiles();toast('과정 파일을 저장했습니다.')}
  document.addEventListener('click',e=>{if(e.target.closest('[data-open-project]')&&!$('#projectProcessFiles')){const save=$('#projectDetailSave');if(save){const label=document.createElement('label');label.className='photo-picker';label.innerHTML='과정 파일 추가 · 파일당 최대 20MB<input id="projectProcessFiles" type="file" multiple accept="image/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.hwp,.hwpx">';const pending=document.createElement('div');pending.id='projectPendingFileList';pending.className='file-list pending-file-list';save.parentElement.before(label);label.after(pending);label.querySelector('input').addEventListener('change',showPendingProjectFiles)}} });
  async function showProjectFiles(){const p=state.projectEdit;if(!p)return;const inp=$('#projectProcessFiles');if(!inp)return;let host=$('#projectProcessFileList');if(!host){host=document.createElement('div');host.id='projectProcessFileList';host.className='file-list';inp.closest('label').after(host)}try{const rows=await DB.listProjectFiles(p.id);host.innerHTML=rows.length?rows.map(f=>`<div class="file-row"><span>${esc(f.original_name)}</span><button class="link-btn" data-download-project-file="${esc(f.storage_path)}" data-project-name="${esc(f.original_name)}">열기</button></div>`).join(''):'<small class="muted">저장된 과정 파일이 없습니다.</small>'}catch{host.innerHTML='<small class="muted">과정 파일 목록을 불러오지 못했습니다.</small>'}}
  document.addEventListener('click',e=>{if(e.target.closest('[data-open-project]'))setTimeout(()=>showProjectFiles(),300);const dl=e.target.closest('[data-download-project-file]');if(dl)Storage.downloadPrivate(dl.dataset.downloadProjectFile,dl.dataset.projectName).catch(err=>toast(err.message))});
  boot();
})();
