import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

// step41: 공유 글의 공개 데이터에서 기분·태그·날짜·분류·사진 파일 이름을 뺀다.
const db=new PGlite();
await db.exec(`
  create role anon; create role authenticated; create schema admin_private;
  create table public.publications(id int primary key,source_type text,title text,body text,meta jsonb,cover_path text,published_at timestamptz default '2026-12-01',updated_at timestamptz default '2026-12-01');
  create function admin_private.guard() returns trigger language plpgsql as $$ begin if tg_op='UPDATE' and new.title='숨김' then raise exception '운영자가 숨긴 내용은 수정할 수 없습니다.'; end if; return new; end $$;
  create trigger operator_community_guard before insert or update on public.publications for each row execute function admin_private.guard();
  insert into public.publications(id,source_type,title,body,meta,cover_path) values
    (1,'diary','일기','본문','{"mood":"평온","tags":["비밀"],"entry_date":"2026-12-01","category":"일상","public_media":[{"path":"a/1.webp","name":"집주소.webp"},"a/2.webp"]}','a/1.webp'),
    (2,'book','책','','{"tags":["평점:5","저자:이하나"],"entry_date":"2026-12-01","category":"독서"}',null),
    (3,'book','책2','','{"author":"김","tags":["저자:다른"],"public_media":[]}',null),
    (4,'record','숨김','','{"mood":"x","tags":[]}',null),
    (5,'forge','검','','{"forge_event":"showcase","sword_level":7}',null),
    (6,'community','','자유글','{}',null);
`);
const sql=fs.readFileSync('supabase/migrations/20261230120000_step41_square_private_meta.sql','utf8');
await db.exec(sql);
const rows=async()=>Object.fromEntries((await db.query('select * from public.publications order by id')).rows.map(row=>[row.id,row]));
let r=await rows();
assert.deepEqual(r[1].meta,{public_media:[{path:'a/1.webp',name:'공유 사진 1'},{path:'a/2.webp',name:'공유 사진 2'}]});
assert.deepEqual(r[2].meta,{author:'이하나'});assert.deepEqual(r[3].meta,{author:'김',public_media:[]});assert.deepEqual(r[4].meta,{});
assert.deepEqual(r[5].meta,{forge_event:'showcase',sword_level:7});assert.deepEqual(r[6].meta,{});
assert.equal(r[1].title+r[1].body+r[1].cover_path,'일기본문a/1.webp');assert.equal(new Date(r[1].published_at).toISOString(),new Date(r[6].published_at).toISOString(),'순서가 바뀌지 않는다');
// 다시 실행해도 같고, 옛 앱이 보내는 값도 저장되지 않으며, 숨김 보호는 다시 켜져 있다.
await db.exec(sql);assert.deepEqual((await rows())[1].meta,r[1].meta);
await db.exec(`insert into public.publications(id,source_type,meta) values(7,'diary','{"mood":"y","tags":["t"],"entry_date":"2026-12-02"}'),(8,'record',null)`);r=await rows();
assert.deepEqual(r[7].meta,{});assert.deepEqual(r[8].meta,{});
await assert.rejects(db.exec("update public.publications set body='x' where id=4"),/숨긴 내용/);
await db.close();console.log('square-private-meta-db-behavior: PASS');
