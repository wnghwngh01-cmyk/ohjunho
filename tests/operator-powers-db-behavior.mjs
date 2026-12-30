// step46: 운영자 권한 전체를 실제 마이그레이션 순서(step13~19, 43의 이력 트리거 → 45·46)로 로컬 DB(PGlite)에서 확인한다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

process.on('uncaughtException',e=>{console.error(String(e.message).slice(0,400));process.exit(1)});
const db=new PGlite(),q=async(sql,args=[])=>(await db.query(sql,args)).rows;
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,[OP,USER,OTHER,GUEST]=[1,2,3,4].map(id);
await db.exec(`
  create role anon;create role authenticated;create role service_role;create role authenticator;create schema auth;create schema storage;create schema cron;
  create function cron.schedule(a text,b text,c text) returns bigint language sql as $$select 1::bigint$$;
  create table auth.users(id uuid primary key,email text,created_at timestamptz default now(),banned_until timestamptz,is_anonymous boolean default false);
  create table auth.audit_log_entries(id uuid,created_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('aal',current_setting('request.jwt.claim.aal',true))$$;
  grant usage on schema auth,public to anon,authenticated,service_role;grant execute on all functions in schema auth to anon,authenticated,service_role;
  create table storage.objects(id uuid primary key,name text);alter table storage.objects enable row level security;
  create table profiles(id uuid primary key references auth.users(id) on delete cascade,display_name text,lab_name text,slug text,bio text,public_profile boolean default true,terms_version text,terms_accepted_at timestamptz,sensitive_consent boolean);
  create table client_error_logs(id bigint generated always as identity primary key,user_id uuid,context text,message text,created_at timestamptz default now());
`);
const run=async path=>{try{await db.exec(fs.readFileSync(path,'utf8'))}catch(e){throw Error(`${path}: ${e.message}`)}};
for(const f of ['step5_community','step6_square_categories_and_replies','step12_profile_photos','step13_operator_console','step14_operator_accounts','step15_operator_moderation_hardening','step16_operator_replies','step17_operator_contacts','step18_operator_queue','step19_operator_history'])await run(`supabase/${f}.sql`);
await db.exec(`
  create function public.current_shelter_week_key(p_now timestamptz default now()) returns date language sql stable as $$select date_trunc('week',(p_now at time zone 'Asia/Seoul')-interval '1 day')::date$$;
  create table shelter_weekly_best(user_id uuid,week_key date,best_ms int,play_count int,updated_at timestamptz default now(),primary key(week_key,user_id));
  create table shelter_forge_best(user_id uuid primary key,sword_level int,sword_name text,custom_name text,appraisal int,hammer_count int,registered_at timestamptz default now());
  insert into auth.users(id,email,is_anonymous) values('${OP}','op@example.test',false),('${USER}','user@example.test',false),('${OTHER}','other@example.test',false),('${GUEST}',null,true);
  insert into profiles(id,display_name,lab_name,slug,bio) values('${OP}','운영자','운영','op',''),('${USER}','나쁜이름','공간','user','나쁜 소개'),('${OTHER}','이웃','공간','other',''),('${GUEST}','게스트','공간','guest','');
  update profiles set terms_version='2026-09-09',terms_accepted_at=now();
  insert into admin_private.operators values('${OP}');
  insert into content_reports(id,reporter_id,target_type,target_id,target_user_id,reason,details) values('${id(70)}','${OTHER}','comment','${id(99)}','${USER}','spam','광고예요');
  insert into support_tickets(id,user_id,title,body) values('${id(71)}','${USER}','예전 제보','내용');
`);
const as=async(user,aal='aal2')=>{await db.exec(`reset role;select set_config('request.jwt.claim.sub','${user||''}',false),set_config('request.jwt.claim.aal','${aal}',false);${user?'set role authenticated':''}`)};
const reply=(kind,target,body='답변이에요',request=crypto.randomUUID())=>q('select operator_reply($1,$2,$3,$4)',[kind,target,body,request]);
await as(OP);await reply('bugs',id(71));await as();
// 운영 DB에는 step43의 이력 트리거가 있다. 같은 조건에서 시험한다.
{const sql=fs.readFileSync('supabase/migrations/20261230064836_step43_retention_cleanup.sql','utf8').replace(/\r/g,'');await db.exec(sql.slice(sql.indexOf('create function admin_private.audit_without_copy'),sql.indexOf('update admin_private.audit set detail')))}
const migration=step=>run(`supabase/migrations/${fs.readdirSync('supabase/migrations').find(f=>f.includes(`_${step}_`))}`);
for(const step of ['step45','step46','step47'])await migration(step);
assert.deepEqual((await q("select case_kind,case_id from operator_messages where title like '제보 답변%'"))[0],{case_kind:'bugs',case_id:id(71)},'예전에 보낸 답변도 원래 접수와 이어진다');

