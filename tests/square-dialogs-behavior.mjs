import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// 광장 창 (공유, 이용 전 확인, 신고), confirmed 2026-12-30. Runs the real js/square-dialogs-ui.js on a tiny fake page.
const read=path=>fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const html=read('index.html'),app=read('js/app.js'),sw=read('sw.js'),forge=read('js/forge-ui.js'),views=read('js/stitch-views.js'),ui=read('js/square-dialogs-ui.js');
const line=id=>html.match(new RegExp(`^  <div id="${id}" class="modal-backdrop".*$`,'m'))?.[0]||'';

// ---- Markup
for(const id of ['publishModal','communityTermsModal','reportModal']){
  assert.match(line(id),/data-square-sheet/,id);assert.match(line(id),new RegExp(`data-close-modal="${id}" aria-label="닫기"`));
  assert.doesNotMatch(line(id),/\sstyle="|\son\w+="|SHARE TO|COMMUNITY TERMS|REPORT</);
}
assert.equal((line('reportModal').match(/name="reportReason" value="/g)||[]).length,9);
assert.doesNotMatch(line('reportModal'),/type="radio"[^>]*checked/,'no reason is chosen in advance');
for(const text of ['기분, 태그, 날짜는 올라가지 않아요.','공유하면 공개 프로필도 함께 켜져요.'])assert.ok(line('publishModal').includes(text),text);
assert.match(line('communityTermsModal'),/href="\.\/terms\.html#community"/);assert.match(read('terms.html'),/<h2 id="community">/);
const url=html.match(/src="(\.\/js\/square-dialogs-ui\.js\?v=[^"]+)"/)?.[1];
assert.ok(url&&sw.includes(`'${url}'`),'cached by the service worker');assert.ok(html.indexOf('js/square-dialogs-ui.js')<html.indexOf('js/app.js'),'load order');

// ---- App wiring: agreeing resumes the action, and a copied link never points at the app's own localhost.
for(const call of ['toggleFollow(userId,on)','toggleLike(pubId,on)','submitComment(pubId)','addCommunityPost()','addFeature()','toggleFeatureVote(id,on)'])assert.ok(app.includes(`ensureCommunityTerms(()=>${call})`),call);
assert.doesNotMatch(app,/ensureCommunityTerms\(\)/);assert.doesNotMatch(forge,/ensureTerms\(\)/);
{
  const pick=app.match(/new URL\(copy\.dataset\.copyLink,([^;]+)\)\.href;/)[1],run=native=>new URL('./public.html?slug=a',vm.runInNewContext(pick,{window:native?{Capacitor:{isNativePlatform:()=>true}}:{},cfg:{APP_ORIGIN:'https://ohjunho.com'},location:{href:native?'https://localhost/':'https://test1.example/x'}})).href;
  assert.equal(run(true),'https://ohjunho.com/public.html?slug=a');assert.equal(run(false),'https://test1.example/public.html?slug=a');
}
assert.match(views,/data-report-name=/);assert.match(views,/data-report-text=/);assert.doesNotMatch(views,/data-report-label/);

// ---- Fake page
function setup(over={}){
  const nodes=new Map(),reasons=[...'ab'].map(value=>({value:value==='a'?'spam':'other',checked:false}));
  const node=id=>{if(!nodes.has(id)){const cls=new Set(),on={};nodes.set(id,{id,textContent:'',innerHTML:'',value:'',checked:false,disabled:false,scrollTop:0,on,classList:{contains:c=>cls.has(c),add:c=>cls.add(c),remove:c=>cls.delete(c),toggle:(c,v)=>(v??!cls.has(c))?cls.add(c):cls.delete(c)},addEventListener:(type,fn)=>{on[type]=fn}})}return nodes.get(id)};
  const document={querySelector:s=>s.includes('name=')?reasons.find(r=>r.checked)||null:node(s.slice(1)),querySelectorAll:()=>reasons};
  const context={document,console};vm.createContext(context);vm.runInContext(ui,context);
  const log=[],toasts=[],t={profile:{terms_accepted_at:'x',public_profile:true},source:{title:'비 온 뒤',body:'본문',mood:'😌 평온',category:'일상',entry_date:'2026-12-01',tags:['비밀태그'],record_media:[{storage_path:'u/b.jpg',original_name:'가족.jpg',sort_order:1},{storage_path:'u/a.webp',original_name:'집주소.webp',sort_order:0}]},old:null,fail:{},...over};
  const step=(name,value)=>async(...args)=>{log.push([name,...args]);if(t.fail[name])throw t.fail[name];return typeof value==='function'?value(...args):value};
  const api=context.HaruSquareDialogs.create({
    DB:{user:()=>({id:'me'}),acceptTerms:step('accept',()=>({...t.profile,terms_accepted_at:'now'})),getSource:step('source',()=>t.source),getPublicationForSource:step('old',()=>t.old),upsertPublication:step('upsert'),reportContent:step('report'),blockUser:step('block',true)},
    Storage:{signedPrivateMany:async()=>new Map(),copyPrivateToPublic:step('copy',(path,name)=>`pub/${name}`),removePublic:step('remove')},
    toast:(text,action)=>toasts.push([text,action]),openModal:id=>node(id).classList.add('show'),dismissModal:id=>node(id).classList.remove('show'),report(){},
    publicationMedia:p=>(p?.meta?.public_media||[]),publicationMediaPaths:p=>(p?.meta?.public_media||[]).map(x=>x.path),
    getProfile:()=>t.profile,setProfile:p=>{t.profile=p},refresh:step('refresh'),refreshSquare:step('refreshSquare')});
  api.bind();
  const hidden=id=>node(id).classList.contains('hidden'),shown=id=>node(id).classList.contains('show'),fire=(id,type='click')=>node(id).on[type]({target:node(id)}),calls=name=>log.filter(row=>row[0]===name);
  return{t,api,node,hidden,shown,fire,calls,toasts,reasons};
}

// ---- Share: only the title, text, author and chosen photos become public.
{
  const s=setup();await s.api.openShare('diary','d1');
  assert.ok(s.shown('publishModal'));assert.equal(s.node('publishMediaLabel').textContent,'사진 2장도 함께 공유');assert.equal(s.node('publishConfirm').textContent,'공유하기');assert.ok(s.hidden('publishProfileNote'));
  await s.fire('publishConfirm');const sent=s.calls('upsert')[0][1];
  assert.deepEqual(Object.keys(sent.meta),['public_media']);assert.doesNotMatch(JSON.stringify(sent),/평온|비밀태그|2026-12-01|일상|가족|집주소/);
  assert.deepEqual(s.calls('copy').map(row=>row.slice(1)),[['u/a.webp','photo-1.webp','diary'],['u/b.jpg','photo-2.jpg','diary']]);
  assert.equal(sent.cover_path,'pub/photo-1.webp');assert.ok(!s.shown('publishModal'));assert.equal(s.toasts.at(-1)[0],'광장에 공유했어요.');
}
// Books keep the author but not status or rating tags.
{
  const s=setup();s.t.source={title:'<b>책</b>',body:'',tags:['저자:이하나','평점:5','상태:읽는 중']};await s.api.openShare('book','b1');
  assert.match(s.node('publishPreview').innerHTML,/&lt;b&gt;책/);assert.match(s.node('publishPreview').innerHTML,/이하나 지음/);assert.ok(s.hidden('publishMediaRow'));
  await s.fire('publishConfirm');assert.equal(JSON.stringify(s.calls('upsert')[0][1].meta),'{"author":"이하나","public_media":[]}');
}
// Updating a post that was shared without photos leaves the photos off; old public photos go only after success.
{
  const s=setup({old:{meta:{public_media:[]}}});await s.api.openShare('diary','d1');
  assert.equal(s.node('publishMedia').checked,false);assert.equal(s.node('publishTitle').textContent,'공유 업데이트');assert.equal(s.node('publishConfirm').textContent,'업데이트하기');assert.ok(s.hidden('publishKeepNote'));assert.doesNotMatch(s.node('publishPreview').innerHTML,/aspect-square/);
  s.t.old={meta:{public_media:[{path:'pub/old.jpg'}]}};await s.api.openShare('diary','d1');assert.equal(s.node('publishMedia').checked,true);
  s.t.fail.upsert=new Error('x');await s.fire('publishConfirm');
  assert.equal(s.node('publishError').textContent,'공유하지 못했어요. 잠시 뒤 다시 눌러 주세요.');assert.ok(s.shown('publishModal'));assert.deepEqual(s.calls('remove').map(row=>row[1]),['pub/photo-1.webp','pub/photo-2.jpg'],'only the new copies are removed');
  s.t.fail={refresh:new Error('later')};await s.fire('publishConfirm');assert.equal(s.calls('remove').at(-1)[1],'pub/old.jpg');assert.equal(s.toasts.at(-1)[0],'광장 글을 업데이트했어요.');assert.equal(s.calls('remove').length,3,'a later failure never removes the shared photos');
}
// ---- Terms: agreeing carries on, closing does not.
{
  const s=setup({profile:{public_profile:false}});await s.api.openShare('diary','d1');
  assert.ok(s.shown('communityTermsModal')&&!s.shown('publishModal')&&s.node('communityTermsAccept').disabled);
  await s.fire('communityTermsAccept');assert.equal(s.calls('accept').length,0);
  s.node('communityTermsCheck').checked=true;s.fire('communityTermsCheck','change');s.t.fail.accept=new Error('x');await s.fire('communityTermsAccept');assert.ok(s.shown('communityTermsModal')&&!s.node('communityTermsAccept').disabled);
  s.t.fail={};await s.fire('communityTermsAccept');assert.ok(!s.shown('communityTermsModal')&&s.shown('publishModal'));assert.ok(!s.hidden('publishProfileNote'),'says the public profile turns on');
}
// ---- Report
{
  const s=setup(),open=()=>s.api.openReport({type:'comment',id:'c1',userId:'u2',name:'바다',text:'공짜'});open();
  assert.equal(s.node('reportTargetName').textContent,'바다님의 댓글');assert.equal(s.node('reportBlockLabel').textContent,'바다님도 차단하기');assert.ok(s.node('reportSubmit').disabled);
  await s.fire('reportSubmit');assert.equal(s.calls('report').length,0,'needs a reason');
  s.reasons[1].checked=true;s.fire('reportReasons','change');assert.ok(!s.node('reportSubmit').disabled);s.node('reportDetails').value=' 내용 ';
  s.t.fail.report=new Error('x');await s.fire('reportSubmit');assert.ok(s.shown('reportModal'));assert.equal(s.node('reportSubmit').textContent,'다시 신고하기');assert.equal(s.node('reportDetails').value,' 내용 ');assert.match(s.node('reportError').textContent,/적은 내용은 그대로/);
  s.t.fail={block:new Error('x')};s.node('reportBlockUser').checked=true;await s.fire('reportSubmit');
  assert.equal(JSON.stringify(s.calls('report').at(-1)[1]),'{"target_type":"comment","target_id":"c1","target_user_id":"u2","reason":"other","details":"내용"}');
  assert.match(s.toasts.at(-1)[0],/신고는 보냈지만 바다님을 차단하지 못했어요/);const retry=s.toasts.at(-1)[1];s.t.fail={};await retry.run();assert.equal(s.calls('report').length,2,'retrying the block does not report again');assert.equal(s.toasts.at(-1)[0],'바다님을 차단했어요.');
  s.api.openReport({type:'publication',id:'p1',userId:'me',name:'나',text:''});assert.ok(s.hidden('reportBlockRow'));assert.ok(!s.reasons.some(r=>r.checked));
}
console.log('square-dialogs-behavior: PASS');
