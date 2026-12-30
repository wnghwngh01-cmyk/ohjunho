// 민감정보 동의: 창의 동작, 저장 전에 묻는 자리, step44 DB 동작을 확인한다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {PGlite} from '@electric-sql/pglite';

const read=file=>fs.readFileSync(new URL(`../${file}`,import.meta.url),'utf8');
const source=read('js/sensitive-consent-ui.js'),app=read('js/app.js'),workout=read('js/workout-ui.js'),index=read('index.html');

function setup(profile){
  const nodes={},listeners={},log={toast:[],report:0,calls:[]};let html='',buttons=[],error;
  const classes=(...names)=>{const set=new Set(names);return{add:n=>set.add(n),remove:n=>set.delete(n),contains:n=>set.has(n)}};
  const modal=nodes['#sensitiveModal']={classList:classes()};
  const body=nodes['#sensitiveBody']={get innerHTML(){return html},set innerHTML(v){html=v;error={classList:classes('hidden'),textContent:''};buttons=[...v.matchAll(/data-sensitive="(\w+)"[^>]*>([^<]*)</g)].map(m=>({dataset:{sensitive:m[1]},textContent:m[2],disabled:false}))},querySelectorAll:()=>buttons,querySelector:()=>error,addEventListener:(_n,fn)=>{listeners.body=fn}};
  nodes['#sensitiveOpen']={addEventListener:(_n,fn)=>{listeners.open=fn}};
  const context={document:{querySelector:s=>nodes[s]}};vm.runInNewContext(source,context);
  const t={log,profile,db:async agreed=>({...t.profile,sensitive_consent:agreed,sensitive_consent_at:'2026-12-30T03:00:00Z'})};
  const ui=context.HaruSensitiveConsent.create({DB:{setSensitiveConsent:agreed=>{log.calls.push(agreed);return t.db(agreed)}},toast:x=>log.toast.push(x),openModal:()=>modal.classList.add('show'),dismissModal:()=>modal.classList.remove('show'),report:()=>{log.report++},getProfile:()=>t.profile,setProfile:p=>{t.profile=p}});ui.bind();
  const press=action=>{const target=buttons.find(b=>b.dataset.sensitive===action);assert.ok(target,`${action} 버튼`);return listeners.body({target:{closest:()=>target}})};
  return Object.assign(t,{ui,press,html:()=>html,buttons:()=>buttons,error:()=>error,shown:()=>modal.classList.contains('show'),close:()=>modal.classList.remove('show'),openSettings:()=>listeners.open()});
}
const settled=async promise=>{let value='pending';promise.then(v=>{value=v});await new Promise(r=>setTimeout(r,5));return value};

for(const agreed of [true,false]){
  const s=setup({sensitive_consent:null}),wait=s.ui.ensure();
  assert.ok(s.shown());assert.equal(await settled(wait),'pending','고르기 전에는 저장하지 않는다');
  await s.press(agreed?'agree':'decline');assert.equal(await settled(wait),true,'동의하지 않아도 저장한다');
  assert.equal(s.profile.sensitive_consent,agreed);assert.ok(!s.shown());
  assert.equal(await settled(s.ui.ensure()),true);assert.ok(!s.shown(),'두 번 묻지 않는다');
}
{ // 닫으면 저장하지 않고, 다음 저장 때 다시 묻는다
  const s=setup({sensitive_consent:null}),first=s.ui.ensure();s.close();const second=s.ui.ensure();await s.press('agree');
  assert.equal(await settled(first),'pending');assert.equal(await settled(second),true);
}
{ // 동의를 저장하지 못하면 창에 남고 다시 누를 수 있다
  const s=setup({sensitive_consent:null}),wait=s.ui.ensure(),good=s.db;s.db=async()=>{throw new Error('x')};await s.press('agree');
  assert.ok(s.shown());assert.match(s.error().textContent,/입력한 내용은 유지/);assert.ok(!s.error().classList.contains('hidden'));assert.ok(s.buttons().every(b=>!b.disabled));assert.equal(s.buttons()[0].textContent,'동의하고 저장');
  assert.equal(await settled(wait),'pending');s.db=good;await s.press('agree');assert.equal(await settled(wait),true);
}
{ // 저장하는 중에는 두 번 보내지 않고, 그 사이 닫으면 기록을 저절로 저장하지 않는다
  const s=setup({sensitive_consent:null}),wait=s.ui.ensure();let finish;s.db=()=>new Promise(r=>{finish=()=>r({...s.profile,sensitive_consent:true})});
  const pressing=s.press('agree');assert.equal(s.buttons()[0].textContent,'저장하는 중…');assert.ok(s.buttons().every(b=>b.disabled));s.press('decline');
  s.close();finish();await pressing;assert.deepEqual(s.log.calls,[true]);assert.equal(await settled(wait),'pending');assert.equal(s.profile.sensitive_consent,true);
}
{ // 설정에서 거두고 다시 동의한다
  const s=setup({sensitive_consent:true,sensitive_consent_at:'2026-12-29T16:00:00Z'});s.openSettings();assert.match(s.html(),/동의했어요[\s\S]*2026년 12월 30일/,'한국 날짜로 보여 준다');
  s.press('withdraw');assert.match(s.html(),/동의를 철회할까요\?/);s.press('keep');assert.match(s.html(),/동의했어요/);assert.equal(s.log.calls.length,0);
  s.press('withdraw');await s.press('decline');assert.equal(s.profile.sensitive_consent,false);assert.deepEqual(s.log.toast,['동의를 철회했어요.']);
  s.openSettings();assert.match(s.html(),/동의하지 않았어요/);await s.press('agree');assert.equal(s.profile.sensitive_consent,true);
}
assert.equal(await settled(setup({}).ui.ensure()),true,'DB에 칸이 없으면 저장을 막지 않는다');

