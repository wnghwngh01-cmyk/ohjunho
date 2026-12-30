'use strict';
// Account deletion opened by link (Stitch "계정 삭제", "계정 삭제 (상태 모음)", confirmed 2026-12-30).
// The app's own deletion (js/app.js) also ends here with ?deleted=1.
(function(){
  const $=s=>document.querySelector(s),cfg=window.LAB_CONFIG,Auth=window.HaruAuthUI,root=$('#deleteShell');
  const FAILED='계정을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.';
  if(new URLSearchParams(location.search).get('deleted')==='1'){$('#deleteDone').classList.remove('hidden');$('#deleteFormWrap').classList.add('hidden');$('#deleteDone h1').focus({preventScroll:true});return}
  const form=$('#deleteForm'),fields=$('#deleteFields'),email=$('#deleteEmail'),password=$('#deletePassword'),phrase=$('#deletePhrase'),button=$('#externalDeleteBtn'),label=button.textContent;
  let busy=false;
  const notice=(text='')=>{const el=$('#deleteMessage');el.textContent=text;el.classList.toggle('hidden',!text);button.classList.toggle('mt-6',!text);button.classList.toggle('mt-3',!!text)};
  const ready=()=>{button.disabled=busy||!email.value.trim()||!password.value||phrase.value.trim()!=='삭제합니다'};
  function setBusy(on){busy=on;fields.disabled=on;button.textContent=on?'삭제하는 중…':label;root.setAttribute('aria-busy',String(on));ready()}

  // A separate sign-in kept only in memory: it neither replaces the account open in the app on this device
  // nor leaves anyone signed in when the deletion fails.
  const connect=options=>window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY,options);
  async function forgetSession(userId){
    const app=connect({auth:{detectSessionInUrl:false}}),{data}=await app.auth.getSession();
    if(data.session?.user?.id===userId)await app.auth.signOut({scope:'local'});
  }
  async function remove(){
    const once=connect({auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'haru-delete-account'}});
    const {data,error}=await once.auth.signInWithPassword({email:email.value,password:password.value});
    if(error)throw Object.assign(error,{stage:'signIn'});
    const {error:failure}=await once.functions.invoke('delete-account',{body:{confirm:true}});
    if(failure){await once.auth.signOut({scope:'local'}).catch(()=>{});throw failure}
    // The account is already gone here; a leftover session must not turn this into a failure.
    await forgetSession(data.user.id).catch(cause=>console.error('저장된 로그인 정리',cause));
  }

  Auth.bindFields(root);ready();
  for(const type of ['input','change'])form.addEventListener(type,ready);
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(busy||button.disabled)return;
    notice();Auth.fieldError(email);Auth.fieldError(password);email.value=email.value.trim();
    if(!email.checkValidity())return void Auth.fieldError(email,Auth.TEXT.email);
    if(!window.supabase)return notice(Auth.TEXT.offline);
    setBusy(true);
    try{await remove();location.replace('./delete-account.html?deleted=1')}
    catch(error){
      console.error('계정 삭제',error);setBusy(false);
      if(error.stage==='signIn'&&Auth.errorCode(error)==='invalid_credentials')Auth.fieldError(password,'이메일 또는 비밀번호를 확인해 주세요.');
      else notice(error.stage==='signIn'?Auth.serviceError(error)||FAILED:FAILED);
    }
  });
})();
