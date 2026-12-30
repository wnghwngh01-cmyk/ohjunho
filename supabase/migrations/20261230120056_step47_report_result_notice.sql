-- step47: 신고에 답변하며 처리하면 신고한 사람에게 알림이 두 개 가던 문제를 고친다.
-- 2026-12-30 사용자 승인 후 운영 DB에 적용했다.
-- 답변 자체가 처리 결과 안내이므로, 답변 직후 상태가 바뀐 경우에는 자동 안내를 보내지 않는다.

begin;

create or replace function admin_private.notify_reporter()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if new.kind <> 'reports' or new.status not in ('resolved', 'dismissed') then return new; end if;
  if tg_op = 'UPDATE' and old.status = new.status then return new; end if;
  if exists (select 1 from admin_private.case_replies where kind = 'reports' and case_id = new.target_id and created_at > now() - interval '1 minute') then return new; end if;
  select reporter_id into v_user from public.content_reports where id = new.target_id;
  if v_user is null then return new; end if;
  insert into public.operator_messages(recipient_id, title, body)
  values (v_user, '신고 처리 결과 안내',
    case when new.status = 'resolved' then '신고하신 내용을 확인하고 필요한 조치를 했어요.' else '신고하신 내용을 확인했지만 이용약관을 어긴 내용은 찾지 못했어요.' end
    || E'\n결과에 이의가 있으면 앱의 문의하기로 알려 주세요.');
  return new;
end $$;

commit;