// 저장하는 자리마다 먼저 묻는다
for(const name of ['addTodayProtein','quickRecord','saveDiary','saveBook','saveRecord']){
  const start=app.indexOf(`async function ${name}(`),body=app.slice(start,app.indexOf('\n  async function ',start+10));
  const ask=body.indexOf('await Sensitive.ensure()');assert.ok(ask>0&&ask<body.indexOf('setBusy(')&&ask<body.search(/DB\.(createRecord|updateRecord|addProtein)/),`${name}은 저장하기 전에 물어야 한다`);
}
assert.equal((app.match(/DB\.createRecord\(/g)||[]).length,4,'기록을 만드는 자리가 늘면 동의도 물어야 한다');
assert.ok(app.indexOf('await Sensitive.ensure())return;serverAttempt')>0,'백업 복원도 먼저 묻는다');
for(const call of ['addWorkoutSection','addWorkoutExercise','saveWorkoutExercise','addProtein']){const line=workout.split('\n').find(x=>x.includes(`db.${call}(`));assert.ok(line.includes('await allow()')&&line.indexOf('await allow()')<line.indexOf(`db.${call}(`),call)}
assert.match(index,/id="sensitiveModal"/);assert.ok(index.indexOf('sensitive-consent-ui.js')<index.indexOf('js/app.js'));

// step44
const db=new PGlite(),a='00000000-0000-0000-0000-00000000000a',b='00000000-0000-0000-0000-00000000000b';
await db.exec(`create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;
  create table profiles(id uuid primary key,display_name text);insert into profiles values('${a}','A'),('${b}','B');grant select,insert,update on profiles to authenticated;alter table profiles enable row level security;
  create policy s on profiles for select to authenticated using(auth.uid()=id);create policy u on profiles for update to authenticated using(auth.uid()=id) with check(auth.uid()=id);`);
await db.exec(read(`supabase/migrations/${fs.readdirSync(new URL('../supabase/migrations',import.meta.url)).find(n=>n.endsWith('_step44_sensitive_consent.sql'))}`));
const q=async sql=>(await db.query(sql)).rows,mine=async()=>(await q(`select sensitive_consent c,sensitive_consent_at t from profiles where id='${a}'`))[0];
await db.exec(`set test.uid='${a}';set role authenticated`);
assert.deepEqual(await mine(),{c:null,t:null},'기존 사용자는 아직 묻지 않은 상태다');
await q(`update profiles set sensitive_consent=true,sensitive_consent_at='2000-01-01' where id='${a}'`);let row=await mine();assert.ok(row.c&&Date.now()-row.t<60000,'시각은 서버가 적는다');
await q(`update profiles set sensitive_consent_at='2000-01-01',display_name='AA' where id='${a}'`);assert.equal(+(await mine()).t,+row.t,'시각만 바꿀 수 없다');
await q(`update profiles set sensitive_consent=false where id='${a}'`);row=await mine();assert.ok(row.c===false&&row.t);
await q(`update profiles set sensitive_consent=true where id='${b}'`);await db.exec('reset role');assert.equal((await q(`select sensitive_consent c from profiles where id='${b}'`))[0].c,null,'다른 사람의 동의는 바꿀 수 없다');
console.log('sensitive consent behavior: PASS');
