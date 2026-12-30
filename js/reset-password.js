'use strict';
// Password reset page opened from the email link. Screens and the link request come from js/auth-ui.js.
(function(){
  const Auth=window.HaruAuthUI,root=document.getElementById('resetShell'),view=Auth.views(root);
  const form=document.getElementById('resetPasswordForm');
  const password=document.getElementById('newPassword');
  const confirmation=document.getElementById('newPasswordConfirm');
  const submit=document.getElementById('resetPasswordSubmit');
  // Read before the client starts: it removes the link's values from the address.
  const link=new URLSearchParams(location.hash.slice(1)||location.search);
  const usable=!link.has('error')&&!link.has('error_code')&&(link.has('access_token')||link.has('code'));
  let recoveryReady=false;

  // "비밀번호 찾기" on delete-account.html comes straight to the request form.
  const asked=new URLSearchParams(location.search).has('find');

  view.show(asked?'find':'new');Auth.bindFields(root);
  function enableForm(){
    if(recoveryReady)return;
    recoveryReady=true;password.disabled=false;confirmation.disabled=false;submit.disabled=false;submit.textContent='비밀번호 바꾸기';view.show('new',password);
  }
  function linkFailed(){if(recoveryReady)return;if(navigator.onLine===false)view.notice(Auth.TEXT.offline);else view.show('expired')}

  if(!window.supabase?.createClient||!window.LAB_CONFIG){submit.textContent='비밀번호 바꾸기';view.notice(Auth.TEXT.offline);return}

  const client=window.supabase.createClient(
    window.LAB_CONFIG.SUPABASE_URL,
    window.LAB_CONFIG.SUPABASE_PUBLISHABLE_KEY,
    {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}
  );

  client.auth.onAuthStateChange((event)=>{
    if(event==='PASSWORD_RECOVERY')enableForm();
  });
  if(usable)window.setTimeout(linkFailed,5000);else if(!asked)linkFailed();

  Auth.linkFlow({root,view,request:async email=>{
    const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:new URL('./reset-password.html',window.Capacitor?.isNativePlatform?.()?window.LAB_CONFIG.APP_ORIGIN:location.href).href});
    if(error)throw error;
  }});
  document.getElementById('findOpen').addEventListener('click',()=>view.show('find',document.getElementById('findEmail')));
  root.addEventListener('click',event=>{if(!event.target.closest('[data-auth-back]'))return;if(asked)location.replace('./delete-account.html');else view.show('expired')});

  form.addEventListener('submit',async event=>{
    event.preventDefault();view.notice();
    if(!recoveryReady||!Auth.checkNewPassword(password,confirmation))return;
    const done=Auth.busy(root,submit,'바꾸는 중…');
    try{
      const {error}=await client.auth.updateUser({password:password.value});
      if(error)throw error;
      // The password is already changed here; a failed sign-out must not say otherwise.
      await client.auth.signOut().catch(cause=>console.error('복구 세션 종료',cause));
      form.reset();view.show('done');
    }catch(error){
      console.error('비밀번호 변경',error);const code=Auth.errorCode(error);
      if(code==='same_password')Auth.fieldError(password,'지금 사용하는 비밀번호와 다르게 입력해 주세요.');
      else if(code==='weak_password')Auth.fieldError(password,Auth.TEXT.weak);
      else view.notice(Auth.serviceError(error)||'비밀번호를 변경하지 못했어요. 링크가 만료됐다면 새 링크를 받아 주세요.');
    }finally{done()}
  });
})();
