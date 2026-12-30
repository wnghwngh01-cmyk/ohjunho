-- step43: 보관 기간이 지난 정보를 매일 자동으로 지운다 (2026-12-30 사용자 결정).
--   오류 기록 90일 / 문의·보안 제보·신고는 처리하고 1년 / 안 쓰는 게스트 계정은 마지막 이용 90일
-- 2026-12-30 사용자 승인 후 cleanup-guests Edge Function을 배포하고 운영 DB에 적용했다.
-- 처리하지 않은 문의·신고는 지우지 않는다. 단, 보낸 사람이 계정을 삭제했으면 접수일부터 1년 뒤 지운다.

begin;

-- 운영 이력에 문의·신고 원문이 통째로 복사되던 것을 막는다. 누가 언제 무엇을 했는지는 그대로 남는다.
create function admin_private.audit_without_copy()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.action = 'case' and new.detail ? 'result' then
    new.detail := jsonb_set(new.detail, '{result}', '{"ok":true}'::jsonb);
  end if;
  return new;
end $$;
revoke all on function admin_private.audit_without_copy() from public, anon, authenticated;
create trigger audit_without_copy before insert on admin_private.audit
for each row execute function admin_private.audit_without_copy();
update admin_private.audit set detail = jsonb_set(detail, '{result}', '{"ok":true}'::jsonb)
where action = 'case' and detail ? 'result';

create function admin_private.purge_expired_records(p_now timestamptz default now())
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  year_ago timestamptz := p_now - interval '1 year';
  v_errors integer; v_tickets integer; v_security integer; v_reports integer; v_orphans integer;
  v_ids uuid[];
begin
  delete from public.client_error_logs where created_at < p_now - interval '90 days';
  get diagnostics v_errors = row_count;

  -- 문의와 버그 제보
  select coalesce(array_agg(t.id), '{}') into v_ids
  from public.support_tickets t
  left join admin_private.case_states s on s.target_id = t.id and s.kind in ('bugs', 'contacts')
  where (s.status in ('resolved', 'dismissed') and s.updated_at < year_ago)
     or (t.user_id is null and coalesce(s.status, 'open') not in ('resolved', 'dismissed') and t.created_at < year_ago);
  perform admin_private.purge_case(array['bugs', 'contacts'], v_ids);
  delete from public.support_tickets where id = any (v_ids);
  get diagnostics v_tickets = row_count;

  -- 보안 제보
  select coalesce(array_agg(s.target_id), '{}') into v_ids
  from admin_private.case_states s
  where s.kind = 'security' and s.status in ('resolved', 'dismissed') and s.updated_at < year_ago;
  perform admin_private.purge_case(array['security'], v_ids);
  delete from public.security_reports where id = any (v_ids);
  get diagnostics v_security = row_count;

  -- 신고와 신고 당시 사본
  select coalesce(array_agg(s.target_id), '{}') into v_ids
  from admin_private.case_states s
  where s.kind = 'reports' and s.status in ('resolved', 'dismissed') and s.updated_at < year_ago;
  perform admin_private.purge_case(array['reports'], v_ids);
  delete from public.content_reports where id = any (v_ids);
  get diagnostics v_reports = row_count;

  -- 신고자가 계정을 삭제해 원래 신고가 없어졌고 처리도 끝나지 않은 사본
  select coalesce(array_agg(p.report_id), '{}') into v_ids
  from admin_private.report_snapshots p
  left join admin_private.case_states s on s.kind = 'reports' and s.target_id = p.report_id
  where p.created_at < year_ago
    and coalesce(s.status, 'open') not in ('resolved', 'dismissed')
    and not exists (select 1 from public.content_reports r where r.id = p.report_id);
  perform admin_private.purge_case(array['reports'], v_ids);
  v_orphans := cardinality(v_ids);

  -- 보안 제보자가 계정을 삭제하면 제보도 함께 지워진다. 남은 답변과 처리 상태를 정리한다.
  select coalesce(array_agg(distinct x.id), '{}') into v_ids from (
    select r.case_id as id from admin_private.case_replies r where r.kind = 'security' and r.created_at < year_ago
    union select s.target_id from admin_private.case_states s where s.kind = 'security' and s.updated_at < year_ago
  ) x where not exists (select 1 from public.security_reports t where t.id = x.id);
  perform admin_private.purge_case(array['security'], v_ids);

  return jsonb_build_object('errors', v_errors, 'tickets', v_tickets, 'security', v_security, 'reports', v_reports, 'orphan_reports', v_orphans);
end $$;

-- 한 건에 딸린 답변, 알림함 답변 사본, 신고 당시 사본, 처리 상태를 지운다.
create function admin_private.purge_case(p_kinds text[], p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.operator_messages m using admin_private.case_replies r
  where m.id = r.message_id and r.kind = any (p_kinds) and r.case_id = any (p_ids);
  delete from admin_private.case_replies where kind = any (p_kinds) and case_id = any (p_ids);
  if 'reports' = any (p_kinds) then
    delete from admin_private.report_snapshots where report_id = any (p_ids);
  end if;
  delete from admin_private.case_states where kind = any (p_kinds) and target_id = any (p_ids);
end $$;
revoke all on function admin_private.purge_expired_records(timestamptz), admin_private.purge_case(text[], uuid[]) from public, anon, authenticated;

-- 90일 동안 쓰지 않은 게스트. 앱을 열면 로그인 세션이 갱신되므로 그 시각을 마지막 이용으로 본다.
-- 이미 쓰고 있던 게스트에게 알릴 시간을 두려고 2027-01-30(한국 시각) 전에는 아무도 고르지 않는다.
-- 비밀값은 DB가 스스로 만들어 Vault에 보관한다. 저장소, 예약 작업 문장, 대화 어디에도 적지 않는다.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cleanup_guests_token', 'cron이 cleanup-guests를 부를 때 쓰는 값');

create function public.expired_guest_ids(p_token text, p_limit integer default 50, p_now timestamptz default now())
returns setof uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if p_token is null or not exists (select 1 from vault.decrypted_secrets v where v.name = 'cleanup_guests_token' and v.decrypted_secret = p_token) then
    raise exception '허용되지 않은 요청입니다.' using errcode = '42501';
  end if;
  return query
  select u.id from auth.users u
  where u.is_anonymous
    and p_now >= timestamptz '2027-01-30 00:00:00+09'
    and greatest(
      u.created_at,
      coalesce(u.last_sign_in_at, u.created_at),
      coalesce((select max(greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC')) from auth.sessions s where s.user_id = u.id), u.created_at)
    ) < p_now - interval '90 days'
  order by u.created_at
  limit least(greatest(p_limit, 1), 100);
end $$;
revoke all on function public.expired_guest_ids(text, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.expired_guest_ids(text, integer, timestamptz) to service_role;

create extension if not exists pg_net;
-- 매일 새벽 3시 30분, 3시 40분(한국 시각)
select cron.schedule('haru-purge-expired-records', '30 18 * * *', 'select admin_private.purge_expired_records();');
select cron.schedule('haru-cleanup-guests', '40 18 * * *', $cron$select net.http_post(url := 'https://kplhezgrxuiuswsbhpdw.supabase.co/functions/v1/cleanup-guests', body := '{}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-cleanup-token', (select decrypted_secret from vault.decrypted_secrets where name = 'cleanup_guests_token')), timeout_milliseconds := 60000);$cron$);

commit;
