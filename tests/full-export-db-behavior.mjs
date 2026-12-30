// step42: 내보내기에 운동·단백질·게임·문의가 들어가고, 운동·단백질만 복원되는지 로컬 DB(PGlite)로 확인한다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite(),a='00000000-0000-0000-0000-00000000000a',b='00000000-0000-0000-0000-00000000000b',op='00000000-0000-0000-0000-0000000000ff';
await db.exec(`
  create role anon;create role authenticated;create schema auth;create schema admin_private;
  create table auth.users(id uuid primary key);insert into auth.users values('${a}'),('${b}'),('${op}');
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
  grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;
  create function public.export_my_data() returns jsonb language sql security definer as $$select jsonb_build_object('version',4,'profiles',jsonb_build_array(jsonb_build_object('id',auth.uid())))$$;
  create function public.restore_my_data(p_backup jsonb) returns jsonb language plpgsql security definer as $$begin if p_backup->'profiles'->0->>'id' is distinct from auth.uid()::text then raise exception 'wrong owner';end if;return jsonb_build_object('restored',2);end$$;
  grant execute on function public.export_my_data(),public.restore_my_data(jsonb) to authenticated;
  create table shelter_weekly_best(user_id uuid,week_key date,best_ms int);
  create table shelter_forge_swords(user_id uuid,sword_level int);
  create table shelter_forge_best(user_id uuid,sword_level int);
  create table shelter_forge_graveyard(id bigint,user_id uuid,sword_level int);
  create table shelter_forge_attempts(id bigint,user_id uuid,outcome text);
  create table support_tickets(id uuid default gen_random_uuid(),user_id uuid,title text,body text,created_at timestamptz default now());
  create table admin_private.case_replies(id uuid default gen_random_uuid(),kind text,case_id uuid,recipient_id uuid,actor uuid,body text,case_title text,created_at timestamptz default now());
  create table operator_messages(id uuid default gen_random_uuid(),recipient_id uuid,title text,body text,created_at timestamptz default now());
  create table support_entitlements(user_id uuid,total_amount int);
  create table pledge_certificates(user_id uuid,certificate_no bigint);
  create table notification_states(user_id uuid,notification_key text);
`);
await db.exec(fs.readFileSync('supabase/step24_workout_records.sql','utf8'));
const migration=fs.readdirSync('supabase/migrations').find(name=>name.endsWith('_step42_export_missing_data.sql'));
await db.exec(fs.readFileSync(`supabase/migrations/${migration}`,'utf8'));

const q=async(sql,args=[])=>(await db.query(sql,args)).rows;
const login=id=>db.exec(`reset role;set test.uid='${id}';set role authenticated;`);
const exportAs=async id=>{await login(id);return(await q('select export_my_data() v'))[0].v};
const restore=async backup=>(await q('select restore_my_data($1::jsonb) v',[JSON.stringify(backup)]))[0].v;

for(const [id,tag] of [[a,'A'],[b,'B']]){
  await login(id);
  const section=(await q('insert into workout_sections(user_id,name) values($1,$2) returning id',[id,`가슴${tag}`]))[0].id;
  const exercise=(await q('insert into workout_exercises(user_id,section_id,name) values($1,$2,$3) returning id',[id,section,`벤치${tag}`]))[0].id;
  await q('select save_workout_exercise($1,$2,$3,$4)',[exercise,`벤치${tag}`,'메모',JSON.stringify([{weight:60.5,reps:10},{weight:70,reps:8}])]);
  await q("insert into protein_logs(user_id,log_date,label,grams) values($1,'2026-12-01',$2,30.5)",[id,`쉐이크${tag}`]);
  await db.exec('reset role');
  await q("insert into shelter_weekly_best values($1,'2026-12-28',9000)",[id]);
  await q('insert into shelter_forge_swords values($1,7)',[id]);await q('insert into shelter_forge_best values($1,12)',[id]);
  await q('insert into shelter_forge_graveyard values(1,$1,21)',[id]);await q("insert into shelter_forge_attempts values(1,$1,'success')",[id]);
  await q('insert into support_tickets(user_id,title,body) values($1,$2,$3)',[id,`문의${tag}`,'내용']);
  await q("insert into admin_private.case_replies(kind,recipient_id,actor,body,case_title) values('contacts',$1,$2,$3,'문의')",[id,op,`답변${tag}`]);
  await q('insert into operator_messages(recipient_id,title,body) values($1,$2,$3)',[id,`안내${tag}`,'내용']);
  await q('insert into support_entitlements values($1,0)',[id]);await q('insert into pledge_certificates values($1,1)',[id]);await q("insert into notification_states values($1,'key')",[id]);
}

