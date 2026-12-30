// step43: 보관 기간이 지난 것만 지우고 나머지는 남기는지 로컬 DB(PGlite)와 가짜 저장소로 확인한다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const q=async(sql,args=[])=>(await db.query(sql,args)).rows;
const id=n=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
await db.exec(`
  create role anon;create role authenticated;create role service_role;create schema auth;create schema admin_private;create schema cron;create schema net;create schema vault;create schema extensions;
  create table auth.users(id uuid primary key,is_anonymous boolean default false,created_at timestamptz,last_sign_in_at timestamptz);
  create table auth.sessions(user_id uuid,created_at timestamptz,updated_at timestamptz,refreshed_at timestamp);
  create table cron.job(name text,schedule text,command text);
  create function cron.schedule(a text,b text,c text) returns bigint language sql as $$insert into cron.job values(a,b,c) returning 1::bigint$$;
  create table vault.decrypted_secrets(name text,decrypted_secret text,description text);
  create function vault.create_secret(a text,b text,c text) returns uuid language sql as $$insert into vault.decrypted_secrets values(b,a,c) returning gen_random_uuid()$$;
  create function extensions.gen_random_bytes(n int) returns bytea language sql as $$select decode(md5(random()::text)||md5(random()::text),'hex')$$;
  create table client_error_logs(id bigint,created_at timestamptz);
  create table support_tickets(id uuid,user_id uuid,created_at timestamptz);
  create table security_reports(id uuid,user_id uuid,created_at timestamptz);
  create table content_reports(id uuid,created_at timestamptz);
  create table operator_messages(id uuid,title text);
  create table admin_private.case_states(kind text,target_id uuid,status text,updated_at timestamptz);
  create table admin_private.case_replies(kind text,case_id uuid,message_id uuid,created_at timestamptz);
  create table admin_private.report_snapshots(report_id uuid,created_at timestamptz);
  create table admin_private.audit(action text,target text,detail jsonb);
  insert into admin_private.audit values('case','x','{"kind":"bugs","request_id":"r1","result":{"title":"옛 문의","body":"본문"}}'),('reply','y','{"reply_id":"1"}');
`);
const file=fs.readdirSync('supabase/migrations').find(name=>name.endsWith('_step43_retention_cleanup.sql'));
const sql=fs.readFileSync(`supabase/migrations/${file}`,'utf8');
await db.exec(sql.replace('create extension if not exists pg_net;',''));

// 운영 이력: 원문 사본만 빠지고 기록은 남는다
await q(`insert into admin_private.audit values('case','z','{"kind":"bugs","request_id":"r2","result":{"body":"새 본문"}}'),('restrict','w','{"result":{"ok":true},"kind":null}')`);
const audit=await q('select action,detail from admin_private.audit');
assert.equal(audit.length,4);assert.ok(!JSON.stringify(audit).includes('본문'),'운영 이력에 문의 원문이 남으면 안 된다');
assert.deepEqual(audit.filter(x=>x.action==='case').map(x=>x.detail.request_id).sort(),['r1','r2']);

