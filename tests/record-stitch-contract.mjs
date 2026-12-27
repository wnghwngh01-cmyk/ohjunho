import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// 기록 Stitch screens ("기록 (목록)", "기록 (쓰기)", "기록 (수정)", "기록 (상태 모음)", confirmed 2026-12-27).
const read=path=>fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const html=read('index.html'),app=read('js/app.js'),sw=read('sw.js'),pkg=read('package.json'),light=read('assets/light-theme.css');
const shell=read('assets/record-stitch.css'),input=read('assets/record-stitch-input.css'),generated=read('assets/record-stitch.generated.css'),config=read('scripts/tailwind.record-stitch.config.cjs');
const start=html.indexOf('<section id="page-records"'),page=html.slice(start,html.indexOf('</section>',start));
assert.ok(start>0,'기록 section exists');
assert.doesNotMatch(page,/page-head|<h1|eyebrow|notification|record-tools|class="btn/i,'no page title, bell or old layout');
assert.doesNotMatch(page,/\sstyle="|\son[a-z]+="/,'CSP: no inline style or handlers');
for(const id of ['recordTopRow','recordSummary','recordNewBtn','recordComposer','recordComposerTitle','recordClose','recordTemplateToggle','recordTemplateOptions','recordTemplateHint','recordBody','recordTags','recordDate','recordDateText','recordPhotoAdd','recordPhotoAddText','recordImages','recordPhotoPreview','draftState','recordCancelEdit','recordSave','recordSearchCard','recordSearch','recordFilter','recordFilterTabs','recordSort','recordList'])assert.equal(page.split(`id="${id}"`).length,2,id);
assert.match(page,/id="recordComposer" class="hidden /,'composer starts closed');
// Quick notes: body first, 저장 right after tags and the date/photo row, no large photo tile before a photo is picked.
const order=['recordBody','recordTags','recordDate','recordPhotoAdd','recordPhotoPreview','recordSave'].map(id=>page.indexOf(`id="${id}"`));
assert.deepEqual([...order].sort((a,b)=>a-b),order);assert.match(page,/id="recordPhotoPreview" class="hidden /);
assert.match(page,/<select id="recordFilter" class="hidden"[^>]*><option value="전체">전체<\/option><option value="즐겨찾기">/);
assert.doesNotMatch(light,/#recordBody|\.record-tools|#page-records/,'old light-theme rules would override the Stitch classes');
for(const file of ['assets/record-stitch.css','assets/record-stitch.generated.css','js/record-ui.js']){
  const url=html.match(new RegExp(`(?:href|src)="(\\./${file.replace(/[.]/g,'\\.')}\\?v=[^"]+)"`))?.[1];assert.ok(url,`${file} is linked`);assert.ok(sw.includes(`'${url}'`),`${file} is in the SW shell`);
}
assert.ok(html.indexOf('js/diary-ui.js')<html.indexOf('js/record-ui.js')&&html.indexOf('js/record-ui.js')<html.indexOf('js/app.js'),'diary-ui, record-ui, app load order');
assert.match(pkg,/"build:record-css": "tailwindcss -c scripts\/tailwind\.record-stitch\.config\.cjs -i assets\/record-stitch-input\.css -o assets\/record-stitch\.generated\.css --minify"/);
assert.match(pkg,/"build:stitch-css": "[^"]*pnpm run build:record-css/);
assert.match(config,/important:'#page-records'/);assert.match(input,/:where\(#page-records\) \*/);assert.doesNotMatch(shell+input+generated,/#page-diary/);
for(const cls of ['shadow-subtle','aspect-square','grid-cols-3','grid-cols-2','min-h-\\[140px\\]','bg-\\[\\#C3ECD6\\]','-top-1\\.5'])assert.ok(generated.includes(cls),`generated CSS has ${cls}`);

// Behaviour hooks in app.js.
for(const token of ["$('#recordNewBtn').addEventListener('click',openNewRecord)","$('#recordClose').addEventListener('click',closeRecord)","$('#recordCancelEdit').addEventListener('click',closeRecord)",'await resetRecordComposer(true);closeRecordComposer();await loadRecords()',"RecordUI.empty(!all?'none':q?'search':'favorites')","$('#recordSearchCard').classList.toggle('hidden',composing||!all)","if(state.recordEdit?.id!==id)clearPreviewUrls()","RecordUI.thumbs(saved,state.newRecordFiles","(state.recordEdit?.record_media?.length||0)+state.newRecordFiles.length+files.length>cfg.RECORD_IMAGE_LIMIT",'[data-record-menu][open]'])assert.ok(app.includes(token),token);
assert.doesNotMatch(app,/recordComposerDisclosure/);

// Templates.
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(read('js/diary-ui.js'),ctx);vm.runInContext(read('js/record-ui.js'),ctx);const R=ctx.window.HaruRecordUI;
assert.equal(R.composerDate('2026-12-27'),'12월 27일 (일)');assert.equal(R.composerDate(''),'');
const media=[{id:'m2',sort_order:1},{id:'m1',sort_order:0,original_name:'창가'}],urlOf=id=>`https://x/${id}.jpg`;
const shared=R.card({id:'r1',entry_date:'2026-12-27',body:'줄1\n<b>줄2</b>',tags:['학교','<i>'],record_media:media},{audience:'public',favorite:true,urlOf});
assert.match(shared,/2026년 12월 27일 \(일\)/);assert.match(shared,/광장 공개/);assert.match(shared,/줄1\n&lt;b&gt;줄2/);assert.match(shared,/inline-block max-w-full">#학교<\/span> <span[^>]*>#&lt;i&gt;</,'a tag never breaks after its #');
assert.match(shared,/data-favorite-record="r1" aria-pressed="true"/);assert.match(shared,/data-publish="record:r1">공유 업데이트/);assert.match(shared,/data-unpublish="record:r1">공유 취소/);
assert.ok(shared.indexOf('m1.jpg')<shared.indexOf('m2.jpg'),'photos in sort order');
assert.match(R.card({id:'r2',entry_date:'2026-12-26',body:'x'},{audience:'followers'}),/팔로워 공개/);
const plain=R.card({id:'r3',entry_date:'2026-12-22',body:'우체국',tags:[],record_media:[]});
assert.match(plain,/data-publish="record:r3">광장 공유/);assert.match(plain,/data-edit-record="r3"/);assert.match(plain,/data-delete-record="r3"/);assert.match(plain,/aria-pressed="false"/);
assert.doesNotMatch(plain,/공유 취소|광장 공개|data-lightbox/);assert.doesNotMatch(shared+plain,/\sstyle="|\son[a-z]+="/);
assert.match(R.empty('none'),/아직 남긴 기록이 없어요\./);assert.match(R.empty('search'),/검색 결과가 없어요\.[\s\S]*data-record-search-reset>검색 초기화/);assert.match(R.empty('favorites'),/즐겨찾기한 기록이 없어요\.[\s\S]*카드의 별을 누르면/);
// Saved photos show in the editor again: delete, and reorder except past either end.
const th=R.thumbs(media,[{url:'blob:n'}],urlOf);
assert.equal(th.split('data-remove-existing-photo=').length-1,2);assert.match(th,/data-remove-new-photo="0" aria-label="사진 제외"/);
assert.match(th,/data-move-media="m1" data-direction="up" aria-label="사진 1 앞으로" disabled/);assert.match(th,/data-move-media="m1" data-direction="down" aria-label="사진 1 뒤로">/);assert.match(th,/data-move-media="m2" data-direction="down" aria-label="사진 2 뒤로" disabled/);
assert.doesNotMatch(R.thumbs([media[0]],[],urlOf),/data-move-media/,'a single photo has nothing to reorder');

// Cancelling an edit brings the unfinished new draft back; the save button follows new/edit after saving (2026-12-27).
for(const token of ['if(state.recordEdit){await resetRecordComposer(true);await restoreDraft()}','setBusy(btn,false);syncRecordComposer()'])assert.ok(app.includes(token),token);
console.log('record stitch contract: PASS');