const act=async(action,payload,request=crypto.randomUUID())=>(await q('select operator_action($1,$2::jsonb,$3) v',[action,JSON.stringify({reason:'시험 이유',...payload}),request]))[0].v;
const list=async(kind,search='',status='',offset=0)=>(await q('select operator_list($1,$2,$3,$4) v',[kind,search,status,offset]))[0].v;
const inbox=async user=>{await as(user);const rows=await q('select * from operator_messages order by created_at desc,ctid desc');await as(OP);return rows};
const newest=async user=>{await as();const rows=await q('select * from operator_messages where recipient_id=$1 order by ctid desc limit 1',[user]);await as(OP);return rows[0]};

// 권한: 일반 회원, 게스트, 2단계 인증 전 운영자는 아무것도 할 수 없다.
const calls=["select operator_list('users')","select operator_queue()",`select operator_user_history('${USER}')`,`select operator_content_delete_prepare('publications','${id(10)}','이유')`,`select operator_reply('bugs','${id(71)}','x',gen_random_uuid())`,
  ...['hide','restrict','message','message_delete','profile_reset','rank_remove'].map(a=>`select operator_action('${a}','{"id":"${USER}","reason":"시험"}',gen_random_uuid())`)];
for(const [who,aal] of [[USER,'aal2'],[GUEST,'aal1'],[OP,'aal1']]){await as(who,aal);for(const sql of calls)await assert.rejects(q(sql),/2단계 인증/,sql)}
await as(OP);await assert.rejects(q('select operator_content_delete_finish(1,true)'),/permission denied/,'마무리는 서버 함수만 할 수 있다');

// 답변: 다섯 종류 모두 당사자에게만 가고, 어떤 접수인지 남는다.
await as(USER);
await q("insert into support_tickets(id,title,body,category) values($1,'문의 제목','내용','contact')",[id(72)]);
await q("insert into feature_requests(id,user_id,title,body) values($1,$2,'제안 제목','내용')",[id(73),USER]);
await q("insert into security_reports(id,user_id,title,body) values($1,$2,'보안 제목','내용')",[id(74),USER]);
await as(OP);
for(const [kind,target,to,title] of [['contacts',id(72),USER,'문의 답변 · 문의 제목'],['bugs',id(71),USER,'버그 제보 답변 · 예전 제보'],['ideas',id(73),USER,'제안 답변 · 제안 제목'],['security',id(74),USER,'보안 제보 답변 · 보안 제목'],['reports',id(70),OTHER,'신고 답변 · 스팸 · 반복 홍보']]){
  const request=crypto.randomUUID();await reply(kind,target,`${kind} 답`,request);await reply(kind,target,`${kind} 답`,request);
  const got=(await inbox(to)).filter(m=>m.body===`${kind} 답`);assert.equal(got.length,1,kind);assert.equal(got[0].title,title);assert.deepEqual([got[0].case_kind,got[0].case_id],[kind,target]);
  assert.equal((await inbox(to===USER?OTHER:USER)).filter(m=>m.body===`${kind} 답`).length,0,`${kind} 다른 사람에게는 가지 않는다`);
}

// 신고: 답변하며 처리하면 답변만, 답변 없이 처리하면 결과 안내만 간다. 나중에 결과가 바뀌면 다시 알린다.
{
  await as();await q("insert into content_reports(id,reporter_id,target_type,target_id,target_user_id,reason,details) values($1,$2,'comment',$3,$4,'spam','다른 신고')",[id(75),OTHER,id(99),USER]);await as(OP);
  const results=async()=>(await inbox(OTHER)).filter(m=>m.title==='신고 처리 결과 안내').length;
  await reply('reports',id(75),'신고 답');await act('case',{id:id(75),kind:'reports',status:'resolved'});assert.equal(await results(),0,'답변과 결과 안내가 함께 가지 않는다');
  await as();await q("update admin_private.case_replies set created_at=now()-interval '2 minutes' where case_id=$1",[id(75)]);await as(OP);
  await act('case',{id:id(75),kind:'reports',status:'dismissed'});assert.equal(await results(),1);assert.match((await newest(OTHER)).body,/어긴 내용은 찾지 못했어요/);
}

