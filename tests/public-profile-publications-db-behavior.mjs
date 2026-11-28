import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

// step39: 공개 프로필 글 목록 RPC와 광장 피드 숨김 필터를 최소 fixture로 검사한다.
const db=new PGlite();
const alice='a0000000-0000-0000-0000-000000000001';
const viewer='a0000000-0000-0000-0000-000000000002';
const carol='a0000000-0000-0000-0000-000000000003';
const xavier='a0000000-0000-0000-0000-000000000004';
const yuri='a0000000-0000-0000-0000-000000000005';
const bulk='a0000000-0000-0000-0000-000000000006';
const pub=n=>`b0000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
await db.exec(`
  create role anon; create role authenticated;
  create schema auth; create schema admin_private;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.user_id',true),'')::uuid $$;
  create table public.profiles(id uuid primary key,display_name text,lab_name text,slug text unique,avatar_path text,public_profile boolean not null default false);
  create table public.publications(id uuid primary key,user_id uuid,source_type text,source_id uuid,audience text,title text,body text,meta jsonb default '{}'::jsonb,cover_path text,published_at timestamptz);
  create table public.blocks(blocker_id uuid,blocked_id uuid);
  create table public.follows(follower_id uuid,following_id uuid);
  create table public.publication_likes(publication_id uuid,user_id uuid);
  create table public.publication_comments(id uuid primary key,publication_id uuid,user_id uuid,body text);
  create table admin_private.hidden_content(kind text,target_id uuid,reason text,created_at timestamptz default now(),primary key(kind,target_id));
  insert into public.profiles(id,display_name,slug,public_profile) values
    ('${alice}','앨리스','alice',true),('${viewer}','보는이','viewer',true),('${carol}','캐럴','carol',false),
    ('${xavier}','하비에르','xavier',true),('${yuri}','유리','yuri',true),('${bulk}','많이','bulk',true);
  insert into public.publications(id,user_id,source_type,audience,title,published_at) values
    ('${pub(1)}','${alice}','record','public','공개 기록','2026-11-01'),
    ('${pub(2)}','${alice}','diary','public','공개 일기','2026-11-02'),
    ('${pub(3)}','${alice}','community','public','숨긴 글','2026-11-03'),
    ('${pub(4)}','${alice}','forge','public','대장간 결과','2026-11-04'),
    ('${pub(5)}','${alice}','book','followers','팔로워 공개','2026-11-05'),
    ('${pub(6)}','${alice}','project','public','다른 종류','2026-11-06'),
    ('${pub(7)}','${alice}','book','public','공개 책','2026-11-07'),
    ('${pub(8)}','${carol}','record','public','비공개 프로필 글','2026-11-08'),
    ('${pub(9)}','${xavier}','record','public','나를 차단한 사람 글','2026-11-09'),
    ('${pub(10)}','${yuri}','record','public','내가 차단한 사람 글','2026-11-10');
  insert into public.publications(id,user_id,source_type,audience,title,published_at)
    select ('c0000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid,'${bulk}','record','public','글 '||g,'2026-10-01'::timestamptz+(g||' minutes')::interval
    from generate_series(1,130) g;
  insert into admin_private.hidden_content(kind,target_id,reason) values('publications','${pub(3)}','운영자 숨김');
  insert into public.blocks values('${xavier}','${viewer}'),('${viewer}','${yuri}');
`);
await db.exec(fs.readFileSync('supabase/migrations/20261128095038_step39_public_profile_publications.sql','utf8'));

const asUser=async uid=>db.exec(`reset role; select set_config('app.user_id','${uid||''}',false);`);
const profile=async(slug,limit)=>(await db.query(`select * from public.get_public_profile_publications($1${limit===undefined?'':',$2'})`,limit===undefined?[slug]:[slug,limit])).rows;
const titles=rows=>rows.map(x=>x.title);

// 공개 프로필·public·광장 종류만, 최신순. 숨김·forge·followers·project 제외.
await asUser(viewer);
let rows=await profile('alice');
assert.deepEqual(titles(rows),['공개 책','공개 일기','공개 기록']);
assert.deepEqual(Object.keys(rows[0]).sort(),['audience','body','cover_path','id','meta','published_at','source_type','title']);
assert.equal(rows.every(x=>x.audience==='public'),true);

// 비공개 프로필, 없는 slug는 빈 목록
assert.deepEqual(await profile('carol'),[]);
assert.deepEqual(await profile('nobody'),[]);

// 차단 양방향 제외(로그인 사용자 기준), 비로그인은 차단 관계 없음
assert.deepEqual(await profile('xavier'),[],'나를 차단한 사람의 글은 보이지 않아야 한다');
assert.deepEqual(await profile('yuri'),[],'내가 차단한 사람의 글은 보이지 않아야 한다');
await asUser(null);
assert.deepEqual(titles(await profile('xavier')),['나를 차단한 사람 글']);

// limit 경계: 기본 60, 0 이하는 1, 100 초과는 100, null은 60
assert.equal((await profile('bulk')).length,60);
assert.equal((await profile('bulk',0)).length,1);
assert.equal((await profile('bulk',-5)).length,1);
assert.equal((await profile('bulk',1000)).length,100);
assert.equal((await profile('bulk',null)).length,60);
assert.equal((await profile('bulk',1))[0].title,'글 130');

// anon 실행 가능, 피드는 여전히 authenticated만
await db.exec(`set role anon`);
assert.deepEqual(titles(await profile('alice')),['공개 책','공개 일기','공개 기록']);
await assert.rejects(db.query(`select * from public.get_publication_feed_v2()`),/permission denied/);
await db.exec(`reset role`);
const priv=(await db.query(`select
  has_function_privilege('anon','public.get_public_profile_publications(text,integer)','execute') pa,
  has_function_privilege('authenticated','public.get_public_profile_publications(text,integer)','execute') pu,
  has_function_privilege('anon','public.get_publication_feed_v2(text,text,integer)','execute') fa,
  has_function_privilege('authenticated','public.get_publication_feed_v2(text,text,integer)','execute') fu`)).rows[0];
assert.deepEqual(priv,{pa:true,pu:true,fa:false,fu:true});

// 광장 피드: 숨긴 글 제외(전체·카테고리), 차단 양방향 제외, forge는 전체에서 빠지고 카테고리에서만
await asUser(viewer);
const feed=async(mode='discover',category='all',limit=100)=>(await db.query(`select * from public.get_publication_feed_v2($1,$2,$3)`,[mode,category,limit])).rows;
rows=await feed();
assert.equal(rows.some(x=>x.id===pub(3)),false,'숨긴 글은 광장에 보이지 않아야 한다');
assert.equal(rows.some(x=>x.id===pub(1)),true);
assert.equal(rows.some(x=>x.id===pub(9)||x.id===pub(10)),false,'차단 관계 글은 광장에 보이지 않아야 한다');
assert.equal(rows.some(x=>x.id===pub(4)),false);
assert.equal(rows.some(x=>x.id===pub(8)),false);
assert.deepEqual(await feed('discover','community'),[]);
assert.deepEqual(titles(await feed('discover','forge')),['대장간 결과']);
await db.exec(`delete from admin_private.hidden_content where target_id='${pub(3)}'`);
assert.deepEqual(titles(await feed('discover','community')),['숨긴 글'],'숨김 해제 후에는 다시 보여야 한다');

// 프로필 목록도 숨김 해제 후 다시 보인다
assert.deepEqual(titles(await profile('alice')),['공개 책','숨긴 글','공개 일기','공개 기록']);

await db.close();
console.log('public profile publications DB behavior PASS');
