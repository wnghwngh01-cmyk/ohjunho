import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// 일기 Stitch screens ("일기 (목록)", "일기 (쓰기)", "일기 (수정)", "일기 (상태 모음)", confirmed 2026-11-28).
const read=path=>fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const html=read('index.html'),ui=read('js/diary-ui.js'),app=read('js/app.js'),sw=read('sw.js'),pkg=read('package.json'),light=read('assets/light-theme.css');
const shell=read('assets/diary-stitch.css'),input=read('assets/diary-stitch-input.css'),generated=read('assets/diary-stitch.generated.css'),config=read('scripts/tailwind.diary-stitch.config.cjs');

const start=html.indexOf('<section id="page-diary"'),end=html.indexOf('<section id="page-books"',start),page=html.slice(start,end);
assert.ok(start>0&&end>start,'일기 section exists');
assert.doesNotMatch(page,/page-head|<h1|eyebrow|notification/i,'no page title or bell');
assert.doesNotMatch(page,/\sstyle="|\son[a-z]+="/,'CSP: no inline style or handlers');
// Ids the existing save/draft/search code reads stay in place.
for(const id of ['diaryTopRow','diarySearchSummary','diaryNewBtn','diaryComposer','diaryComposerTitle','diaryClose','diaryDate','diaryDateText','diaryMood','diaryMoodChips','diaryTitle','diaryTemplateToggle','diaryTemplateOptions','diaryTemplateHint','diaryBody','diaryPhotoPreview','diaryPhotoAdd','diaryImages','diaryDraftState','diaryCancel','diarySave','diarySearchCard','diarySearch','diarySearchDate','diarySearchDateText','diarySearchMood','diarySearchReset','diaryList'])assert.match(page,new RegExp(`id="${id}"`),id);
assert.match(page,/id="diaryComposer" class="hidden /,'composer starts closed');
assert.match(page,/<input id="diaryDate" type="date" aria-label="일기 날짜 선택" class="absolute inset-0 w-full h-full opacity-0/,'tapping the date opens the native picker');
assert.match(page,/<input id="diarySearchDate" type="date" aria-label="날짜 필터" class="absolute inset-0 w-full h-full opacity-0/);
// Stored mood values stay the same text ("🙂 좋음"…) in the hidden select, the chips and the filter.
const moods=['🙂 좋음','😌 평온','😐 보통','😔 슬픔','😤 힘듦'];
for(const mood of moods){assert.ok(page.includes(`data-diary-mood="${mood}"`),mood);assert.equal(page.split(`<option>${mood}</option>`).length-1,2,`${mood} in #diaryMood and #diarySearchMood`)}
assert.match(page,/<select id="diaryMood" class="hidden" aria-hidden="true" tabindex="-1"><option value="">선택 안 함<\/option>/);
assert.match(page,/<option value="">모든 기분<\/option>/);
for(const key of ['free','day','gratitude','thought'])assert.match(page,new RegExp(`data-writing-template="${key}"`));
assert.match(page,/id="diaryTemplateOptions" class="[^"]*" hidden>/);
assert.match(page,/accept="image\/jpeg,image\/png,image\/webp" multiple/);
assert.match(page,/<div id="diaryPhotoPreview" class="contents"><\/div><label id="diaryPhotoAdd"/,'thumbnails sit in the same grid as the add tile');
assert.match(page,/id="diaryMoodChips" role="group" aria-labelledby="diaryMoodLabel" class="flex flex-wrap /,'5 mood chips wrap to two rows at 360-430px (user choice B, 2026-11-28)');assert.match(page,/id="diaryBody" maxlength="12000"/);assert.match(page,/id="diaryTitle" type="text" maxlength="120"/);
// Old layout pieces are gone.
assert.doesNotMatch(page,/simple-form|diary-filters|diary-browser|record-card/);
assert.doesNotMatch(light,/#diaryBody|\.diary-filter|#page-diary/,'old light-theme diary rules would override the Stitch classes');
assert.doesNotMatch(app,/\['diary','diary','새 일기'\]/,'diary no longer uses the generic disclosure');
assert.doesNotMatch(app,/diaryComposerDisclosure/);

for(const file of ['assets/diary-stitch.css','assets/diary-stitch.generated.css','js/diary-ui.js']){
  const url=html.match(new RegExp(`(?:href|src)="(\\./${file.replace(/[.]/g,'\\.')}\\?v=[^"]+)"`))?.[1];
  assert.ok(url,`${file} is linked`);assert.ok(sw.includes(`'${url}'`),`${file} is in the SW shell`);
}
assert.ok(html.indexOf('js/diary-ui.js')<html.indexOf('js/app.js'),'diary-ui loads before app');
assert.match(pkg,/"build:diary-css": "tailwindcss -c scripts\/tailwind\.diary-stitch\.config\.cjs -i assets\/diary-stitch-input\.css -o assets\/diary-stitch\.generated\.css --minify"/);
assert.match(pkg,/"build:stitch-css": "[^"]*pnpm run build:diary-css/);
assert.match(config,/important:'#page-diary'/);assert.match(config,/'\.\/js\/diary-ui\.js'/);
assert.match(input,/:where\(#page-diary\) \*/);assert.doesNotMatch(input,/(^|[^(])#page-diary[ ,{]/m);
for(const cls of ['shadow-subtle','aspect-square','grid-cols-3','object-cover','flex-wrap','contents','min-h-\\[220px\\]','text-\\[15px\\]','bg-\\[\\#C3ECD6\\]','bg-\\[\\#E8F1EC\\]','border-\\[\\#1E3A2F\\]','-top-1\\.5'])assert.ok(generated.includes(cls),`generated CSS has ${cls}`);
assert.match(shell,/#page-diary\{width:100%;max-width:480px/);assert.match(shell,/\.collapsible-text\.clamped\{[^}]*-webkit-line-clamp:4/);
assert.match(shell,/#diaryTemplateToggle\[aria-expanded="true"\] svg\{transform:rotate\(90deg\)\}/);

// Behaviour hooks in app.js.
for(const token of ['DiaryUI.card(r,{published:pubs.has(r.id)','DiaryUI.empty(all.length&&active?\'search\':\'none\')',"$('#diarySearchCard').classList.toggle('hidden',composing||!all.length)",'function syncDiaryComposer()','function openDiaryComposer()','function closeDiaryComposer()','async function openNewDiary()','async function closeDiary()',"$('#diaryNewBtn').addEventListener('click',openNewDiary)","$('#diaryClose').addEventListener('click',closeDiary)",'DiaryUI.pickMood(',"e.target.closest('[data-diary-search-reset]')",'await resetDiary(true);closeDiaryComposer();await loadDiary()','async function openDiaryFromNotification(){await route(\'diary\');await openNewDiary()}',"[data-diary-menu][open]","$('#diaryPhotoAdd').classList.toggle('hidden',existing.length+state.newDiaryFiles.length>=6)"])assert.ok(app.includes(token),token);
// Deleting a saved photo reopens the same diary; photos picked but not uploaded yet must stay.
assert.ok(app.includes("if(state.diaryEdit?.id!==id)clearDiaryFiles();state.diaryEdit=r;"),'picked photos survive deleting a saved one');
assert.match(app,/diarySearchReset'\)\.addEventListener\('click',resetDiarySearch\)/);

// Templates with sample data.
const ctx={window:{}};vm.runInNewContext(ui,ctx);const D=ctx.window.HaruDiaryUI;
assert.deepEqual([...D.MOODS],moods);
assert.equal(D.dateLabel('2026-11-27'),'2026년 11월 27일 (금)');assert.equal(D.dateLabel('2026-11-28'),'2026년 11월 28일 (토)');
assert.equal(D.shortDate('2026-11-24'),'11월 24일','filter chip drops the weekday to fit 360px');assert.equal(D.dateLabel(''),'');assert.equal(D.dateLabel('bad'),'');
const urls={m1:'https://x/a.jpg',m2:'https://x/b.jpg'};
const pub=D.card({id:'r1',entry_date:'2026-11-27',mood:'😌 평온',title:'비 <오는> 금요일',body:'줄1\n<b>줄2</b>',record_media:[{id:'m2',sort_order:1},{id:'m1',sort_order:0,original_name:'창가'}]},{published:true,urlOf:id=>urls[id]});
assert.match(pub,/2026년 11월 27일 \(금\)/);assert.match(pub,/😌 평온/);assert.match(pub,/광장 공개/);
assert.match(pub,/비 &lt;오는&gt; 금요일/);assert.match(pub,/줄1\n&lt;b&gt;줄2&lt;\/b&gt;/,'body escaped, line breaks kept');
assert.match(pub,/data-edit-diary="r1"/);assert.match(pub,/data-publish="diary:r1">공유 업데이트/);assert.match(pub,/data-unpublish="diary:r1">공유 취소/);assert.match(pub,/data-delete-simple-record="r1" data-return-page="diary">삭제/);
assert.ok(pub.indexOf('a.jpg')<pub.indexOf('b.jpg'),'photos in sort order');assert.match(pub,/data-lightbox="https:\/\/x\/a\.jpg"/);assert.match(pub,/alt="창가"/);
assert.match(pub,/<details data-diary-menu><summary [^>]*aria-label="일기 메뉴"/);assert.match(pub,/data-collapsible/);assert.match(pub,/data-toggle-copy aria-expanded="false">더보기/);
const plain=D.card({id:'r2',entry_date:'2026-11-24',mood:'',title:'',body:'',record_media:[]});
assert.match(plain,/text-\[#8E928F\][^>]*>오늘의 일기</,'untitled diary shows a muted 오늘의 일기');
assert.match(plain,/data-publish="diary:r2">광장 공유/);assert.doesNotMatch(plain,/광장 공개|공유 취소|data-collapsible|data-lightbox/);
assert.doesNotMatch(pub+plain,/\sstyle="|\son[a-z]+="/);
assert.match(D.empty('none'),/아직 작성한 일기가 없습니다\./);assert.doesNotMatch(D.empty('none'),/검색 초기화/);
assert.match(D.empty('search'),/조건에 맞는 일기가 없습니다\./);assert.match(D.empty('search'),/data-diary-search-reset>검색 초기화/);
const th=D.thumbs([{id:'m1'}],[{url:'blob:x'}],id=>urls[id]);
assert.match(th,/data-remove-diary-media="m1" aria-label="사진 삭제"/);assert.match(th,/data-remove-new-diary-photo="0" aria-label="사진 제외"/);assert.match(th,/src="blob:x"/);
// Mood chips mirror the select; tapping the chosen mood clears it.
class Chip{constructor(v){this.dataset={diaryMood:v};this.attrs={};this.cls=new Set();this.classList={toggle:(c,on)=>on?this.cls.add(c):this.cls.delete(c)}}setAttribute(k,v){this.attrs[k]=v}}
const chips=moods.map(m=>new Chip(m)),host={querySelectorAll:()=>chips};let inputs=0;
const select={value:'',dispatchEvent(e){if(e.type==='input')inputs++}};ctx.Event=class{constructor(t){this.type=t}};
D.pickMood(select,'😌 평온');assert.equal(select.value,'😌 평온');D.syncMood(select,host);
assert.equal(chips[1].attrs['aria-pressed'],'true');assert.equal(chips[0].attrs['aria-pressed'],'false');assert.ok(chips[1].cls.has('bg-[#E8F1EC]'));assert.ok(!chips[0].cls.has('bg-[#E8F1EC]'));
D.pickMood(select,'😌 평온');assert.equal(select.value,'','tap again = 선택 안 함');D.syncMood(select,host);assert.ok(chips.every(c=>c.attrs['aria-pressed']==='false'));
assert.equal(inputs,2,'each pick fires input so autosave runs');

// Cancelling an edit brings the unfinished new draft back; the save button follows new/edit after saving (2026-12-27).
for(const token of ['if(state.diaryEdit){await resetDiary(true);await restoreDiaryDraft()}','setBusy(btn,false);syncDiaryComposer()',"$('#diaryCancel').addEventListener('click',closeDiary)"])assert.ok(app.includes(token),token);
console.log('diary stitch contract: PASS');
