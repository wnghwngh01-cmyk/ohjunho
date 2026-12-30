import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';

const index=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const app=fs.readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
const ui=fs.readFileSync(new URL('../js/auth-ui.js',import.meta.url),'utf8');
const db=fs.readFileSync(new URL('../js/db.js',import.meta.url),'utf8');
const template=fs.readFileSync(new URL('../supabase/email-template-confirm-signup-otp.html',import.meta.url),'utf8');

assert.match(index,/id="signupOtpCode"[^>]+inputmode="numeric"[^>]+maxlength="6"/,'모바일용 6자리 인증번호 입력이 필요합니다.');
assert.match(index,/data-auth-view="signup"[\s\S]*id="signupEmail"[\s\S]*data-auth-view="code"[\s\S]*id="signupOtpCode"[\s\S]*data-auth-view="password"[\s\S]*id="signupPassword"/,'가입은 이메일, 인증번호, 비밀번호 순서여야 합니다.');
assert.match(index,/id="signupEmailAction"[^>]*>인증번호 받기</,'가입 화면에 인증 이메일 전송 버튼이 필요합니다.');
assert.match(index,/id="signupOtpResend"[^>]*>다시 보내기</,'인증번호 재전송 버튼이 필요합니다.');
assert.doesNotMatch(index,/id="signupVerifyOpen"/,'로그인 화면에 가입 인증번호 진입 버튼이 남으면 안 됩니다.');
assert.doesNotMatch(index,/id="signupOtpModal"/,'가입 인증번호를 작은 별도 팝업으로 받으면 안 됩니다.');
assert.match(index,/id="findAccount"/,'가입 이메일 찾기 안내가 필요합니다.');
assert.match(index,/이메일을 아이디로 사용해요/,'이메일 아이디 구조를 설명해야 합니다.');
assert.match(db,/verifyOtp\(\{email,token,type:'email'\}\)/,'가입 OTP를 Supabase에서 검증해야 합니다.');
assert.match(db,/auth\.resend\(\{type:'signup',email\}\)/,'가입 OTP 재전송을 지원해야 합니다.');
assert.match(db,/beginSignup\(email,displayName\).*crypto\.getRandomValues/s,'비밀번호 입력 전 안전한 임시 비밀번호로 인증 메일을 시작해야 합니다.');
assert.match(db,/completeSignup\(password,displayName\).*auth\.updateUser/s,'이메일 인증 뒤 사용자가 정한 비밀번호로 가입을 완료해야 합니다.');
assert.match(ui,/code\.value\.length!==6/,'잘못된 길이의 인증번호를 거부해야 합니다.');
assert.match(ui,/address===signup\.email&&signup\.wait\.left\(\)/,'60초 안에 같은 이메일로 돌아오면 다시 보내지 않아야 합니다.');
assert.match(ui,/verifySignupOtp[\s\S]*return askPassword\(\)/,'이메일 인증 뒤 비밀번호 설정 단계로 이동해야 합니다.');
assert.match(index,/id="signupSubmit"[^>]*>가입하기</,'인증 뒤 별도 회원가입 완료 버튼이 필요합니다.');
assert.match(app,/signup_complete===false.*Auth\.resume/,'인증 뒤 앱을 닫아도 가입 완료 단계로 돌아와야 합니다.');
assert.match(index,/data-auth-view="login"[\s\S]*id="forgotPassword"[\s\S]*id="findAccount"[\s\S]*data-auth-view="signup"/,'이메일·비밀번호 찾기는 로그인 화면에만 보여야 합니다.');
assert.match(ui,/인증번호가 올바르지 않거나 만료됐어요/,'실패한 인증번호에 계정 정보를 노출하지 않는 오류를 보여야 합니다.');
assert.match(template,/\{\{ \.Token \}\}/,'확인 메일에 OTP 토큰을 포함해야 합니다.');

function dbWithSignupResult(result){
  const client={auth:{signUp:async()=>result}};
  const window={LAB_CONFIG:{SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'test'},supabase:{createClient:()=>client}};
  vm.runInNewContext(db,{window,crypto:webcrypto,URL,location:{href:'https://example.test/'},console});
  return window.LabDB;
}

await assert.rejects(
  ()=>dbWithSignupResult({data:{user:{id:'masked',identities:[]},session:null},error:null}).beginSignup('existing@example.com','기존 사용자'),
  error=>error?.code==='signup_email_unavailable',
  '기존 가입 이메일의 가림 응답을 인증 메일 전송 성공으로 처리하면 안 됩니다.'
);
const newSignup=await dbWithSignupResult({data:{user:{id:'new-user',identities:[{id:'email'}]},session:null},error:null}).beginSignup('new@example.com','새 사용자');
assert.equal(newSignup.user.id,'new-user','새 이메일의 가입 인증 요청은 계속 진행되어야 합니다.');
assert.match(ui,/signup_email_unavailable[\s\S]*이미 가입했다면 로그인해 주세요/,'기존 가입 이메일에는 안전한 다음 행동을 안내해야 합니다.');
assert.match(ui,/beginSignup\(address,NO_NAME\)/,'이름은 공간 만들기에서 한 번만 물어야 합니다.');
assert.doesNotMatch(index,/id="authTerms"[^>]* checked/,'약관 동의는 미리 체크해 두면 안 됩니다.');
assert.match(index,/id="authTerms"[\s\S]{0,900}이용약관<\/a>에 동의해요\. \(필수\)<\/span><\/label>/,'체크 하나로 이용약관만 동의받아야 합니다.');
assert.doesNotMatch(index+ui,/개인정보처리방침(<\/a>)?에 동의/,'처리방침은 동의가 아니라 안내 대상입니다.');
console.log('signup otp contract: PASS');
