import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// public.html and delete-account.html: what a visitor sees and what happens to sessions, without a browser.
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const pages={'public.html':read('public.html'),'delete-account.html':read('delete-account.html')},sw=read('sw.js');
for(const [name,html] of Object.entries(pages)){
  assert.doesNotMatch(html,/\sstyle=|\son[a-z]+=/,`${name}: the CSP blocks inline styles and handlers`);
  for(const [,url] of html.matchAll(/(?:href|src)="(\.\/(?:js|assets)\/[^"]*public[^"]*|\.\/js\/delete-account[^"]*)"/g))assert.ok(sw.includes(`'${url}'`),`${url} is in the SW shell`);
}
assert.ok(read('package.json').includes('build:auth-css && pnpm run build:public-css'));
const tick=()=>new Promise(r=>setImmediate(r)),settle=async()=>{for(let i=0;i<20;i++)await tick()};
function element(over={}){
  const on={},set=new Set(over.cls||[]);
  return {innerHTML:'',textContent:'',value:'',disabled:false,attrs:{},on,classList:{add:c=>set.add(c),remove:c=>set.delete(c),contains:c=>set.has(c),toggle:(c,v)=>v?set.add(c):set.delete(c)},
    setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]??null},removeAttribute(k){delete this.attrs[k]},addEventListener(t,f){on[t]=f},querySelectorAll:()=>[],focus(){},checkValidity(){return /^\S+@\S+\.\S+$/.test(this.value)},...over};
}

/* ---------- 공개 프로필 ---------- */
const views={window:{}};vm.runInNewContext(read('js/stitch-views.js'),views);
async function profile({search='?slug=a',rpc,lib=true}){
  const hero=element({innerHTML:'<skeleton>'}),feed=element(),docOn={},asked=[];
  const window={LAB_CONFIG:{PUBLIC_BUCKET:'b'},HaruAvatarFrame:{safeTier:v=>v||'none',safeColor:v=>v||'sage',safeCrownColor:v=>v,art:()=>''},HaruShelterUI:{titleBadge:v=>v?`<i>${v}</i>`:''},addEventListener(){}};
  if(lib)window.supabase={createClient:()=>({rpc:async(n,a)=>{asked.push([n,a]);return rpc(n)},storage:{from:()=>({getPublicUrl:p=>({data:{publicUrl:'https://x/'+p}})})}})};
  const document={title:'',querySelector:s=>s==='#publicHero'?hero:feed,addEventListener:(t,f)=>{docOn[t]=f}};
  vm.runInNewContext(read('js/public.js'),{window,document,location:{search,reload(){asked.push(['reload'])}},URLSearchParams,innerWidth:390,console:{error(){}}});
  await settle();
  const press=async(attr,value)=>{docOn.click({target:{closest:s=>s===`[data-${attr}]`?{dataset:{[attr]:value}}:null}});await settle()};
  return{hero,feed,document,asked,press};
}
const me={id:'u',display_name:'하늘',lab_name:'<b>방</b>',bio:'',follower_count:1204,following_count:3};
const good=(posts,extra={})=>n=>n==='get_public_profile'?{data:[me]}:n==='get_avatar_frames_v2'?extra.frames||{data:[]}:posts;