// 처리할 일: 보안 제보와 제안도 센다. 끝낸 것은 빠진다.
let queue=(await q('select operator_queue() v'))[0].v;assert.deepEqual([queue.bugs,queue.contacts,queue.reports,queue.ideas,queue.security],[1,1,1,1,1]);
assert.equal(queue.recent.length,5);assert.equal(queue.recent.find(r=>r.kind==='reports').target_user_id,USER);assert.equal(queue.recent.find(r=>r.kind==='bugs').owner_name,'나쁜이름');
assert.equal((await list('security','','pending')).length,1);await act('case',{id:id(74),kind:'security',status:'resolved'});assert.equal((await list('security','','pending')).length,0);
assert.equal((await q('select operator_queue() v'))[0].v.security,0);

// 공지, 개인 알림, 회수
await act('message',{audience:'all',title:'공지',body:'점검 안내'});for(const who of [USER,OTHER,GUEST])assert.equal((await inbox(who)).filter(m=>m.title==='공지').length,1);
const notice=(await list('messages','공지'))[0];await act('message_delete',{id:notice.id});assert.equal((await inbox(USER)).filter(m=>m.title==='공지').length,0);
await assert.rejects(act('message',{id:id(98),title:'a',body:'b'}),/찾을 수 없는 사용자/);await assert.rejects(act('message',{title:'a',body:'b'}),/받는 사람/);await assert.rejects(act('message',{audience:'all',title:' ',body:'b'}),/제목과 내용/);
const answer=(await list('messages','contacts 답'))[0];await assert.rejects(act('message_delete',{id:answer.id}),/직접 보낸 알림만/,'답변은 회수하지 않는다');

// 숨김, 해제, 영구 삭제
await as();
await q("insert into publications(id,user_id,source_type,source_id,title,body,meta,cover_path) values($1,$2,'community',gen_random_uuid(),'광고 글','사세요',$3,$4)",[id(10),USER,JSON.stringify({public_media:[{path:`${USER}/public/community/a.jpg`},{path:`${USER}/public/community/b.jpg`},{path:`${OTHER}/public/x.jpg`},{path:`${USER}/records/secret.jpg`},{path:`${USER}/public/../records/s.jpg`}]}),`${USER}/public/community/a.jpg`]);
await q("insert into publication_comments(id,publication_id,user_id,body) values($1,$2,$3,'댓글')",[id(11),id(10),OTHER]);
await as(OP);await act('hide',{id:id(10),kind:'publications'});assert.match((await newest(USER)).title,/글 숨김 안내/);
assert.equal((await list('posts','','hidden')).length,1);assert.equal((await list('posts','','visible')).length,0);assert.equal((await list('posts','나쁜이름'))[0].hidden_reason,'시험 이유');
await as(OTHER);assert.equal((await q('select 1 from publications where id=$1',[id(10)])).length,0);await as(OP);
await act('restore',{id:id(10),kind:'publications'});assert.match((await newest(USER)).title,/숨김 해제/);
await assert.rejects(q("select operator_content_delete_prepare('records',$1,'이유')",[id(10)]),/대상을 확인/,'비공개 기록은 삭제 대상이 될 수 없다');
await assert.rejects(q("select operator_content_delete_prepare(null,$1,'이유')",[id(10)]),/대상을 확인/);
let job=(await q("select operator_content_delete_prepare('publications',$1,'불법 광고') v",[id(10)]))[0].v;
assert.deepEqual(job.paths,[`${USER}/public/community/a.jpg`,`${USER}/public/community/b.jpg`],'글쓴이의 공개 사본만 지운다');
const finish=async(operation,ok)=>{await as();await db.exec('set role service_role');await q('select operator_content_delete_finish($1,$2)',[operation,ok]);await as(OP)};
await finish(job.operation,false);assert.equal((await list('posts','','hidden')).length,1,'실패해도 숨긴 채로 남는다');
job=(await q("select operator_content_delete_prepare('publications',$1,'불법 광고') v",[id(10)]))[0].v;await finish(job.operation,true);await finish(job.operation,true);
assert.equal((await list('posts')).length,0);assert.equal((await list('comments')).length,0);
let m=await newest(USER);assert.equal(m.title,'광장 글 삭제 안내');assert.match(m.body,/이유: 불법 광고/);assert.match(m.body,/잘못되었다고 생각하면/);
assert.equal((await inbox(USER)).filter(x=>x.title==='광장 글 삭제 안내').length,1);
await assert.rejects(q("select operator_content_delete_prepare('publications',$1,'이유')",[id(10)]),/찾을 수 없어요/);
await as();await q('update profiles set avatar_path=$1 where id=$2',[`${USER}/public/profile/p.jpg`,USER]);await as(OP);
job=(await q("select operator_content_delete_prepare('profile_photo',$1,'부적절한 사진') v",[USER]))[0].v;assert.equal(job.paths.length,1);await finish(job.operation,true);
assert.equal((await list('users',USER))[0].avatar_path,null);assert.equal((await newest(USER)).title,'프로필 사진 삭제 안내');

