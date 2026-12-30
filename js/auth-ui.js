'use strict';
// Sign-in, sign-up, password help and first-run screens (Stitch "로그인", "회원가입", "공간 만들기", "로그인 (상태 모음)", confirmed 2026-12-29).
// js/app.js decides when to enter the app; reset-password.html reuses the shared helpers and the link request flow.
(function(global){
  const TERMS_VERSION='2026-09-09',RESEND_SECONDS=60;
  const byId=id=>document.getElementById(id);
  const TEXT={
    offline:'인터넷 연결을 확인해 주세요.',
    limit:'요청이 너무 많아요. 잠시 후 다시 시도해 주세요.',
    server:'일시적인 오류가 발생했어요. 잠시 후 다시 시도해 주세요.',
    email:'이메일 주소를 다시 확인해 주세요.',
    short:'비밀번호는 8자 이상이어야 해요.',
    weak:'안전하지 않은 비밀번호예요. 다른 비밀번호를 입력해 주세요.',
    differ:'비밀번호가 일치하지 않아요.',
    blocked:'이용이 제한된 계정이에요. 이의가 있으면 이용약관에 있는 이메일로 문의해 주세요.'
  };

  // Problems that have nothing to do with what was typed. They go above the card, never as the server's own wording.
  function serviceError(error){
    const raw=String(error?.message||'').toLowerCase(),status=Number(error?.status||error?.cause?.status||0);
    if(errorCode(error)==='user_banned'||error?.cause?.hint==='account_blocked')return TEXT.blocked;
    if(status===429||/rate limit|too many requests|security purposes/.test(raw))return TEXT.limit;
    if(navigator.onLine===false||/network|fetch|offline/.test(raw))return TEXT.offline;
    if(status>=500||/smtp/.test(raw))return TEXT.server;
    return '';
  }
  const errorCode=error=>String(error?.code||error?.cause?.code||'');
  function fieldError(input,text=''){
    const note=byId(input.getAttribute('aria-describedby'));
    input.setAttribute('aria-invalid',String(!!text));
    if(note){note.textContent=text;note.classList.toggle('hidden',!text)}
    if(text)input.focus();
    return !text;
  }
  function checkEmail(input){
    input.value=input.value.trim();
    return fieldError(input,!input.value?'이메일을 입력해 주세요.':input.checkValidity()?'':TEXT.email);
  }
  function checkNewPassword(password,confirmation){
    fieldError(password);fieldError(confirmation);
    if(password.value.length<8)return fieldError(password,TEXT.short);
    if(password.value!==confirmation.value)return fieldError(confirmation,TEXT.differ);
    return true;
  }
  // One request at a time per screen: the pressed button shows what is happening, everything else waits.
  function busy(root,button,label){
    const others=[...root.querySelectorAll('button')].filter(b=>!b.disabled),text=button.textContent;
    others.forEach(b=>{b.disabled=true});button.textContent=label;root.setAttribute('aria-busy','true');
    return ()=>{others.forEach(b=>{b.disabled=false});button.textContent=text;root.removeAttribute('aria-busy')};
  }
  function views(root){
    const all=[...root.querySelectorAll('[data-auth-view]')];let current='';
    const notice=(text='')=>{const el=root.querySelector(`[data-auth-view="${current}"] [data-auth-notice]`);if(el){el.textContent=text;el.classList.toggle('hidden',!text)}};
    function show(name,focus){
      current=name;all.forEach(v=>v.classList.toggle('hidden',v.dataset.authView!==name));
      hidePasswords(root);root.querySelectorAll('[aria-invalid="true"]').forEach(i=>fieldError(i));notice();
      window.scrollTo(0,0);(focus||root.querySelector(`[data-auth-view="${name}"] h1`))?.focus({preventScroll:!focus});
    }
    return{show,notice,current:()=>current};
  }
  function setPasswordShown(button,shown){byId(button.dataset.reveal).type=shown?'text':'password';button.setAttribute('aria-pressed',String(shown))}
  function hidePasswords(root){root.querySelectorAll('[data-reveal]').forEach(b=>setPasswordShown(b,false))}
  function bindFields(root){
    root.addEventListener('click',e=>{const b=e.target.closest('[data-reveal]');if(b)setPasswordShown(b,b.getAttribute('aria-pressed')!=='true')});
    root.addEventListener('input',e=>{if(e.target.getAttribute('aria-invalid')==='true')fieldError(e.target)});
  }
  // "다시 보내기 52초": counts by the clock so it stays right after the phone was locked.
  function cooldown(button){
    let until=0,timer=0;
    const left=()=>Math.max(0,Math.ceil((until-Date.now())/1000));
    function draw(){const n=left();button.disabled=n>0;button.textContent=n?`다시 보내기 ${n}초`:'다시 보내기';if(!n){clearInterval(timer);timer=0}}
    return{left,start(){until=Date.now()+RESEND_SECONDS*1000;clearInterval(timer);timer=setInterval(draw,500);draw()},draw};
  }
  // Password reset link: ask for the email, then say it is on its way without revealing whether the account exists.
  function linkFlow({root,view,request}){
    const form=byId('findForm'),email=byId('findEmail'),submit=byId('findSubmit'),resend=byId('findResend'),wait=cooldown(resend);let sentTo='';
    async function send(button,address){
      const done=busy(root,button,'보내는 중…');
      try{await request(address);sentTo=address;done();if(view.current()==='find')view.show('sent');else view.notice();wait.start();return true}
      catch(error){console.error('비밀번호 재설정 메일 요청',error);done();wait.draw();view.notice(serviceError(error)||TEXT.server);return false}
    }
    form.addEventListener('submit',e=>{e.preventDefault();view.notice();if(!checkEmail(email))return;if(email.value===sentTo&&wait.left())return view.show('sent');void send(submit,email.value)});
    resend.addEventListener('click',()=>void send(resend,sentTo));
  }

  // The particle after an address: name@example.com으로, name@example.co.kr로.
  const toward=email=>/(com|net|[mn])$/i.test(email)?'으로':'로';
  const PARENT={signup:'login',code:'signup',password:'login',find:'login',sent:'login',account:'login'};
  // Until someone picks a name, the profile holds this stand-in. It is never offered back as their own choice.
  const NO_NAME='사용자';

  function create({DB,enterApp,startGuest,finishOnboarding,toast}){
    const root=byId('authShell'),view=views(root),signup={email:'',verified:false,wait:cooldown(byId('signupOtpResend'))};
    const email=byId('authEmail'),password=byId('authPassword'),signupEmail=byId('signupEmail'),code=byId('signupOtpCode'),newPassword=byId('signupPassword'),confirmation=byId('signupPasswordConfirm'),terms=byId('authTerms');
    const isBusy=()=>root.hasAttribute('aria-busy'),visible=()=>!root.classList.contains('hidden');let leaving=false;

    // The login screen is the base; every other screen adds one history entry, so the back key returns to it.
    function go(name,focus){view.show(name,focus);if(name!=='login'&&!history.state?.haruAuth)history.pushState({haruPage:'today',haruAuth:true},'',location.href)}
    function back(){if(isBusy())return;if(history.state?.haruAuth)history.back();else step()}
    function step(){const parent=PARENT[view.current()];if(parent)go(parent)}
    // Called for every popstate; true when a sign-in screen handled it.
    function pop(){
      if(leaving)return true;
      if(!visible())return false;
      if(isBusy())history.pushState({haruPage:'today',haruAuth:true},'',location.href);else step();
      return true;
    }
    async function enter(){
      await enterApp();if(visible()||!history.state?.haruAuth)return;
      leaving=true;await new Promise(done=>{window.addEventListener('popstate',done,{once:true});setTimeout(done,400);history.back()});leaving=false;
    }
    function open(name='login'){root.classList.remove('hidden');byId('appShell').classList.add('hidden');byId('onboardingShell').classList.add('hidden');go(name)}

    async function signIn(event){
      event.preventDefault();view.notice();fieldError(password);if(DB.initError)return view.notice(TEXT.offline);
      if(!checkEmail(email))return;if(!password.value)return fieldError(password,'비밀번호를 입력해 주세요.');
      const done=busy(root,byId('authSubmit'),'로그인 중…');let signedIn=false;
      try{await DB.signIn(email.value,password.value);signedIn=true;await enter();password.value=''}
      catch(error){console.error('로그인',error);const problem=serviceError(error)||(signedIn?TEXT.server:'');if(problem)view.notice(problem);else fieldError(password,'이메일 또는 비밀번호를 확인해 주세요.')}
      finally{done()}
    }
    async function guest(){
      view.notice();if(DB.initError)return view.notice(TEXT.offline);
      const done=busy(root,byId('guestLoginOpen'),'준비하는 중…');
      try{await startGuest(enter)}
      catch(error){console.error('게스트 로그인',error);view.notice(serviceError(error)||'게스트 체험을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.')}
      finally{done()}
    }

    function openSignup(){if(signup.verified)return go('password');if(!signupEmail.value)signupEmail.value=email.value.trim();byId('signupToLogin').classList.add('hidden');go('signup')}
    function askCode(){byId('signupSentTo').textContent=signup.email;byId('signupSentToParticle').textContent=toward(signup.email);code.value='';go('code',code)}
    function askPassword(){signup.verified=true;byId('signupAccount').value=signup.email;go('password',newPassword)}
    async function sendCode(event){
      event.preventDefault();view.notice();byId('signupToLogin').classList.add('hidden');if(DB.initError)return view.notice(TEXT.offline);if(!checkEmail(signupEmail))return;
      const address=signupEmail.value;if(address===signup.email&&signup.wait.left())return askCode();
      const done=busy(root,byId('signupEmailAction'),'보내는 중…');
      try{const data=await DB.beginSignup(address,NO_NAME);signup.email=address;done();if(data.session)return askPassword();askCode();signup.wait.start()}
      catch(error){
        console.error('회원가입 인증 이메일 전송',error);done();
        if(errorCode(error)==='signup_email_unavailable'){fieldError(signupEmail,'이 이메일로는 새로 가입할 수 없어요. 이미 가입했다면 로그인해 주세요.');byId('signupToLogin').classList.remove('hidden')}
        else if(/email_address_invalid|validation_failed/.test(errorCode(error)))fieldError(signupEmail,TEXT.email);
        else view.notice(serviceError(error)||TEXT.server);
      }
    }
    async function verifyCode(event){
      event.preventDefault();view.notice();fieldError(code);
      if(code.value.length!==6)return fieldError(code,'인증번호 6자리를 입력해 주세요.');
      const done=busy(root,byId('signupCodeSubmit'),'확인하는 중…');let failed=null;
      try{const data=await DB.verifySignupOtp(signup.email,code.value);if(!data.session)throw new Error('인증 세션을 만들지 못했어요.')}catch(error){failed=error}
      done();signup.wait.draw();if(!failed)return askPassword();
      console.error('가입 이메일 인증',failed);const problem=serviceError(failed);
      if(problem)view.notice(problem);else fieldError(code,'인증번호가 올바르지 않거나 만료됐어요.');
    }
    async function resendCode(){
      view.notice();fieldError(code);const done=busy(root,byId('signupOtpResend'),'보내는 중…');
      try{await DB.resendSignupOtp(signup.email);done();code.value='';signup.wait.start();toast('인증번호를 다시 보냈어요.')}
      catch(error){console.error('가입 인증번호 재전송',error);done();view.notice(serviceError(error)||TEXT.server)}
    }
    async function finishSignup(event){
      event.preventDefault();view.notice();fieldError(terms);
      if(!checkNewPassword(newPassword,confirmation))return;
      if(!terms.checked)return fieldError(terms,'이용약관에 동의해 주세요.');
      const done=busy(root,byId('signupSubmit'),'가입하는 중…');
      try{
        await DB.completeSignup(newPassword.value,DB.user()?.user_metadata?.display_name||NO_NAME);await DB.ensureProfile();await DB.acceptTerms(TERMS_VERSION);
        await enter();newPassword.value=confirmation.value='';signup.verified=false;
      }catch(error){
        console.error('회원가입 완료',error);const c=errorCode(error);
        if(c==='weak_password')fieldError(newPassword,TEXT.weak);else view.notice(serviceError(error)||'가입하지 못했어요. 잠시 후 다시 시도해 주세요.');
      }finally{done()}
    }
    // The email was confirmed earlier but the app was closed before a password was chosen.
    function resume(user){signup.email=String(user?.email||'');signup.verified=true;byId('signupAccount').value=signup.email;open('password')}

    const shell=byId('onboardingShell'),name=byId('onboardingName'),lab=byId('onboardingLabName'),setup=byId('onboardingNotice');let labTouched=false;
    const count=v=>[...v].length;
    function drawCounts(){byId('onboardingNameCount').textContent=`${count(name.value)}/8`;byId('onboardingLabCount').textContent=`${count(lab.value)}/12`}
    function setupNotice(text=''){setup.textContent=text;setup.classList.toggle('hidden',!text)}
    function showOnboarding(profile,user){
      const known=v=>{const text=String(v||'').trim();return text===NO_NAME?'':text};
      name.value=known(profile?.display_name)||known(user?.user_metadata?.display_name);
      const saved=known(profile?.lab_name);labTouched=!!saved&&saved!=='나의 하루'&&saved!==name.value;lab.value=labTouched?saved:name.value;
      root.classList.add('hidden');byId('appShell').classList.add('hidden');shell.classList.remove('hidden');setupNotice();drawCounts();window.scrollTo(0,0);setTimeout(()=>name.focus(),0);
    }
    async function submitOnboarding(event){
      event.preventDefault();setupNotice();
      const displayName=name.value.trim(),labName=lab.value.trim();
      if(!fieldError(name,displayName?'':'이름을 입력해 주세요.')||!fieldError(lab,labName?'':'공간 이름을 입력해 주세요.'))return;
      const done=busy(shell,byId('onboardingSubmit'),'준비하는 중…');
      try{await finishOnboarding(displayName,labName)}
      catch(error){console.error('하루 공간 만들기',error);void global.LabTelemetry?.report?.('하루 공간 만들기',error);setupNotice(serviceError(error)||'공간을 만들지 못했어요. 잠시 후 다시 시도해 주세요.')}
      finally{done()}
    }

    bindFields(root);bindFields(shell);linkFlow({root,view,request:address=>DB.requestPasswordReset(address)});
    byId('authForm').addEventListener('submit',signIn);byId('guestLoginOpen').addEventListener('click',guest);
    byId('signupOpen').addEventListener('click',openSignup);byId('signupForm').addEventListener('submit',sendCode);byId('signupCodeForm').addEventListener('submit',verifyCode);byId('signupPasswordForm').addEventListener('submit',finishSignup);
    byId('signupOtpResend').addEventListener('click',resendCode);code.addEventListener('input',()=>{code.value=code.value.replace(/\D/g,'').slice(0,6)});
    byId('signupToLogin').addEventListener('click',()=>{email.value=signupEmail.value;back()});
    byId('forgotPassword').addEventListener('click',()=>{byId('findEmail').value=email.value.trim();go('find')});byId('findAccount').addEventListener('click',()=>go('account'));
    root.addEventListener('click',e=>{if(e.target.closest('[data-auth-back]'))back()});
    byId('onboardingForm').addEventListener('submit',submitOnboarding);
    name.addEventListener('input',()=>{if(!labTouched){lab.value=name.value.trim();if(lab.value)fieldError(lab)}drawCounts()});lab.addEventListener('input',()=>{labTouched=!!lab.value;drawCounts()});
    return{open,resume,pop,back,showOnboarding,notice:view.notice,inner:()=>visible()&&view.current()!=='login',TERMS_VERSION};
  }

  global.HaruAuthUI={create,views,busy,bindFields,fieldError,checkNewPassword,linkFlow,serviceError,errorCode,TEXT};
})(window);