const now='2028-03-01T00:00:00Z',ago=days=>new Date(Date.parse(now)-days*864e5).toISOString();
await q('insert into client_error_logs values(1,$1),(2,$2)',[ago(91),ago(89)]);
// 번호: [테이블, 종류, 접수(일 전), 상태, 처리(일 전), 보낸 사람 있음, 지워져야 함]
const cases=[
  [1,'support_tickets','contacts',800,'resolved',370,true,true],
  [2,'support_tickets','bugs',800,'dismissed',360,true,false],
  [3,'support_tickets','contacts',800,'open',800,true,false],
  [4,'support_tickets','bugs',800,null,0,true,false],
  [5,'support_tickets','bugs',370,null,0,false,true],
  [6,'support_tickets','bugs',360,null,0,false,false],
  [7,'support_tickets','contacts',800,'resolved',10,false,false],
  [11,'content_reports','reports',800,'resolved',370,true,true],
  [12,'content_reports','reports',800,'reviewing',800,true,false],
  [13,'content_reports','reports',800,'resolved',300,true,false],
  [14,null,'reports',370,null,0,false,true],
  [15,null,'reports',360,null,0,false,false],
  [16,null,'reports',800,'resolved',300,false,false],
  [17,null,'reports',800,'resolved',370,false,true],
  [21,'security_reports','security',800,'resolved',370,true,true],
  [22,'security_reports','security',800,'open',800,true,false],
  [23,null,'security',800,'open',370,false,true]
];
for(const [n,table,kind,received,status,handled,hasUser] of cases){
  if(table==='content_reports')await q('insert into content_reports values($1,$2)',[id(n),ago(received)]);
  else if(table)await q(`insert into ${table} values($1,$2,$3)`,[id(n),hasUser?id(900):null,ago(received)]);
  if(kind==='reports')await q('insert into admin_private.report_snapshots values($1,$2)',[id(n),ago(received)]);
  if(status)await q('insert into admin_private.case_states values($1,$2,$3,$4)',[kind,id(n),status,ago(handled)]);
  await q('insert into operator_messages values($1,$2)',[id(n+500),'제보 답변']);
  await q('insert into admin_private.case_replies values($1,$2,$3,$4)',[kind,id(n),id(n+500),ago(received)]);
}
await q("insert into operator_messages values($1,'직접 보낸 안내')",[id(999)]);
await q("insert into admin_private.case_states values('ideas',$1,'resolved',$2)",[id(1),ago(900)]);

const result=(await q('select admin_private.purge_expired_records($1) v',[now]))[0].v;
assert.deepEqual(result,{errors:1,tickets:2,security:1,reports:1,orphan_reports:1});
assert.deepEqual((await q('select id::int from client_error_logs')).map(x=>x.id),[2]);
const left=async(sql)=>(await q(sql)).map(x=>Number(x.v.slice(-12))).sort((a,b)=>a-b);
const keep=filter=>cases.filter(c=>!c[7]&&filter(c)).map(c=>c[0]);
assert.deepEqual(await left('select id::text v from support_tickets'),keep(c=>c[1]==='support_tickets'));
assert.deepEqual(await left('select id::text v from content_reports'),keep(c=>c[1]==='content_reports'));
assert.deepEqual(await left('select id::text v from security_reports'),keep(c=>c[1]==='security_reports'));
assert.deepEqual(await left('select report_id::text v from admin_private.report_snapshots'),keep(c=>c[2]==='reports'));
assert.deepEqual(await left('select case_id::text v from admin_private.case_replies'),keep(()=>true));
assert.deepEqual(await left("select target_id::text v from admin_private.case_states where kind<>'ideas'"),keep(c=>c[4]));
assert.deepEqual(await left('select id::text v from operator_messages'),[...keep(()=>true).map(n=>n+500),999]);
assert.equal((await q("select 1 from admin_private.case_states where kind='ideas'")).length,1,'개선 제안은 건드리지 않는다');
assert.deepEqual((await q('select admin_private.purge_expired_records($1) v',[now]))[0].v,{errors:0,tickets:0,security:0,reports:0,orphan_reports:0});