const sections=['workout_sections','workout_exercises','workout_sets','workout_snapshots','protein_logs','shelter_weekly_best','shelter_forge_swords','shelter_forge_best','shelter_forge_graveyard','shelter_forge_attempts','support_tickets','support_replies','operator_messages','support_entitlements','pledge_certificates','notification_states'];
const backup=await exportAs(a),text=JSON.stringify(backup);
assert.equal(backup.version,4,'예전 백업과 버전이 같아야 한다');
for(const key of sections)assert.equal(backup[key].length,key==='workout_sets'?2:1,`${key}가 내보내기에 있어야 한다`);
assert.ok(!text.includes(b)&&!/가슴B|벤치B|쉐이크B|문의B|답변B|안내B/.test(text),'다른 사용자의 기록이 섞이면 안 된다');
assert.ok(!text.includes(op),'운영자 계정 번호가 나오면 안 된다');

// 전부 지운 뒤 복원
await q('delete from workout_sections');await q('delete from protein_logs');
assert.equal((await q('select * from workout_sets')).length,0);
await db.exec('reset role');await q('delete from shelter_forge_swords where user_id=$1',[a]);
await login(a);
assert.equal((await restore(backup)).restored,2+6);
const again=await exportAs(a);
const plain=rows=>rows.map(({id,updated_at,...rest})=>rest);
for(const key of ['workout_sections','workout_exercises','workout_sets','workout_snapshots','protein_logs'])assert.deepEqual(plain(again[key]),plain(backup[key]),`${key}가 그대로 돌아와야 한다`);
assert.equal(again.shelter_forge_swords.length,0,'게임 기록은 복원하지 않는다');
assert.equal(again.support_tickets.length,1,'문의를 다시 만들지 않는다');

// 두 번 복원해도 늘지 않고, 현재 값은 백업 값으로 맞춰진다
await q('update workout_sets set weight=1');await restore(backup);
const twice=await exportAs(a);
for(const key of sections)assert.equal(twice[key].length,again[key].length,`${key}가 중복되면 안 된다`);
assert.deepEqual(plain(twice.workout_sets),plain(backup.workout_sets));

// 예전 백업(운동 항목 없음)
assert.equal((await restore({version:4,profiles:[{id:a}]})).restored,2);
assert.equal((await exportAs(a)).workout_sections.length,1,'예전 백업이 운동을 지우면 안 된다');

// 다른 사용자의 번호를 넣은 파일로 남의 기록을 바꿀 수 없다
const other=await exportAs(b);await login(a);
await restore({...other,profiles:[{id:a}],workout_sections:other.workout_sections.map(x=>({...x,name:'침입'})),workout_exercises:other.workout_exercises.map(x=>({...x,name:'침입'})),workout_sets:other.workout_sets.map(x=>({...x,weight:1})),protein_logs:other.protein_logs.map(x=>({...x,grams:1}))});
const untouched=await exportAs(b);
for(const key of ['workout_sections','workout_exercises','workout_sets','workout_snapshots','protein_logs'])assert.deepEqual(untouched[key],other[key],`${key}: 남의 기록이 바뀌면 안 된다`);

// 잘못된 값이면 전부 취소
await login(a);const before=await exportAs(a);
await assert.rejects(restore({...backup,workout_sections:[{...backup.workout_sections[0],name:'바뀜'}],protein_logs:[{...backup.protein_logs[0],grams:-1}]}));
assert.deepEqual(await exportAs(a),before,'실패한 복원은 아무것도 남기지 않아야 한다');
await assert.rejects(restore({...backup,workout_sets:{}}),/배열/);
await assert.rejects(restore({...backup,fitness_version:2}),/형식/);

// 권한
for(const sql of ['select export_my_data_before_fitness()',"select restore_my_data_before_fitness('{}')"])await assert.rejects(q(sql),/permission denied/);
await db.exec('reset role;set role anon;');
await assert.rejects(q('select export_my_data()'),/permission denied/);await assert.rejects(q("select restore_my_data('{}')"),/permission denied/);
await db.close();
console.log('full export db behavior: PASS');
