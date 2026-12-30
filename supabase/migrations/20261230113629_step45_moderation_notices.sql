-- step45: 운영 조치를 당사자에게 알린다.
-- 2026-12-30 운영 DB에 적용했다.
--   정보통신망법 44조의2 2항(조치한 사실을 신청인과 글쓴이에게 알림)
-- 이의 제기 기한과 답변 기한은 지금 공개된 약관에 없어 적지 않는다. 새 약관을 게시할 때 appeal_text()만 바꾼다.

begin;

create function admin_private.appeal_text() returns text language sql immutable set search_path = '' as $$
  select E'\n\n이 조치가 잘못되었다고 생각하면 앱의 문의하기나 이용약관에 적힌 이메일로 알려 주세요.'
$$;

-- 글·댓글·제안을 숨기거나 되돌렸을 때 글쓴이에게, 계정을 정지했을 때 그 회원에게 알린다.
create function admin_private.notify_moderation()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_kind text := new.detail->>'kind';
  v_label text := case v_kind when 'publication_comments' then '댓글' when 'feature_requests' then '제안' else '글' end;
  v_user uuid;
begin
  if new.action in ('hide', 'restore') then
    if v_kind = 'publications' then select user_id into v_user from public.publications where id = new.target::uuid;
    elsif v_kind = 'publication_comments' then select user_id into v_user from public.publication_comments where id = new.target::uuid;
    elsif v_kind = 'feature_requests' then select user_id into v_user from public.feature_requests where id = new.target::uuid;
    end if;
    if v_user is null then return new; end if;
    if new.action = 'hide' then
      insert into public.operator_messages(recipient_id, title, body)
      values (v_user, '광장 ' || v_label || ' 숨김 안내', '광장에 올린 ' || v_label || '을 다른 사람이 볼 수 없게 했어요.' || E'\n이유: ' || new.reason || admin_private.appeal_text());
    else
      insert into public.operator_messages(recipient_id, title, body)
      values (v_user, '광장 ' || v_label || ' 숨김 해제 안내', '숨겼던 ' || v_label || '을 다시 볼 수 있게 했어요.' || E'\n이유: ' || new.reason);
    end if;
  elsif new.action in ('account_ban', 'account_permanent_ban') then
    insert into public.operator_messages(recipient_id, title, body)
    values (new.target::uuid, '계정 이용 제한 안내',
      case when new.action = 'account_ban' then '7일 동안 계정을 이용할 수 없어요.' else '계정 이용을 영구 제한했어요.' end || E'\n이유: ' || new.reason || admin_private.appeal_text());
  end if;
  return new;
end $$;
create trigger notify_moderation after insert on admin_private.audit
for each row execute function admin_private.notify_moderation();

-- 광장 이용 제한 안내에는 이유와 기한만 있었다. 이의를 제기하는 방법을 덧붙인다.
create function admin_private.add_appeal_text()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.body := new.body || admin_private.appeal_text();
  return new;
end $$;
create trigger add_appeal_text before insert on public.operator_messages
for each row when (new.title = '광장 이용 제한 안내') execute function admin_private.add_appeal_text();

-- 신고 처리를 마치면 신고한 사람에게 알린다. 상대가 받은 조치의 내용은 적지 않는다.
create function admin_private.notify_reporter()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if new.kind <> 'reports' or new.status not in ('resolved', 'dismissed') then return new; end if;
  if tg_op = 'UPDATE' and old.status = new.status then return new; end if;
  select reporter_id into v_user from public.content_reports where id = new.target_id;
  if v_user is null then return new; end if;
  insert into public.operator_messages(recipient_id, title, body)
  values (v_user, '신고 처리 결과 안내',
    case when new.status = 'resolved' then '신고하신 내용을 확인하고 필요한 조치를 했어요.' else '신고하신 내용을 확인했지만 이용약관을 어긴 내용은 찾지 못했어요.' end
    || E'\n결과에 이의가 있으면 앱의 문의하기로 알려 주세요.');
  return new;
end $$;
create trigger notify_reporter after insert or update on admin_private.case_states
for each row execute function admin_private.notify_reporter();

revoke all on function admin_private.appeal_text(), admin_private.notify_moderation(), admin_private.add_appeal_text(),
  admin_private.notify_reporter() from public, anon, authenticated;

commit;
