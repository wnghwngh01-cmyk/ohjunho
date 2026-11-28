-- step39: 공개 프로필 글 목록 RPC 신설 + 광장 피드 숨김 필터 복구
--
-- 이유 1) js/public.js는 공개 프로필 화면에서 public.get_public_profile_publications(p_slug,p_limit)를
--   부르지만, 이 함수는 운영 DB와 현재 저장소 어디에도 없다(2026-09 옛 work/project/supabase/schema.sql에만
--   있었음). 그래서 공개 프로필의 글 목록은 항상 '공개 작업을 불러오지 못했습니다.'로 실패했다.
--   새 함수는 공개 프로필(public_profile=true)의 audience='public' 글만, 광장과 같은 종류
--   (record/diary/book/community, forge 제외)로 돌려준다. 운영자가 숨긴 글과 차단 관계(양방향)는 뺀다.
--   비로그인(anon) 방문자도 공개 프로필 링크를 열 수 있어야 하므로 anon에도 실행 권한을 준다.
--
-- 이유 2) step13이 피드 함수에 운영자 숨김(admin_private.hidden_content) 필터를 씌웠으나,
--   step29(20261104120000_step29_shelter_forge.sql)가 public.get_publication_feed_v2를 drop 후
--   숨김 필터 없이 다시 만들었다. 함수 소유자가 RLS를 우회하는 postgres라 step15의 restrictive 정책도
--   적용되지 않아, 숨긴 광장 글이 다시 보이게 되었다.
--   아래 정의는 2026-11-27 운영 DB에서 pg_get_functiondef로 읽은 정의(= step29와 동일)에
--   숨김 조건 한 줄만 더한 것이다. 시그니처·반환 형식·권한(authenticated만 실행)은 그대로 유지한다.
--
-- 운영 적용: 2026-11-28 (apply_migration, begin/commit 제외 동일 본문. 새 함수 anon·authenticated 실행, 피드 authenticated만,
--   숨김 1건이 피드·프로필에 나오지 않음, 공개 키 익명 호출 200 / 익명 피드 호출 401 확인)

begin;

create or replace function public.get_public_profile_publications(p_slug text, p_limit integer default 60)
returns table(id uuid, source_type text, audience text, title text, body text, meta jsonb, cover_path text, published_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id,p.source_type,p.audience,p.title,p.body,p.meta,p.cover_path,p.published_at
  from public.publications p join public.profiles pr on pr.id=p.user_id
  where pr.slug=p_slug
    and pr.public_profile=true
    and p.audience='public'
    and p.source_type in ('record','diary','book','community')
    and not exists(select 1 from admin_private.hidden_content h where h.kind='publications' and h.target_id=p.id)
    and not exists(select 1 from public.blocks b where (b.blocker_id=auth.uid() and b.blocked_id=p.user_id) or (b.blocker_id=p.user_id and b.blocked_id=auth.uid()))
  order by p.published_at desc
  limit least(greatest(coalesce(p_limit,60),1),100)
$$;

revoke all on function public.get_public_profile_publications(text,integer) from public, anon, authenticated;
grant execute on function public.get_public_profile_publications(text,integer) to anon, authenticated;

create or replace function public.get_publication_feed_v2(p_mode text default 'discover', p_category text default 'all', p_limit integer default 50)
returns table(id uuid, user_id uuid, source_type text, source_id uuid, audience text, title text, body text, meta jsonb, cover_path text, published_at timestamptz, display_name text, lab_name text, slug text, avatar_path text, following_author boolean, liked_by_me boolean, like_count bigint, comment_count bigint)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id,p.user_id,p.source_type,p.source_id,p.audience,p.title,p.body,p.meta,p.cover_path,p.published_at,
    coalesce(pr.display_name,'사용자'),coalesce(pr.lab_name,'하루를 담다'),pr.slug,pr.avatar_path,
    exists(select 1 from public.follows f where f.follower_id=auth.uid() and f.following_id=p.user_id),
    exists(select 1 from public.publication_likes l where l.publication_id=p.id and l.user_id=auth.uid()),
    (select count(*) from public.publication_likes l where l.publication_id=p.id),
    (select count(*) from public.publication_comments c where c.publication_id=p.id)
  from public.publications p join public.profiles pr on pr.id=p.user_id
  where pr.public_profile=true and p.source_type in ('record','diary','book','community','forge')
    and ((p_category='all' and p.source_type<>'forge') or p.source_type=p_category)
    and (p.audience='public' or p.user_id=auth.uid())
    and not exists(select 1 from admin_private.hidden_content h where h.kind='publications' and h.target_id=p.id)
    and not exists(select 1 from public.blocks b where (b.blocker_id=auth.uid() and b.blocked_id=p.user_id) or (b.blocker_id=p.user_id and b.blocked_id=auth.uid()))
    and (p_mode<>'following' or (p.user_id<>auth.uid() and exists(select 1 from public.follows f where f.follower_id=auth.uid() and f.following_id=p.user_id)))
  order by p.published_at desc limit least(greatest(coalesce(p_limit,50),1),100)
$$;

revoke all on function public.get_publication_feed_v2(text,text,integer) from public, anon;
grant execute on function public.get_publication_feed_v2(text,text,integer) to authenticated;

commit;
