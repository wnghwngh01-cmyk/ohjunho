import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// 목표 Stitch screens ("목표 (보기)", "목표 (수정)", "목표 (상태 모음)", confirmed 2026-12-28).
const read=path=>fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const html=read('index.html'),app=read('js/app.js'),db=read('js/db.js'),sw=read('sw.js'),pkg=read('package.json'),config=read('scripts/tailwind.goal-stitch.config.cjs'),generated=read('assets/goal-stitch.generated.css');
const start=html.indexOf('<section id="page-goals"'),page=html.slice(start,html.indexOf('<section id="page-contact"',start));
assert.ok(start>0);assert.doesNotMatch(page,/page-head|<h1|eyebrow|narrow-card|class="btn/,'no page title or old form');assert.doesNotMatch(page,/\sstyle="|\son[a-z]+="/,'CSP');
for(const id of ['finalGoalView','finalGoalForm','finalGoalInput','finalGoalDeadline','finalGoalReason','monthlyGoalView','monthlyGoalForm','monthlyGoalInput','monthlyGoalAction','pastGoalView'])assert.equal(page.split(`id="${id}"`).length,2,id);
assert.equal(page.split('data-goal-save=').length,3,'each goal has its own save');assert.match(page,/data-goal-delete="final" class="hidden /);assert.match(page,/data-goal-delete="monthly" class="hidden /);
for(const file of ['assets/goal-stitch.css','assets/goal-stitch.generated.css','js/goal-ui.js']){const url=html.match(new RegExp(`(?:href|src)="(\\./${file.replace(/[.]/g,'\\.')}\\?v=[^"]+)"`))?.[1];assert.ok(url,`${file} is linked`);assert.ok(sw.includes(`'${url}'`),`${file} is in the SW shell`)}
assert.ok(html.indexOf('js/diary-ui.js')<html.indexOf('js/goal-ui.js')&&html.indexOf('js/goal-ui.js')<html.indexOf('js/app.js'),'load order');
assert.match(pkg,/"build:stitch-css": "[^"]*pnpm run build:goal-css/);assert.match(config,/important:'#page-goals'/);assert.ok(generated.includes('#page-goals .rounded-2xl'));

// js/db.js: one goal per save, own rows only, no blank goals.
const dbPart=db.slice(db.indexOf('async function loadGoals('),db.indexOf('async function deleteGoal(')+220);
assert.match(dbPart,/if\(!clean\)throw new Error\('목표를 입력해 주세요\.'\)/);assert.match(dbPart,/upsert\(row,\{onConflict:'user_id,kind,period_key'\}\)/);assert.match(dbPart,/\.delete\(\)\.eq\('id',id\)\.eq\('user_id',uid\(\)\)/);assert.match(dbPart,/select\('\*'\)\.eq\('user_id',uid\(\)\)/);
assert.doesNotMatch(app+db,/\bsaveGoals\b/);
const del=app.slice(app.indexOf('async function deleteGoal('),app.indexOf('function handleGoalClick('));assert.ok(del.indexOf('await askDelete(')>0&&del.indexOf('await askDelete(')<del.indexOf('DB.deleteGoal('),'deleting asks first');
assert.ok(app.includes('DB.saveGoal({kind,period:edit.period,...values})'),'saves to the month the form was opened for');

// Templates.
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(read('js/diary-ui.js'),ctx);vm.runInContext(read('js/goal-ui.js'),ctx);const G=ctx.window.HaruGoalUI,day='2026-12-28';
const label=d=>{const r=G.dday(d,day);return r&&`${r.date} ${r.label}`};
assert.equal(label('2027-06-30'),'2027년 6월 30일 D-184');assert.equal(label(day),'2026년 12월 28일 D-Day');assert.equal(label('2026-12-20'),'2026년 12월 20일 8일 지남');assert.equal(label(null),null);assert.equal(label(''),null);
assert.equal(G.previousMonth('2027-01'),'2026-12');assert.equal(G.previousMonth('2026-12'),'2026-11');assert.equal(G.monthLabel('2027-01'),'1월 목표');
const m=(period_key,title,note='')=>({kind:'monthly',period_key,title,note}),rows=[m('2026-09','셋','행동'),{kind:'final',period_key:'',title:'<b>꿈',note:'',deadline:null},m('2026-12','이번'),m('2026-11','하나'),m('2026-10',' '),m('2027-01','미래'),{kind:'weekly',period_key:'2026-11',title:'옛'}];
const s=G.split(rows,'2026-12');assert.equal(s.monthly.title,'이번');assert.equal(s.last.title,'하나');assert.deepEqual(Array.from(s.past,g=>g.period_key),['2026-11','2026-09'],'blank and future months are left out');
assert.equal(G.split(rows,'2026-11').last,null,'a blank last month cannot be carried');
const final=G.finalCard(s.final,day);assert.match(final,/&lt;b&gt;꿈/);assert.doesNotMatch(final,/data-goal-dday|이유/);assert.match(G.finalCard({title:' '},day),/최종 목표 추가/);assert.match(G.finalCard(null,day),/최종 목표 추가/);
assert.match(G.monthlyCard(null,'2027-01',m('2026-12','책 <2>')),/지난달 목표<\/span>[\s\S]*책 &lt;2&gt;[\s\S]*1월 목표 추가[\s\S]*data-goal-carry/);assert.doesNotMatch(G.monthlyCard(null,'2027-01',null),/data-goal-carry/);
assert.equal(G.pastCard([]),'');assert.match(G.pastCard(s.past),/지난 목표 2개/);assert.doesNotMatch(G.pastCard(s.past),/<button|<details[^>]* open/);assert.match(G.pastCard(s.past,true),/<details[^>]* open/);
assert.doesNotMatch(final+G.pastCard(s.past),/\sstyle="|\son[a-z]+="/);

console.log('goal stitch contract: PASS');
