-- step40: 게스트(익명 로그인)의 광장 글·댓글·앱 개선 글·문의 작성 차단
--
-- 이유: "게스트로 체험하기"는 Supabase 익명 로그인(signInAnonymously)을 쓴다. 익명 사용자도 authenticated 역할이라
--   지금까지 서버에는 게스트를 구분하는 조건이 없었고, 게스트를 계속 새로 만들면 광장 글·댓글·운영자 문의를
--   제한 없이 올릴 수 있었다(2026-11-28 확인: 익명 사용자 48명, 30일 내 20명).
-- 방식: 행 트리거로 막는다. 광장 공유·자유글·댓글은 security definer RPC(share_record_to_square, add_community_post,
--   add_publication_comment, publish_forge_*)를 거쳐 RLS를 우회하므로 정책만으로는 막히지 않는다. 트리거는 RPC와
--   직접 쓰기 모두에 걸린다. 판단 기준은 호출한 세션의 JWT(is_anonymous)라서 운영자·서비스 작업은 영향이 없다.
-- 범위: publications·publication_comments·feature_requests의 작성·수정, support_tickets(운영자 문의·버그 제보)의 작성.
--   게스트가 이미 쓴 글의 삭제(공유 취소)와 좋아요·팔로우·차단·신고, 개인 기록은 그대로 둔다.
--   회원가입으로 계정을 연결하면 새 JWT의 is_anonymous가 false가 되어 바로 쓸 수 있다.
--
-- 운영 적용: 2026-11-28 (apply_migration, 원격 버전 20261128130209). 트리거 4개 확인, 거부 함수 anon·authenticated 실행 권한 없음,
--   되돌리는 시험으로 게스트 문의·앱 개선 글 거부(42501, 안내 문구), 회원·JWT 없는 작업 허용, 남은 시험 행 0건 확인.

create or replace function admin_private.reject_guest_write()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then
    raise exception '게스트 체험에서는 광장 글·댓글과 문의를 쓸 수 없습니다. 회원가입 후 이용해 주세요.' using errcode = '42501';
  end if;
  return new;
end
$$;

revoke all on function admin_private.reject_guest_write() from public, anon, authenticated;

drop trigger if exists guest_write_guard on public.publications;
create trigger guest_write_guard before insert or update on public.publications
  for each row execute function admin_private.reject_guest_write();

drop trigger if exists guest_write_guard on public.publication_comments;
create trigger guest_write_guard before insert or update on public.publication_comments
  for each row execute function admin_private.reject_guest_write();

drop trigger if exists guest_write_guard on public.feature_requests;
create trigger guest_write_guard before insert or update on public.feature_requests
  for each row execute function admin_private.reject_guest_write();

drop trigger if exists guest_write_guard on public.support_tickets;
create trigger guest_write_guard before insert on public.support_tickets
  for each row execute function admin_private.reject_guest_write();