let page=await profile({search:'',rpc:()=>assert.fail('no address, no request')});assert.match(page.hero.innerHTML,/볼 수 없는 공간이에요/);
page=await profile({rpc:()=>({data:[]})});assert.match(page.hero.innerHTML,/볼 수 없는 공간이에요/);assert.equal(page.feed.innerHTML,'');
let down=true;page=await profile({rpc:n=>{if(down)throw new Error('Failed to fetch');return good({data:[]})(n)}});
assert.match(page.hero.innerHTML,/불러오지 못했어요/);down=false;await page.press('retry','all');
assert.match(page.hero.innerHTML,/팔로워 <strong[^>]*>1,204</);assert.match(page.hero.innerHTML,/&lt;b&gt;방/);assert.match(page.feed.innerHTML,/공유한 글이 없어요/);assert.equal(page.hero.attrs['aria-busy'],undefined);
page=await profile({lib:false});assert.match(page.hero.innerHTML,/불러오지 못했어요/);await page.press('retry','all');assert.equal(page.asked[0][0],'reload');
let posts={error:{message:'x'}};page=await profile({rpc:n=>good(posts,{frames:{error:{message:'x'}}})(n)});
assert.match(page.hero.innerHTML,/하늘/,'a failed frame request must not hide the profile');assert.match(page.feed.innerHTML,/글을 불러오지 못했어요/);
const now=new Date(),year=now.getFullYear(),at=(y,m,d)=>new Date(y,m-1,d,12).toISOString();
const post=(source_type,o={})=>({source_type,title:'제목'+source_type,body:'본문',meta:{},published_at:at(year,1,2),...o});
posts={data:[post('diary',{meta:{public_media:['a','b','c','d',{path:'e'}]},cover_path:'a'}),post('book',{meta:{tags:['저자:김하나']},published_at:at(year-1,3,4)}),post('book',{meta:{author:'미입력'}}),post('community'),post('record',{cover_path:'z',title:'<img onerror=1>'})]};
await page.press('retry','posts');const cards=page.feed.innerHTML.split('<article').slice(1);assert.equal(cards.length,5);
assert.equal(page.asked.filter(a=>a[0]==='get_public_profile').length,1,'retrying the posts keeps the profile');
assert.equal((cards[0].match(/<img/g)||[]).length,5,'the cover is not repeated');assert.match(cards[0],/>\+2</);assert.match(cards[0],/>1월 2일</);
assert.match(cards[1],/김하나 지음/);assert.ok(cards[1].includes(`${year-1}년 3월 4일`));assert.doesNotMatch(cards[2],/지음/);
assert.doesNotMatch(cards[3],/제목community/);assert.match(cards[4],/aspect-\[4\/3\]/);assert.ok(cards[4].includes('&lt;img onerror=1&gt;'));
const KIND=views.window.HaruStitchViews.KIND;[['diary',0],['book',1],['community',3],['record',4]].forEach(([k,i])=>assert.ok(cards[i].includes(KIND[k][1])&&cards[i].includes(`>${KIND[k][0]}<`),`${k} badge matches the plaza`));

