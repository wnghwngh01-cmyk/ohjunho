-- step44: 민감정보 저장 동의를 기록한다 (개인정보 보호법 23조, 2026-12-30 시안 확정).
-- 2026-12-30 사용자 승인 후 운영 DB에 적용했다.
-- sensitive_consent: null은 아직 묻지 않음, true는 동의, false는 동의하지 않았거나 거둠.
-- 프로필은 본인만 읽고 고칠 수 있고(profiles_select_self, profiles_update_self) 내보내기에도 그대로 들어간다.

begin;

alter table public.profiles
  add column if not exists sensitive_consent boolean,
  add column if not exists sensitive_consent_at timestamptz;

-- 고른 시각은 기기 시계가 아니라 서버가 적는다.
create or replace function public.stamp_sensitive_consent()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.sensitive_consent_at := case when new.sensitive_consent is null then null else now() end;
  elsif new.sensitive_consent is distinct from old.sensitive_consent then
    new.sensitive_consent_at := case when new.sensitive_consent is null then null else now() end;
  else
    new.sensitive_consent_at := old.sensitive_consent_at;
  end if;
  return new;
end $$;
revoke all on function public.stamp_sensitive_consent() from public, anon, authenticated;
create trigger stamp_sensitive_consent before insert or update of sensitive_consent, sensitive_consent_at on public.profiles
for each row execute function public.stamp_sensitive_consent();

commit;
