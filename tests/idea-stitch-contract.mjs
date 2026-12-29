import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// 아이디어 Stitch screens ("아이디어 (목록)", "아이디어 (쓰기)", "아이디어 (수정)", "아이디어 (상태 모음)", confirmed 2026-12-29).
const read=path=>fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const html=read('index.html'),app=read('js/app.js'),sw=read('sw.js'),pkg=read('package.json'),light=read('assets/light-theme.css'),generated=read('assets/idea-stitch.generated.css');
const start=html.indexOf('<section id="page-lab"'),ideas=html.indexOf('<section id="module-ideas"',start),page=html.slice(ideas,html.indexOf('</section>',ideas));
assert.ok(start>0&&ideas>start);
assert.doesNotMatch(html.slice(start,ideas),/page-head|<h1|IDEA NOTE/,'no page title');
assert.doesNotMatch(page,/\sstyle="|\son[a-z]+="|class="btn|<details/,'CSP and no old layout');
for(const id of ['ideaTopRow','ideaSummary','ideaNewBtn','ideaComposer','ideaComposerTitle','ideaClose','ideaTitle','ideaTitleError','ideaBody','ideaImages','ideaPhotoPreview','ideaPhotoLimit','ideaPhotoAdd','ideaStatus','ideaCancel','ideaAdd','ideaSearchBox','labSearch','ideaSearchClear','ideaList'])assert.equal(page.split(`id="${id}"`).length,2,id);
assert.match(page,/id="ideaComposer" class="hidden /,'composer starts closed');
const order=['ideaTopRow','ideaComposer','ideaTitle','ideaBody','ideaPhotoPreview','ideaAdd','labSearch','ideaList'].map(id=>page.indexOf(`id="${id}"`));assert.deepEqual([...order].sort((a,b)=>a-b),order);
for(const copy of ['어떤 생각이 떠올랐나요?','더 적고 싶은 내용이 있으면 적어보세요.','제목을 한 줄 적어 주세요.','사진은 6장까지 넣을 수 있어요.','제목, 메모 검색'])assert.ok(page.includes(copy),copy);
assert.doesNotMatch(light,/#ideaBody/,'old light-theme rules would override the Stitch classes');
for(const file of ['assets/idea-stitch.css','assets/idea-stitch.generated.css','js/idea-ui.js']){const url=html.match(new RegExp(`(?:href|src)="(\\./${file.replace(/[.]/g,'\\.')}\\?v=[^"]+)"`))?.[1];assert.ok(url,file);assert.ok(sw.includes(`'${url}'`),`${file} is in the SW shell`)}
assert.ok(html.indexOf('js/diary-ui.js')<html.indexOf('js/idea-ui.js')&&html.indexOf('js/idea-ui.js')<html.indexOf('js/app.js'),'load order');
assert.match(pkg,/"build:stitch-css": "[^"]*pnpm run build:idea-css/);
for(const cls of ['aspect-square','grid-cols-3','min-h-\\[96px\\]','border-dashed'])assert.ok(generated.includes(cls),cls);
for(const token of ["$('#ideaNewBtn').addEventListener('click',openNewIdea)","$('#ideaClose').addEventListener('click',closeIdeaComposer)","IdeaUI.empty(all?'search':'none')",'[data-idea-menu][open]',"route('lab').then(()=>{openNewIdea()})",'state.ideasFailed=true;renderIdeas()'])assert.ok(app.includes(token),token);

const ctx={window:{}};vm.createContext(ctx);vm.runInContext(read('js/diary-ui.js'),ctx);vm.runInContext(read('js/idea-ui.js'),ctx);const U=ctx.window.HaruIdeaUI;
const now=new Date(2026,11,29);
assert.equal(U.when(new Date(2026,11,29,1).toISOString(),now),'12월 29일 (화)','local date, not the UTC one');assert.equal(U.when(new Date(2025,11,25,9).toISOString(),now),'2025년 12월 25일 (목)');assert.equal(U.when(''),'');
const urlOf=id=>`https://x/${id}.jpg`,media=[{id:'m2',sort_order:1},{id:'m1',sort_order:0}];
const card=U.card({id:'i1',title:'<b>제목</b>',body:'줄1\n<i>',updated_at:now.toISOString(),idea_media:media},{urlOf});
assert.match(card,/&lt;b&gt;제목/);assert.match(card,/줄1\n&lt;i&gt;/);assert.ok(card.indexOf('m1.jpg')<card.indexOf('m2.jpg'));assert.match(card,/data-edit-idea="i1">수정/);assert.match(card,/data-delete-idea="i1">삭제/);
assert.doesNotMatch(card,/\sstyle="|\son[a-z]+="/);
assert.match(U.empty('none'),/아직 적어 둔 아이디어가 없어요\./);assert.match(U.empty('search'),/data-idea-search-reset>검색 초기화/);assert.match(U.empty('error'),/data-idea-retry>다시 불러오기/);
const two=U.thumbs(media,[],{urlOf});assert.equal(two.split('data-remove-idea-photo=').length-1,2);assert.match(two,/data-idea-photo-add/);
const six=U.thumbs(media,Array(4).fill({url:'blob:x'}),{urlOf});assert.doesNotMatch(six,/data-idea-photo-add/);assert.equal(six.split('data-remove-new-idea-photo=').length-1,4);
assert.doesNotMatch(U.thumbs(media,[],{urlOf,busy:true}),/<button/);assert.equal(U.thumbs([],[]),'');
console.log('idea stitch contract: PASS');