// 게스트
const guests=[
  // [번호, 게스트, 가입, 마지막 로그인, 세션 갱신, 지워져야 함]
  [31,true,200,200,null,true],[32,true,200,200,89,false],[33,true,200,200,91,true],[34,true,200,50,null,false],
  [35,true,89,null,null,false],[36,false,900,900,900,false],[37,true,91,null,null,true]
];
for(const [n,anon,made,login,session] of guests){
  await q('insert into auth.users values($1,$2,$3,$4)',[id(n),anon,ago(made),login===null?null:ago(login)]);
  if(session!==null)await q('insert into auth.sessions values($1,$2,$2,$3)',[id(n),ago(made),ago(session).slice(0,19)]);
}
const token=(await q('select decrypted_secret v from vault.decrypted_secrets'))[0].v;assert.equal(token.length,64);
const expired=(await q('select expired_guest_ids($2,50,$1) v',[now,token])).map(x=>x.v).sort();
assert.deepEqual(expired,guests.filter(g=>g[5]).map(g=>id(g[0])));
assert.equal((await q('select expired_guest_ids($2,50,$1) v',['2027-01-29T14:59:59Z',token])).length,0,'알림 기간에는 지우지 않는다');
assert.equal((await q('select expired_guest_ids($2,1,$1) v',[now,token])).length,1);

for(const wrong of [null,'',token.slice(1),'x'])await assert.rejects(q('select expired_guest_ids($1)',[wrong]),/허용되지 않은/);
for(const role of ['anon','authenticated']){
  await db.exec(`set role ${role}`);
  await assert.rejects(q('select expired_guest_ids($1)',[token]),/permission denied/);
  await assert.rejects(q('select admin_private.purge_expired_records()'),/permission denied/);
  await db.exec('reset role');
}
await db.exec('grant usage on schema public to service_role;set role service_role');await q('select expired_guest_ids($1)',[token]);await db.exec('reset role');
const jobs=await q('select name,command from cron.job order by name');
assert.deepEqual(jobs.map(x=>x.name),['haru-cleanup-guests','haru-purge-expired-records']);
assert.ok(jobs.every(x=>!x.command.includes(token))&&jobs[0].command.includes('vault.decrypted_secrets'),'예약 작업 문장에 비밀값을 적으면 안 된다');
await db.close();

// Edge Function: 파일을 먼저 지우고, 실패하면 그 계정은 남긴다
const source=stripTypeScriptTypes(fs.readFileSync('supabase/functions/cleanup-guests/index.ts','utf8')).replace(/^import .*createClient.*$/m,'const createClient=globalThis.fakeClient;');
const log=[];let fileError=false,denied=false;const call=(extra={})=>new Request('https://x/',{method:'POST',body:'{"id":"someone"}',headers:{'x-cleanup-token':'t'},...extra});
globalThis.Deno={env:{get:name=>name}};
globalThis.fakeClient=()=>({
  rpc:async(name,args)=>{log.push(name);assert.equal(args.p_token,'t');return denied?{data:null,error:{code:'42501'}}:{data:['g1','g2'],error:null}},
  storage:{from:bucket=>({
    list:async folder=>({data:folder==='g1'&&bucket==='lab-private'?[{name:'diary',id:null}]:folder==='g1/diary'?[{name:'a.jpg',id:'1'}]:[],error:null}),
    remove:async paths=>{log.push(`remove ${bucket} ${paths}`);return{error:fileError?new Error('x'):null}}
  })},
  auth:{admin:{deleteUser:async user=>{log.push(`delete ${user}`);return{error:null}}}}
});
const handler=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
const quiet=async run=>{const old=[console.log,console.error];console.log=console.error=()=>{};try{return await run()}finally{[console.log,console.error]=old}};
let response=await quiet(()=>handler.fetch(call()));
assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true});
assert.deepEqual(log,['expired_guest_ids','remove lab-private g1/diary/a.jpg','delete g1','delete g2']);
log.length=0;fileError=true;
response=await quiet(()=>handler.fetch(call()));
assert.equal(response.status,500);assert.ok(!log.includes('delete g1')&&log.includes('delete g2'));
assert.equal((await handler.fetch(new Request('https://x/'))).status,405);
log.length=0;assert.equal((await handler.fetch(call({headers:{}}))).status,401);assert.equal(log.length,0,'비밀값이 없으면 DB도 부르지 않는다');
denied=true;assert.equal((await handler.fetch(call())).status,401);assert.deepEqual(log,['expired_guest_ids']);
console.log('retention cleanup behavior: PASS');
