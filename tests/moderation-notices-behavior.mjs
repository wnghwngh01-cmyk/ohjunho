// step45: 운영 조치 알림을 로컬 DB(PGlite)로 확인한다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite(),q=async(sql,args=[])=>(await db.query(sql,args)).rows;
const id=n=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
await db.exec(`
  create role anon;create role authenticated;create schema auth;create schema admin_private;
  create table auth.users(id uuid primary key);
  create table publications(id uuid,user_id uuid);create table publication_comments(id uuid,user_id uuid);create table feature_requests(id uuid,user_id uuid);
  create table content_reports(id uuid,reporter_id uuid);
  create table operator_messages(recipient_id uuid,title text check(length(title) between 1 and 160),body text check(length(body) between 1 and 5000));
  create table admin_private.audit(action text,target text,reason text,detail jsonb,created_at timestamptz default now());
  create table admin_private.case_states(kind text,target_id uuid,status text,primary key(kind,target_id));
  create table admin_private.account_blocks(user_id uuid,until_at timestamptz);
`);
const file=fs.readdirSync('supabase/migrations').find(name=>name.endsWith('_step45_moderation_notices.sql'));
await db.exec(fs.readFileSync(`supabase/migrations/${file}`,'utf8'));
await q('insert into auth.users values($1),($2)',[id(1),id(2)]);
await q('insert into publications values($1,$2)',[id(11),id(1)]);await q('insert into publication_comments values($1,$2)',[id(12),id(2)]);
const last=async()=>(await q('select * from operator_messages')).at(-1),count=async()=>(await q('select 1 from operator_messages')).length;
const audit=(action,target,kind)=>q('insert into admin_private.audit(action,target,reason,detail) values($1,$2,$3,$4)',[action,target,'광고 글',JSON.stringify({kind})]);

await audit('hide',id(11),'publications');let m=await last();
assert.equal(m.recipient_id,id(1));assert.match(m.title,/글 숨김 안내/);assert.match(m.body,/이유: 광고 글/);assert.match(m.body,/잘못되었다고 생각하면/);
await audit('hide',id(12),'publication_comments');m=await last();assert.equal(m.recipient_id,id(2));assert.match(m.title,/댓글 숨김 안내/);
await audit('restore',id(11),'publications');m=await last();assert.match(m.title,/숨김 해제/);assert.doesNotMatch(m.body,/잘못되었다고/);
await audit('account_ban',id(1));assert.match((await last()).body,/7일 동안/);
await audit('account_permanent_ban',id(1));assert.match((await last()).body,/영구 제한/);
let before=await count();await audit('hide',id(99),'publications');await audit('case',id(1),'bugs');await audit('account_unban',id(1));await audit('reply',id(1));
assert.equal(await count(),before,'다른 운영 작업에는 알림을 만들지 않는다');

await q("insert into operator_messages values($1,'광장 이용 제한 안내','이유')",[id(1)]);assert.match((await last()).body,/잘못되었다고 생각하면/);
await q("insert into operator_messages values($1,'공지','내용')",[id(1)]);assert.equal((await last()).body,'내용');

await q('insert into content_reports values($1,$2)',[id(21),id(2)]);before=await count();
await q("insert into admin_private.case_states values('reports',$1,'reviewing')",[id(21)]);assert.equal(await count(),before);
await q("update admin_private.case_states set status='resolved'");m=await last();assert.equal(m.recipient_id,id(2));assert.match(m.body,/필요한 조치/);
await q("update admin_private.case_states set status='resolved'");assert.equal(await count(),before+1,'같은 상태를 다시 저장해도 한 번만 알린다');
await q("insert into admin_private.case_states values('bugs',$1,'resolved')",[id(21)]);assert.equal(await count(),before+1);

assert.doesNotMatch((await q('select admin_private.appeal_text() v'))[0].v,/\d+일/,'공개된 약관에 없는 기한을 약속하지 않는다');
console.log('moderation notices: ok');