/* ---------- 계정 삭제 ---------- */
function removal({search='',sign=null,fn=null,session='u',lib=true}={}){
  const els={'#deleteShell':element(),'#deleteForm':element(),'#deleteFields':element(),'#deleteEmail':element(),'#deletePassword':element(),'#deletePhrase':element(),'#externalDeleteBtn':element({textContent:'계정 영구 삭제'}),'#deleteMessage':element({cls:['hidden']}),'#deleteDone':element({cls:['hidden']}),'#deleteFormWrap':element(),'#deleteDone h1':element()},log=[],errors=[];
  const window={LAB_CONFIG:{},HaruAuthUI:{TEXT:{email:'E',offline:'OFF'},bindFields(){},fieldError:(el,t='')=>{if(t)errors.push([el===els['#deletePassword']?'password':'email',t]);return!t},errorCode:e=>e.code||'',serviceError:e=>e.status===429?'LIMIT':''}};
  if(lib)window.supabase={createClient:(u,k,o)=>{const who=o.auth.persistSession===false?'once':'app';return{auth:{signInWithPassword:async c=>{log.push(['signIn',who,c.email]);assert.equal(els['#deleteFields'].disabled,true);return sign?{data:{},error:sign}:{data:{user:{id:'u'}}}},getSession:async()=>({data:{session:session?{user:{id:session}}:null}}),signOut:async a=>{log.push(['signOut',who,a.scope])}},functions:{invoke:async(n,a)=>{log.push([n,who,a.body.confirm]);return{error:fn}}}}}};
  vm.runInNewContext(read('js/delete-account.js'),{window,document:{querySelector:s=>els[s]},location:{search,replace:u=>log.push(['go',u])},URLSearchParams,console:{error(){}}});
  const fill=(email,password,phrase)=>{els['#deleteEmail'].value=email;els['#deletePassword'].value=password;els['#deletePhrase'].value=phrase;els['#deleteForm'].on.input()};
  return{els,log,errors,fill,button:els['#externalDeleteBtn'],submit:async()=>{els['#deleteForm'].on.submit({preventDefault(){}});await settle()}};
}
const plain=v=>JSON.parse(JSON.stringify(v));
let del=removal({search:'?deleted=1'});assert.ok(!del.els['#deleteDone'].classList.contains('hidden')&&del.els['#deleteFormWrap'].classList.contains('hidden'));
del=removal();assert.equal(del.button.disabled,true);
for(const v of [['a@b.c','p','삭제'],['','p','삭제합니다'],['a@b.c','','삭제합니다']]){del.fill(...v);assert.equal(del.button.disabled,true);await del.submit();assert.equal(del.log.length,0)}
del.fill(' a@b.c ','p',' 삭제합니다 ');assert.equal(del.button.disabled,false);await del.submit();
assert.deepEqual(plain(del.log),[['signIn','once','a@b.c'],['delete-account','once',true],['signOut','app','local'],['go','./delete-account.html?deleted=1']]);
del=removal({session:'someone-else'});del.fill('a@b.c','p','삭제합니다');await del.submit();assert.ok(!del.log.some(l=>l[0]==='signOut'),'another account open in the app stays signed in');
del=removal({sign:{code:'invalid_credentials'}});del.fill('a@b.c','p','삭제합니다');await del.submit();
assert.deepEqual(plain(del.errors),[['password','이메일 또는 비밀번호를 확인해 주세요.']]);assert.equal(del.log.length,1);assert.equal(del.button.disabled,false);assert.equal(del.button.textContent,'계정 영구 삭제');
del=removal({sign:{status:429}});del.fill('a@b.c','p','삭제합니다');await del.submit();assert.equal(del.els['#deleteMessage'].textContent,'LIMIT');
del=removal({fn:{message:'x'}});del.fill('a@b.c','p','삭제합니다');await del.submit();
assert.deepEqual(plain(del.log).slice(-1),[['signOut','once','local']],'a failed deletion leaves nobody signed in');assert.match(del.els['#deleteMessage'].textContent,/삭제하지 못했어요/);assert.equal(del.els['#deleteFields'].disabled,false);
del=removal({lib:false});del.fill('a@b.c','p','삭제합니다');await del.submit();assert.equal(del.els['#deleteMessage'].textContent,'OFF');

const reset=read('js/reset-password.js');assert.match(pages['delete-account.html'],/href="\.\/reset-password\.html\?find"/);assert.match(reset,/view\.show\(asked\?'find':'new'\)/);assert.match(reset,/isNativePlatform\?\.\(\)\?window\.LAB_CONFIG\.APP_ORIGIN/);
console.log('public pages behavior: PASS');

// What stays after deletion is said before (page and app dialog) and after; nothing claims that everything is gone.
{const {readFileSync}=await import('node:fs'),html=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),page=html('delete-account.html'),done=page.slice(page.indexOf('id="deleteDone"'),page.indexOf('id="deleteFormWrap"')),form=page.slice(page.indexOf('id="deleteFormWrap"')),index=html('index.html'),dialog=index.slice(index.indexOf('id="deleteModal"')).split('id="deleteConfirmText"')[0];
for(const part of [done,form,dialog])assert.match(part,/신고 기록[^<]*처리가 끝난 뒤 최대 1년간 보관하고 삭제해요/);
assert.doesNotMatch(done,/모두 지웠/);
assert.ok(form.indexOf('id="deleteKept"')<form.indexOf('id="deleteForm"'));}
