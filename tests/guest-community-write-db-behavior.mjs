import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

// step40: guests (anonymous sign-in) cannot write 광장 posts, comments, 앱 개선 posts or 문의/버그 tickets.
const db=new PGlite();
const member='a0000000-0000-0000-0000-000000000001',guest='a0000000-0000-0000-0000-000000000002';
await db.exec(`
  create role anon; create role authenticated;
  create schema auth; create schema admin_private;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('app.jwt',true),''),'{}')::jsonb $$;
  create table public.publications(id uuid primary key default gen_random_uuid(),user_id uuid,title text,body text);
  create table public.publication_comments(id uuid primary key default gen_random_uuid(),publication_id uuid,user_id uuid,body text);
  create table public.feature_requests(id uuid primary key default gen_random_uuid(),user_id uuid,title text);
  create table public.support_tickets(id uuid primary key default gen_random_uuid(),user_id uuid,title text,category text default 'bug');
  create table public.publication_likes(publication_id uuid,user_id uuid);
  create table public.records(id uuid primary key default gen_random_uuid(),user_id uuid,body text);
  -- A security-definer RPC like share_record_to_square bypasses RLS but must still be stopped.
  create function public.share_like_rpc(p_title text) returns uuid language sql security definer as $$ insert into public.publications(user_id,title) values(nullif(current_setting('app.uid',true),'')::uuid,p_title) returning id $$;
`);
// Rows a guest made before step40 (they may still delete them).
await db.exec(`insert into public.publications(id,user_id,title) values('b0000000-0000-0000-0000-000000000001','${guest}','예전 게스트 글')`);
await db.exec(fs.readFileSync('supabase/migrations/20261128130209_step40_block_guest_community_writes.sql','utf8'));

const as=async(uid,anonymous)=>db.exec(`select set_config('app.uid','${uid||''}',false),set_config('app.jwt','${uid?JSON.stringify({sub:uid,role:'authenticated',is_anonymous:anonymous}):''}',false)`);
const blocked=async(sql,label)=>assert.rejects(db.exec(sql),e=>/게스트 체험에서는 광장 글·댓글과 문의를 쓸 수 없습니다/.test(e.message)&&e.code==='42501',label);

await as(guest,true);
await blocked(`insert into public.publications(user_id,title) values('${guest}','스팸')`,'guest post');
await blocked(`select public.share_like_rpc('스팸')`,'guest post through a definer RPC');
await blocked(`update public.publications set title='바꿈' where user_id='${guest}'`,'guest edits an old public post');
await blocked(`insert into public.publication_comments(publication_id,user_id,body) values('b0000000-0000-0000-0000-000000000001','${guest}','스팸')`,'guest comment');
await blocked(`insert into public.feature_requests(user_id,title) values('${guest}','스팸')`,'guest 앱 개선 post');
await blocked(`insert into public.support_tickets(user_id,title,category) values('${guest}','스팸','contact')`,'guest 운영자 문의');
await blocked(`insert into public.support_tickets(user_id,title) values('${guest}','스팸')`,'guest 버그 제보');
// Still allowed for guests: private records, likes, deleting their own old post.
await db.exec(`insert into public.records(user_id,body) values('${guest}','개인 기록')`);
await db.exec(`insert into public.publication_likes values('b0000000-0000-0000-0000-000000000001','${guest}')`);
await db.exec(`delete from public.publications where user_id='${guest}'`);
assert.equal((await db.query(`select count(*)::int n from public.publications where user_id='${guest}'`)).rows[0].n,0,'guest can remove own old post');

// Members, a guest who linked an account (is_anonymous false) and server-side work (no JWT) are unaffected.
for(const [uid,anonymous] of [[member,false],[guest,false],[null,false]]){
  await as(uid,anonymous);const who=uid||member;
  await db.exec(`insert into public.publications(user_id,title) values('${who}','글')`);
  await db.exec(`select public.share_like_rpc('공유')`);
  await db.exec(`update public.publications set title='수정' where user_id='${who}'`);
  await db.exec(`insert into public.publication_comments(user_id,body) values('${who}','댓글')`);
  await db.exec(`insert into public.feature_requests(user_id,title) values('${who}','제안')`);
  await db.exec(`insert into public.support_tickets(user_id,title,category) values('${who}','문의','contact')`);
}
await db.exec(`reset role`);
const priv=(await db.query(`select has_function_privilege('authenticated','admin_private.reject_guest_write()','execute') a, has_function_privilege('anon','admin_private.reject_guest_write()','execute') b`)).rows[0];
assert.deepEqual(priv,{a:false,b:false},'trigger function is not callable as an RPC');
const triggers=(await db.query(`select c.relname, t.tgname from pg_trigger t join pg_class c on c.oid=t.tgrelid where t.tgname='guest_write_guard' order by 1`)).rows.map(r=>r.relname);
assert.deepEqual(triggers,['feature_requests','publication_comments','publications','support_tickets']);

await db.close();
// The app shows the server's Korean guard message (42501) instead of a generic failure toast.
const app=fs.readFileSync('js/app.js','utf8');
assert.ok(app.includes("else if(e?.cause?.code==='42501'&&/[가-힣]/.test(e?.cause?.message||'')){syncUI('연결됨');toast(e.cause.message,null,"),'guard message reaches the user');
console.log('guest community write DB behavior PASS');
