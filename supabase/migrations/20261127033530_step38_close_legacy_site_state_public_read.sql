-- 옛 1인 사이트(2026-09) 시절 방문자 공개 열람용 정책을 닫는다.
-- 현재 앱은 site_state를 본인 로그인 상태의 예전 데이터 이전에만 사용한다.
-- 본인용 select/insert/update/delete 정책과 데이터 행은 그대로 둔다.
-- 운영 적용: 2026-11-27 (anon select=false, 본인 정책 4개 유지, 행 1개 보존 확인)
drop policy if exists "Public can read site state" on public.site_state;
revoke select on table public.site_state from anon;
