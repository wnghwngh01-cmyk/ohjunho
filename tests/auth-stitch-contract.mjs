import assert from 'node:assert/strict';
import fs from 'node:fs';

const read=path=>fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const [index,reset,ui,app,shell,css,sw]=['index.html','reset-password.html','js/auth-ui.js','js/app.js','assets/auth-stitch.css','assets/auth-stitch.generated.css','sw.js'].map(read);
const part=(html,id)=>{const start=html.indexOf(`<main id="${id}"`);assert.ok(start>=0,`${id} 화면이 있어야 합니다.`);return html.slice(start,html.indexOf('</main>',start))};
const signIn=part(index,'authShell'),setup=part(index,'onboardingShell'),recovery=part(reset,'resetShell');

const names=html=>[...html.matchAll(/data-auth-view="(\w+)"/g)].map(m=>m[1]);
assert.deepEqual(names(signIn),['login','signup','code','password','find','sent','account']);
assert.deepEqual(names(recovery),['new','expired','find','sent','done']);

for(const [name,html] of Object.entries({signIn,setup,recovery})){
  const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length,`${name}: id가 겹치면 안 됩니다.`);
  for(const [,target] of html.matchAll(/aria-describedby="([^"]+)"/g))assert.ok(ids.includes(target),`${name}: 오류 문구 칸 ${target}이 있어야 합니다.`);
  for(const [,target] of html.matchAll(/data-reveal="([^"]+)"/g))assert.ok(ids.includes(target),`${name}: 보기 버튼의 비밀번호 칸 ${target}이 있어야 합니다.`);
  assert.doesNotMatch(html,/ style="| on\w+="/,`${name}: CSP가 막는 인라인 코드를 쓰면 안 됩니다.`);
  // iOS zooms the page when a focused field is smaller than 16px.
  for(const [field] of html.matchAll(/<input id="[^"]+" class="w-full[^>]+>/g))assert.match(field,/ text-base /,`${name}: 입력 글자는 16px 이상이어야 합니다.`);
}
for(const id of ['authPassword','signupPassword','signupPasswordConfirm'])assert.match(signIn,new RegExp(`data-reveal="${id}"`));
assert.doesNotMatch(index,/findAccountModal|id="authMessage"|id="signupVerification"/);
assert.doesNotMatch(app,/authMode|signupVerification|authErrorMessage/,'로그인 동작은 auth-ui.js 한 곳에만 있어야 합니다.');
assert.match(app,/popstate',event=>\{if\(Confirm\.pop\(\)\|\|Auth\.pop\(\)\)return;/,'뒤로 가기는 로그인 단계부터 처리해야 합니다.');
assert.match(app,/if\(Auth\.inner\(\)\)\{Auth\.back\(\);return'auth'\}/,'안드로이드 뒤로 가기도 로그인 단계를 따라야 합니다.');
assert.match(ui,/const NO_NAME='사용자'[\s\S]*text===NO_NAME\?'':text/,'임시 이름을 사용자가 정한 이름처럼 채우면 안 됩니다.');
assert.match(shell,/max-width:480px/);
assert.match(css,/:is\(#authShell,#onboardingShell,#resetShell\) \.h-14/);
for(const file of ['assets/auth-stitch.css','assets/auth-stitch.generated.css','js/auth-ui.js']){
  const versioned=index.match(new RegExp(`\\./${file.replaceAll('.','\\.')}\\?v=[^"]+`))?.[0];
  assert.ok(versioned&&reset.includes(versioned)&&sw.includes(`'${versioned}'`),`${file}의 버전이 두 화면과 오프라인 목록에서 같아야 합니다.`);
}
assert.ok(index.indexOf('js/auth-ui.js')<index.indexOf('js/app.js'));
console.log('auth stitch contract: ok');
