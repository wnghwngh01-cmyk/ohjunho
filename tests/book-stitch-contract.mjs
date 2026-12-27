import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// 독서록 Stitch screens ("독서록 (목록)", "독서록 (쓰기)", "독서록 (수정)", "독서록 (상태 모음)", confirmed 2026-12-27).
const read=path=>fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const html=read('index.html'),app=read('js/app.js'),sw=read('sw.js'),pkg=read('package.json'),light=read('assets/light-theme.css');
const shell=read('assets/book-stitch.css'),input=read('assets/book-stitch-input.css'),generated=read('assets/book-stitch.generated.css'),config=read('scripts/tailwind.book-stitch.config.cjs');
const start=html.indexOf('<section id="page-books"'),page=html.slice(start,html.indexOf('</section>',start));
assert.ok(start>0,'독서록 section exists');
assert.doesNotMatch(page,/page-head|<h1|eyebrow|notification|simple-form|class="btn/i,'no page title, bell or old layout');
assert.doesNotMatch(page,/\sstyle="|\son[a-z]+="/,'CSP: no inline style or handlers');
for(const id of ['bookTopRow','bookSummary','bookNewBtn','bookComposer','bookComposerTitle','bookClose','bookTitle','bookTitleError','bookAuthor','bookStatus','bookStatusButtons','bookRating','bookStars','bookRatingClear','bookNote','bookDraftState','bookCancel','bookSave','bookSearchCard','bookSearch','bookFilter','bookSearchReset','bookList'])assert.equal(page.split(`id="${id}"`).length,2,id);
assert.match(page,/id="bookComposer" class="hidden /,'composer starts closed');
const order=['bookTitle"','bookAuthor','bookStatusButtons','bookStars','bookNote','bookSave'].map(id=>page.indexOf(`id="${id}`));
assert.deepEqual([...order].sort((a,b)=>a-b),order);
for(const status of ['읽고 싶음','읽는 중','완독','중단']){assert.ok(page.includes(`data-book-status="${status}"`),status);assert.ok(page.includes(`<option value="${status}">${status}</option>`),`filter ${status}`)}
assert.match(page,/<option value="">모든 상태<\/option>/);assert.equal(page.split('data-book-star=').length-1,5);
assert.doesNotMatch(light,/#page-books|writing-disclosure|list-first-layout/,'old light-theme rules are gone');
for(const file of ['assets/book-stitch.css','assets/book-stitch.generated.css','js/book-ui.js']){
  const url=html.match(new RegExp(`(?:href|src)="(\\./${file.replace(/[.]/g,'\\.')}\\?v=[^"]+)"`))?.[1];assert.ok(url,`${file} is linked`);assert.ok(sw.includes(`'${url}'`),`${file} is in the SW shell`);
}
assert.ok(html.indexOf('js/diary-ui.js')<html.indexOf('js/book-ui.js')&&html.indexOf('js/book-ui.js')<html.indexOf('js/app.js'),'diary-ui, book-ui, app load order');
assert.match(pkg,/"build:book-css": "tailwindcss -c scripts\/tailwind\.book-stitch\.config\.cjs -i assets\/book-stitch-input\.css -o assets\/book-stitch\.generated\.css --minify"/);
assert.match(pkg,/"build:stitch-css": "[^"]*pnpm run build:book-css/);
assert.match(config,/important:'#page-books'/);assert.match(input,/:where\(#page-books\) \*/);assert.doesNotMatch(shell+input+generated,/#page-records|#page-diary/);
for(const cls of ['shadow-subtle','grid-cols-4','min-h-\\[140px\\]','bg-mintBadge','bg-forestSoft','line-clamp-2'])assert.ok(generated.includes(cls),`generated CSS has ${cls}`);

// Behaviour hooks in app.js.
for(const token of ["$('#bookNewBtn').addEventListener('click',openNewBook)","$('#bookClose').addEventListener('click',closeBook)","$('#bookCancel').addEventListener('click',closeBook)","$('#bookFilter').addEventListener('change',renderBooks)","if(!title){setBookTitleError(true)","BookUI.empty(!all.length?'none':q?'search':'status')","!/^(저자|상태|평점):/.test(t)",'await resetBook(true);closeBookComposer();await loadBooks()','if(state.bookEdit){await resetBook(true);await restoreBookDraft()}'])assert.ok(app.includes(token),token);
assert.doesNotMatch(app,/bookComposerDisclosure|writing-disclosure|저자:\$\{author\|\|/);

// Templates.
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(read('js/diary-ui.js'),ctx);vm.runInContext(read('js/book-ui.js'),ctx);const B=ctx.window.HaruBookUI;
const shared=B.card({id:'b1',title:'<b>책</b>',body:'줄1\n<i>줄2</i>'},{author:'룰루 & 밀러',status:'완독',rating:'5',audience:'public'});
assert.match(shared,/&lt;b&gt;책/);assert.match(shared,/룰루 &amp; 밀러/);assert.match(shared,/줄1\n&lt;i&gt;줄2/);assert.match(shared,/광장 공개/);assert.match(shared,/aria-label="별점 5점"/);assert.match(shared,/<span>완독<\/span>/);
assert.match(shared,/data-publish="book:b1">공유 업데이트/);assert.match(shared,/data-unpublish="book:b1">공유 취소/);
const plain=B.card({id:'b2',title:'',body:''},{status:'읽고 싶음'});
assert.match(plain,/제목 없는 책/);assert.match(plain,/저자 미입력/);assert.match(plain,/data-publish="book:b2">광장 공유/);assert.match(plain,/data-edit-book="b2"/);assert.match(plain,/data-delete-simple-record="b2" data-return-page="books"/);
assert.doesNotMatch(plain,/공유 취소|광장 공개|data-collapsible|별점/,'no empty rating or note row');assert.doesNotMatch(shared+plain,/\sstyle="|\son[a-z]+="/);
assert.match(B.card({id:'b3',title:'x'},{audience:'followers'}),/팔로워 공개/);
assert.equal(B.stars('2').split('fill="currentColor"').length-1,2);assert.equal(B.stars('2').split('fill="none"').length-1,3);assert.equal(B.stars(''),'');assert.equal(B.stars('abc'),'');
assert.match(B.empty('none'),/아직 남긴 독서록이 없어요\./);assert.match(B.empty('search'),/검색 결과가 없어요\.[\s\S]*검색 초기화/);assert.match(B.empty('status'),/이 상태의 책이 없어요\.[\s\S]*모든 상태 보기/);

console.log('book stitch contract: PASS');