// 프로필 글자 초기화
await act('profile_reset',{id:USER,fields:['display_name','bio']});let user=(await list('users',USER))[0];
assert.match(user.display_name,/^사용자[0-9A-F]{4}$/);assert.equal(user.bio,'');assert.equal(user.lab_name,'공간');assert.match((await newest(USER)).body,/소개, 이름 항목/);
await assert.rejects(act('profile_reset',{id:USER,fields:['email']}),/항목을 선택/);await assert.rejects(act('profile_reset',{id:OP,fields:['bio']}),/운영자 계정/);

// 쉼터 순위
await as();await q('insert into shelter_weekly_best values($1,current_shelter_week_key(),3000,1),($2,current_shelter_week_key(),9000,1),($1,current_shelter_week_key()-7,8000,1)',[USER,OTHER]);
await q("insert into shelter_forge_best values($1,30,'검','나쁜 이름',100,1)",[USER]);await as(OP);
assert.deepEqual((await list('ranks')).map(r=>[r.board,r.rank]),[['weekly',1],['weekly',2],['forge',1]]);assert.equal((await list('ranks','','forge')).length,1);
await act('rank_remove',{id:USER,kind:'weekly'});assert.deepEqual((await list('ranks','','weekly')).map(r=>r.user_id),[OTHER]);assert.match((await newest(USER)).body,/1 to 25의 이번 주 기록/);
await as();assert.equal((await q('select 1 from shelter_weekly_best where user_id=$1',[USER])).length,1,'지난주 기록은 건드리지 않는다');await as(OP);
await act('rank_remove',{id:USER,kind:'forge'});await assert.rejects(act('rank_remove',{id:USER,kind:'forge'}),/찾을 수 없어요/);
assert.equal((await list('audit')).find(a=>a.action==='rank_remove'&&a.detail.kind==='weekly').detail.removed.best_ms,3000,'지운 기록은 이력에 남는다');

// 광장 제한과 해제
await act('restrict',{id:USER,until:new Date(Date.now()+7*864e5).toISOString()});m=await newest(USER);assert.match(m.body,/기간: \d{4}년 \d+월 \d+일 \d\d:\d\d까지/);assert.match(m.body,/잘못되었다고 생각하면/);
await as(USER);await assert.rejects(q("select add_community_post('글')"),/제한/);await as(OP);
await act('restrict',{id:USER,until:'2126-01-01'});assert.match((await newest(USER)).body,/기간: 해제할 때까지/);
await assert.rejects(act('restrict',{id:OP,until:'2126-01-01'}),/운영자 계정/);
await act('unrestrict',{id:USER});await assert.rejects(act('unrestrict',{id:USER}),/제한이 없는/);await as(USER);await q("select add_community_post('글')");await as(OP);

// 계정 정지와 해제
const prepare=async(target,action)=>(await q('select operator_account_prepare($1,$2,$3) v',[target,action,'시험 이유']))[0].v,done=async op=>{await as();await db.exec('set role service_role');await q('select operator_account_finish($1,true)',[op]);await as(OP)};
await done(await prepare(USER,'ban'));user=(await list('users',USER))[0];assert(new Date(user.blocked_until)>new Date());assert.equal((await list('restrictions'))[0].type,'account');
await as(USER);await assert.rejects(q('select check_operator_account_access()'),e=>e.code==='42501'&&e.hint==='account_blocked');await as(OP);
const lift=await prepare(USER,'unban');await done(lift);await done(lift);assert.equal((await list('restrictions')).length,0);
assert.equal((await inbox(USER)).filter(x=>x.title==='계정 이용 제한 해제 안내').length,1);await as(USER);await q('select check_operator_account_access()');await as(OP);
await assert.rejects(prepare(OP,'delete'),/운영자 계정/);

// 목록, 검색, 이력
for(const kind of ['dashboard','users','audit','restrictions','ranks','posts','comments','reports','bugs','contacts','legacy_bugs','security','ideas','errors','messages'])await list(kind);
assert.equal((await list('users','%')).length,0,'%는 글자로 찾는다');assert.equal((await list('users','','guest')).length,1);assert.equal((await list('users','','member')).length,3);
const board=await list('dashboard');assert.deepEqual([board.users,board.guests],[3,1]);
const history=(await q('select operator_user_history($1) v',[USER]))[0].v;for(const title of ['content_delete','profile_reset','rank_remove','restrict','account_ban','스팸 · 반복 홍보'])assert(history.some(h=>h.title===title),title);
console.log('operator powers: PASS (permissions, replies, recall, delete, profile, ranks, restriction, ban)');
