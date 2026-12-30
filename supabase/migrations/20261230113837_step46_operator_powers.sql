-- step46: 운영실에 빠져 있던 권한을 채우고, 답변이 사용자 알림함에 닿게 한다.
-- 2026-12-30 운영 DB에 적용했다.
-- 비공개 기록·일기·독서록·가계부·사진을 읽는 기능은 넣지 않는다.

begin;

-- 1. 답변이 어떤 접수에 대한 것인지 알림에 남긴다. 앱은 이 값으로 해당 내역을 연다.
alter table public.operator_messages add column case_kind text, add column case_id uuid;
update public.operator_messages m set case_kind = r.kind, case_id = r.case_id from admin_private.case_replies r where r.message_id = m.id;

create function admin_private.reason_label(p_code text) returns text language sql immutable set search_path = '' as $$
  select case p_code when 'spam' then '스팸 · 반복 홍보' when 'harassment' then '괴롭힘 · 공격' when 'hate' then '혐오 · 차별' when 'sexual' then '성적 콘텐츠'
    when 'violence' then '폭력 · 위협' when 'privacy' then '개인정보 침해' when 'copyright' then '저작권 · 권리 침해' when 'illegal' then '불법 행위' when 'other' then '기타' else p_code end
$$;

create or replace function public.operator_reply(p_kind text, p_id uuid, p_body text, p_request uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare item jsonb; recipient uuid; source text; label text; mid uuid; prior uuid; title text;
begin
  perform admin_private.require_operator();
  if p_request is null or length(trim(coalesce(p_body, ''))) not between 1 and 4000 then raise exception '답변을 1~4000자로 입력해 주세요.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request::text, 0));
  select id into prior from admin_private.case_replies where request_id = p_request;
  if found then return jsonb_build_object('id', prior); end if;
  source := case p_kind when 'bugs' then 'support_tickets' when 'contacts' then 'support_tickets' when 'legacy_bugs' then 'feature_requests' when 'reports' then 'content_reports' when 'security' then 'security_reports' when 'ideas' then 'feature_requests' end;
  label := case p_kind when 'contacts' then '문의' when 'reports' then '신고' when 'security' then '보안 제보' when 'ideas' then '제안' else '버그 제보' end;
  if source is null then raise exception '답변할 수 없는 항목이에요.'; end if;
  execute format('select to_jsonb(t) from public.%I t where id=$1', source) into item using p_id;
  if item is null then raise exception '접수된 내용을 찾을 수 없어요.'; end if;
  recipient := coalesce(item->>'user_id', item->>'reporter_id')::uuid;
  if recipient is null or not exists (select 1 from auth.users where id = recipient) then raise exception '탈퇴한 사용자에게는 답변을 보낼 수 없어요.'; end if;
  title := coalesce(item->>'title', admin_private.reason_label(item->>'reason'), '접수한 내용');
  insert into public.operator_messages(recipient_id, title, body, case_kind, case_id)
  values (recipient, left(label || ' 답변 · ' || title, 160), trim(p_body), p_kind, p_id) returning id into mid;
  insert into admin_private.case_replies(kind, case_id, recipient_id, actor, body, case_title, request_id, message_id)
  values (p_kind, p_id, recipient, auth.uid(), trim(p_body), title, p_request, mid) returning id into prior;
  insert into admin_private.audit(actor, action, target, reason, detail)
  values (auth.uid(), 'reply', recipient::text, label || ' 답변', jsonb_build_object('kind', p_kind, 'case_id', p_id, 'reply_id', prior));
  return jsonb_build_object('id', prior);
end $$;

-- 2. 정지된 계정: 앱이 다른 오류와 구별할 수 있게 hint를 붙인다.
create or replace function public.check_operator_account_access()
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is not null and exists (select 1 from admin_private.account_blocks where user_id = auth.uid() and until_at > now()) then
    raise exception '이용이 제한된 계정이에요.' using errcode = '42501', hint = 'account_blocked';
  end if;
end $$;

-- 정지를 풀면 그 회원에게 알린다. (정지 안내는 step45가 보낸다.)
create or replace function public.operator_account_finish(p_operation bigint, p_ok boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare row admin_private.audit;
begin
  select * into row from admin_private.audit where id = p_operation for update;
  if not found or row.action not in ('account_ban', 'account_permanent_ban', 'account_unban', 'account_delete') then raise exception '작업을 찾을 수 없어요.'; end if;
  if p_ok and row.action = 'account_unban' then
    delete from admin_private.account_blocks where user_id = row.target::uuid;
    if row.detail->>'status' <> 'completed' then
      insert into public.operator_messages(recipient_id, title, body) values (row.target::uuid, '계정 이용 제한 해제 안내', '계정을 다시 이용할 수 있어요.' || E'\n이유: ' || row.reason);
    end if;
  end if;
  update admin_private.audit set detail = jsonb_build_object('status', case when p_ok then 'completed' else 'failed_retry_required' end) where id = p_operation;
end $$;

-- 3. 영구 삭제. 공개 사진 파일은 서버 함수(operator-account)만 지울 수 있어 준비와 마무리로 나눈다.
-- 준비하는 순간 광장에서 숨기므로, 중간에 실패해도 다시 공개되지 않는다.
create function public.operator_content_delete_prepare(p_kind text, p_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare item jsonb; owner uuid; paths jsonb; operation bigint;
begin
  perform admin_private.require_operator();
  if p_kind is null or p_id is null or p_kind not in ('publications', 'publication_comments', 'feature_requests', 'profile_photo') then raise exception '삭제할 대상을 확인해 주세요.'; end if;
  if length(trim(coalesce(p_reason, ''))) not between 2 and 2000 then raise exception '이유를 2~2000자로 입력해 주세요.'; end if;
  if p_kind = 'profile_photo' then select jsonb_build_object('user_id', id, 'cover_path', avatar_path) into item from public.profiles where id = p_id and avatar_path is not null;
  else execute format('select to_jsonb(t) from public.%I t where id=$1', p_kind) into item using p_id; end if;
  if item is null then raise exception '이미 삭제됐거나 찾을 수 없어요.'; end if;
  owner := (item->>'user_id')::uuid;
  -- 글쓴이 폴더의 공개 사본만 지운다. 비공개 원본 경로는 여기 들어오지 않는다.
  select coalesce(jsonb_agg(distinct path), '[]') into paths from (
    select item->>'cover_path' as path
    union all
    select coalesce(m->>'path', m->>'storage_path') from jsonb_array_elements(case when jsonb_typeof(item->'meta'->'public_media') = 'array' then item->'meta'->'public_media' else '[]'::jsonb end) m
  ) x where path like owner::text || '/public/%' and path not like '%..%';
  if p_kind <> 'profile_photo' then
    insert into admin_private.hidden_content(kind, target_id, reason) values (p_kind, p_id, trim(p_reason)) on conflict (kind, target_id) do update set reason = excluded.reason;
  end if;
  insert into admin_private.audit(actor, action, target, reason, detail)
  values (auth.uid(), 'content_delete', p_id::text, trim(p_reason), jsonb_build_object('kind', p_kind, 'owner', owner, 'files', jsonb_array_length(paths), 'status', 'started')) returning id into operation;
  return jsonb_build_object('operation', operation, 'paths', paths);
end $$;

create function public.operator_content_delete_finish(p_operation bigint, p_ok boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare row admin_private.audit; v_kind text; v_owner uuid; v_label text;
begin
  select * into row from admin_private.audit where id = p_operation for update;
  if not found or row.action <> 'content_delete' then raise exception '작업을 찾을 수 없어요.'; end if;
  if row.detail->>'status' = 'completed' then return; end if;
  v_kind := row.detail->>'kind'; v_owner := (row.detail->>'owner')::uuid;
  if p_ok then
    if v_kind = 'profile_photo' then update public.profiles set avatar_path = null where id = row.target::uuid;
    else
      execute format('delete from public.%I where id=$1', v_kind) using row.target::uuid;
      delete from admin_private.hidden_content where kind = v_kind and target_id = row.target::uuid;
    end if;
    v_label := case v_kind when 'publications' then '글' when 'publication_comments' then '댓글' when 'feature_requests' then '제안' else '프로필 사진' end;
    if exists (select 1 from auth.users where id = v_owner) then
      insert into public.operator_messages(recipient_id, title, body)
      values (v_owner, case when v_kind = 'profile_photo' then '프로필 사진 삭제 안내' else '광장 ' || v_label || ' 삭제 안내' end,
        v_label || case when v_kind in ('publications', 'publication_comments', 'feature_requests') then '을 삭제했어요.' else '을 삭제했어요. 다른 사진을 등록할 수 있어요.' end
        || case when v_kind = 'publications' then ' 기록·일기·독서록의 원본은 그대로 있어요.' else '' end || E'\n이유: ' || row.reason || admin_private.appeal_text());
    end if;
  end if;
  update admin_private.audit set detail = detail || jsonb_build_object('status', case when p_ok then 'completed' else 'failed_retry_required' end) where id = p_operation;
end $$;

-- 4. 운영 조치: 알림 회수, 프로필 초기화, 쉼터 순위 삭제를 더하고 제한 안내의 날짜를 한국 시간으로 적는다.
create or replace function public.operator_action(p_action text, p_payload jsonb, p_request uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare target uuid; v_kind text; v_source text; why text; until_time timestamptz; result jsonb; prior jsonb; extra jsonb := '{}'; v_fields text[]; v_text text;
begin
  perform admin_private.require_operator();
  if p_request is null then raise exception '요청 ID가 필요해요.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request::text, 0));
  select detail->'result' into prior from admin_private.audit where detail->>'request_id' = p_request::text and actor = auth.uid();
  if found then return prior; end if;
  why := trim(coalesce(p_payload->>'reason', ''));
  if length(why) not between 2 and 2000 then raise exception '이유를 2~2000자로 입력해 주세요.'; end if;
  target := nullif(p_payload->>'id', '')::uuid; v_kind := p_payload->>'kind';

  if p_action in ('hide', 'restore') then
    if v_kind is null or v_kind not in ('publications', 'publication_comments', 'feature_requests') or target is null then raise exception '대상을 확인해 주세요.'; end if;
    execute format('select to_jsonb(t) from public.%I t where id=$1', v_kind) into result using target;
    if result is null then raise exception '이미 삭제됐거나 찾을 수 없어요.'; end if;
    if p_action = 'hide' then insert into admin_private.hidden_content(kind, target_id, reason) values (v_kind, target, why) on conflict (kind, target_id) do update set reason = excluded.reason;
    else delete from admin_private.hidden_content where hidden_content.kind = v_kind and target_id = target; end if;
  elsif p_action = 'case' then
    v_source := case v_kind when 'reports' then 'content_reports' when 'bugs' then 'support_tickets' when 'contacts' then 'support_tickets' when 'security' then 'security_reports' when 'legacy_bugs' then 'feature_requests' when 'ideas' then 'feature_requests' end;
    if v_source is null or target is null then raise exception '대상을 확인해 주세요.'; end if;
    execute format('select to_jsonb(t) from public.%I t where id=$1', v_source) into result using target;
    if result is null then raise exception '접수된 내용을 찾을 수 없어요.'; end if;
    insert into admin_private.case_states(kind, target_id, status, note) values (v_kind, target, p_payload->>'status', why) on conflict (kind, target_id) do update set status = excluded.status, note = excluded.note, updated_at = now();
    extra := jsonb_build_object('status', p_payload->>'status');
  elsif p_action in ('restrict', 'unrestrict') then
    if target is null or exists (select 1 from admin_private.operators where user_id = target) then raise exception '운영자 계정은 제한할 수 없어요.'; end if;
    if p_action = 'restrict' then
      until_time := (p_payload->>'until')::timestamptz;
      if until_time is null or until_time <= now() then raise exception '제한 기간을 확인해 주세요.'; end if;
      insert into admin_private.restrictions(user_id, until_at, reason) values (target, until_time, why) on conflict (user_id) do update set until_at = excluded.until_at, reason = excluded.reason, updated_at = now();
      v_text := '광장에 글과 댓글을 올릴 수 없어요. 개인 기록은 그대로 이용할 수 있어요.' || E'\n기간: ' ||
        case when until_time > now() + interval '20 years' then '해제할 때까지' else to_char(until_time at time zone 'Asia/Seoul', 'YYYY"년" FMMM"월" FMDD"일" HH24:MI') || '까지' end || E'\n이유: ' || why;
      extra := jsonb_build_object('until', until_time);
    else
      delete from admin_private.restrictions where user_id = target;
      if not found then raise exception '광장 이용 제한이 없는 사용자예요.'; end if;
      v_text := '광장을 다시 이용할 수 있어요.' || E'\n이유: ' || why;
    end if;
    insert into operator_messages(recipient_id, title, body) values (target, case when p_action = 'restrict' then '광장 이용 제한 안내' else '광장 이용 제한 해제 안내' end, v_text);
  elsif p_action = 'message' then
    if target is null and coalesce(p_payload->>'audience', '') <> 'all' then raise exception '받는 사람을 확인해 주세요.'; end if;
    if target is not null and not exists (select 1 from auth.users where id = target) then raise exception '탈퇴했거나 찾을 수 없는 사용자예요.'; end if;
    if length(trim(coalesce(p_payload->>'title', ''))) not between 1 and 160 or length(trim(coalesce(p_payload->>'body', ''))) not between 1 and 5000 then raise exception '제목과 내용을 입력해 주세요.'; end if;
    insert into operator_messages(recipient_id, title, body) values (target, trim(p_payload->>'title'), trim(p_payload->>'body')) returning jsonb_build_object('id', id) into result;
  elsif p_action = 'message_delete' then
    -- 잘못 보낸 공지와 안내만 회수한다. 답변과 이용 제한 안내는 당사자의 권리와 관련돼 회수하지 않는다.
    select jsonb_build_object('recipient', recipient_id, 'title', title) into extra from operator_messages m where id = target and case_kind is null
      and exists (select 1 from admin_private.audit a where a.action = 'message' and a.detail->'result'->>'id' = m.id::text);
    if extra is null then raise exception '직접 보낸 알림만 회수할 수 있어요.'; end if;
    delete from operator_messages where id = target;
  elsif p_action = 'profile_reset' then
    if target is null or exists (select 1 from admin_private.operators where user_id = target) then raise exception '운영자 계정은 변경할 수 없어요.'; end if;
    select array_agg(distinct f) into v_fields from jsonb_array_elements_text(coalesce(p_payload->'fields', '[]')) f where f in ('display_name', 'lab_name', 'bio');
    if v_fields is null then raise exception '초기화할 항목을 선택해 주세요.'; end if;
    update public.profiles set
      display_name = case when 'display_name' = any(v_fields) then '사용자' || upper(right(replace(id::text, '-', ''), 4)) else display_name end,
      lab_name = case when 'lab_name' = any(v_fields) then '하루를 담다' else lab_name end,
      bio = case when 'bio' = any(v_fields) then '' else bio end where id = target;
    if not found then raise exception '프로필을 찾을 수 없어요.'; end if;
    select string_agg(case f when 'display_name' then '이름' when 'lab_name' then '공간 이름' else '소개' end, ', ' order by f) into v_text from unnest(v_fields) f;
    insert into operator_messages(recipient_id, title, body) values (target, '프로필 초기화 안내', '프로필의 ' || v_text || ' 항목을 초기화했어요. 설정에서 다시 입력할 수 있어요.' || E'\n이유: ' || why || admin_private.appeal_text());
    extra := jsonb_build_object('fields', to_jsonb(v_fields));
  elsif p_action = 'rank_remove' then
    -- 1 to 25는 이번 주 기록, 검 강화하기는 명예의 전당 기록. 지운 값은 이력에 남겨 잘못 지웠을 때 되살릴 수 있게 한다.
    if v_kind = 'weekly' then delete from public.shelter_weekly_best b where user_id = target and week_key = public.current_shelter_week_key(now()) returning to_jsonb(b) into result;
    elsif v_kind = 'forge' then delete from public.shelter_forge_best b where user_id = target returning to_jsonb(b) into result; end if;
    if result is null then raise exception '순위 기록을 찾을 수 없어요.'; end if;
    extra := jsonb_build_object('removed', result);
    insert into operator_messages(recipient_id, title, body) values (target, '쉼터 순위 기록 삭제 안내',
      case v_kind when 'weekly' then '1 to 25의 이번 주 기록을' else '검 강화하기의 순위 기록을' end || ' 순위에서 삭제했어요.' || E'\n이유: ' || why || admin_private.appeal_text());
  else raise exception '지원하지 않는 작업이에요.';
  end if;

  insert into admin_private.audit(actor, action, target, reason, detail) values (auth.uid(), p_action, coalesce(target::text, v_kind, 'all'), why,
    extra || jsonb_build_object('request_id', p_request, 'kind', v_kind, 'result', case when p_action = 'message' then result else '{"ok":true}'::jsonb end));
  return jsonb_build_object('ok', true);
end $$;

-- 5. 목록: 글쓴이 이름, 게스트·계정 정지 상태, 쉼터 순위를 함께 준다.
create or replace function public.operator_list(p_kind text, p_search text default '', p_status text default '', p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare result jsonb; source text; statement text; owner_column text; q text := left(trim(coalesce(p_search, '')), 200); off integer := greatest(coalesce(p_offset, 0), 0); pat text;
begin
  perform admin_private.require_operator();
  -- 검색어의 %와 _는 글자 그대로 찾는다.
  pat := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  if p_kind = 'dashboard' then
    return jsonb_build_object('users', (select count(*) from auth.users where coalesce(is_anonymous, false) = false), 'guests', (select count(*) from auth.users where is_anonymous),
      'posts', (select count(*) from publications), 'comments', (select count(*) from publication_comments), 'hidden', (select count(*) from admin_private.hidden_content),
      'restrictions', (select count(*) from admin_private.restrictions where until_at > now()), 'blocks', (select count(*) from admin_private.account_blocks b join auth.users u on u.id = b.user_id where until_at > now()),
      'errors', (select count(*) from client_error_logs where created_at > now() - interval '1 day'));
  elsif p_kind = 'users' then
    select coalesce(jsonb_agg(to_jsonb(x)), '[]') into result from (
      select u.id, coalesce(p.display_name, '사용자') as display_name, p.lab_name, p.bio, p.slug, p.public_profile, p.avatar_path, u.email, coalesce(u.is_anonymous, false) as guest, u.created_at, u.banned_until,
        b.until_at as blocked_until, b.reason as blocked_reason, r.until_at as restricted_until, r.reason,
        exists (select 1 from admin_private.operators o where o.user_id = u.id) as operator,
        (select count(*) from publications where user_id = u.id) as post_count, (select count(*) from publication_comments where user_id = u.id) as comment_count,
        (select count(*) from content_reports where target_user_id = u.id) as report_count
      from auth.users u left join profiles p on p.id = u.id left join admin_private.restrictions r on r.user_id = u.id left join admin_private.account_blocks b on b.user_id = u.id
      where (q = '' or u.id::text = q or p.display_name ilike pat or u.email ilike pat)
        and (coalesce(p_status, '') = '' or (p_status = 'member' and not coalesce(u.is_anonymous, false)) or (p_status = 'guest' and u.is_anonymous))
      order by u.created_at desc, u.id limit 51 offset off
    ) x;
  elsif p_kind = 'audit' then
    select coalesce(jsonb_agg(to_jsonb(x)), '[]') into result from (
      select a.*, p.display_name as target_name from admin_private.audit a left join profiles p on p.id::text = a.target
      where q = '' or a.target ilike pat or a.reason ilike pat or p.display_name ilike pat order by a.id desc limit 51 offset off) x;
  elsif p_kind = 'restrictions' then
    select coalesce(jsonb_agg(to_jsonb(x)), '[]') into result from (
      select y.*, p.display_name, y.until_at > now() as active from (
        select 'square' as type, user_id, until_at, reason, updated_at from admin_private.restrictions
        union all
        select 'account', b.user_id, b.until_at, b.reason, (select max(a.created_at) from admin_private.audit a where a.target = b.user_id::text and a.action in ('account_ban', 'account_permanent_ban', 'account_delete'))
        from admin_private.account_blocks b join auth.users u on u.id = b.user_id
      ) y left join profiles p on p.id = y.user_id
      where q = '' or y.user_id::text = q or p.display_name ilike pat order by (y.until_at > now()) desc, y.updated_at desc nulls last, y.user_id, y.type limit 51 offset off) x;
  elsif p_kind = 'ranks' then
    select coalesce(jsonb_agg(to_jsonb(x)), '[]') into result from (
      select y.*, p.display_name from (
        select 'weekly' as board, user_id, row_number() over (order by best_ms, updated_at, user_id)::int as rank, best_ms as score, null::text as sword, play_count, updated_at from shelter_weekly_best where week_key = public.current_shelter_week_key(now())
        union all
        select 'forge', user_id, row_number() over (order by appraisal desc, sword_level desc, registered_at)::int, appraisal, '+' || sword_level || ' ' || coalesce(custom_name, sword_name), hammer_count, registered_at from shelter_forge_best
      ) y left join profiles p on p.id = y.user_id
      where (q = '' or y.user_id::text = q or p.display_name ilike pat or y.sword ilike pat) and (coalesce(p_status, '') = '' or y.board = p_status)
      order by y.board desc, y.rank limit 51 offset off) x;
  else
    source := case p_kind when 'posts' then 'publications' when 'comments' then 'publication_comments' when 'reports' then 'content_reports' when 'bugs' then 'support_tickets' when 'contacts' then 'support_tickets' when 'legacy_bugs' then 'feature_requests' when 'security' then 'security_reports' when 'ideas' then 'feature_requests' when 'errors' then 'client_error_logs' when 'messages' then 'operator_messages' end;
    if source is null then raise exception '목록을 찾을 수 없어요.'; end if;
    owner_column := case p_kind when 'reports' then 'reporter_id' when 'messages' then 'recipient_id' else 'user_id' end;
    statement := format('select coalesce(jsonb_agg(row), ''[]''::jsonb) from (select to_jsonb(t) || jsonb_build_object(''case_status'', coalesce(s.status, ''open''), ''operator_note'', s.note, ''hidden'', h.target_id is not null, ''hidden_reason'', h.reason, ''owner_name'', p.display_name) as row from public.%I t left join admin_private.case_states s on s.kind = $1 and s.target_id::text = t.id::text left join admin_private.hidden_content h on h.kind = $2 and h.target_id::text = t.id::text left join public.profiles p on p.id = t.%I where ($3 = '''' or to_jsonb(t)::text ilike $4 or p.display_name ilike $4)', source, owner_column);
    if p_kind in ('posts', 'comments') then statement := statement || ' and ($5 = '''' or ($5 = ''hidden'') = (h.target_id is not null))';
    elsif p_kind in ('reports', 'bugs', 'contacts', 'legacy_bugs', 'security', 'ideas') then statement := statement || ' and ($5 = '''' or ($5 = ''pending'' and coalesce(s.status, ''open'') not in (''resolved'', ''dismissed'')) or coalesce(s.status, ''open'') = $5)';
    else statement := statement || ' and $5 is not null'; end if;
    if p_kind = 'bugs' then statement := statement || ' and t.category = ''bug'''; end if;
    if p_kind = 'contacts' then statement := statement || ' and t.category = ''contact'''; end if;
    if p_kind = 'legacy_bugs' then statement := statement || ' and t.title like ''[버그]%'''; end if;
    if p_kind = 'ideas' then statement := statement || ' and t.title not like ''[버그]%'''; end if;
    statement := statement || ' order by t.created_at desc, t.id desc limit 51 offset $6) r';
    execute statement into result using p_kind, source, q, pat, coalesce(p_status, ''), off;
  end if;
  return result;
end $$;

-- 6. 처리할 일: 보안 제보와 개선 제안도 센다. 보안 제보는 그동안 목록에 들어가야만 보였다.
create or replace function public.operator_queue()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare result jsonb;
begin
  perform admin_private.require_operator();
  with cases as (
    select case when category = 'contact' then 'contacts' else 'bugs' end as kind, id, user_id, title, body, created_at from support_tickets
    union all select case when title like '[버그]%' then 'legacy_bugs' else 'ideas' end, id, user_id, title, body, created_at from feature_requests
    union all select 'security', id, user_id, title, body, created_at from security_reports
    union all select 'reports', id, reporter_id, reason, details, created_at from content_reports
  ), pending as (
    select c.*, coalesce(s.status, 'open') as case_status, s.note as operator_note, p.display_name as owner_name from cases c
    left join admin_private.case_states s on s.kind = c.kind and s.target_id = c.id left join profiles p on p.id = c.user_id
    where coalesce(s.status, 'open') not in ('resolved', 'dismissed')
  ) select jsonb_build_object(
    'bugs', (select count(*) from pending where kind in ('bugs', 'legacy_bugs')), 'contacts', (select count(*) from pending where kind = 'contacts'),
    'reports', (select count(*) from pending where kind = 'reports'), 'ideas', (select count(*) from pending where kind = 'ideas'), 'security', (select count(*) from pending where kind = 'security'),
    'recent', coalesce((select jsonb_agg(coalesce((select to_jsonb(t) from support_tickets t where t.id = x.id and x.kind in ('bugs', 'contacts')), (select to_jsonb(r) from content_reports r where r.id = x.id and x.kind = 'reports'), '{}'::jsonb) || to_jsonb(x) order by x.created_at desc, x.id desc)
      from (select * from pending order by created_at desc, id desc limit 8) x), '[]'::jsonb)) into result;
  return result;
end $$;

-- 7. 사용자 이력: 삭제한 글과 답변·프로필 조치도 그 사용자에게 이어서 보여 준다.
create or replace function public.operator_user_history(p_user uuid, p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare result jsonb;
begin
  perform admin_private.require_operator();
  with history as (
    select 'audit:' || a.id as id, 'action' as kind, a.action as title, a.reason as body, a.created_at from admin_private.audit a
    where a.target = p_user::text or a.detail->>'owner' = p_user::text or a.target in (select id::text from publications where user_id = p_user union all select id::text from publication_comments where user_id = p_user union all select id::text from feature_requests where user_id = p_user)
    union all select 'report:' || r.id, 'report', admin_private.reason_label(r.reason), coalesce(r.details, ''), r.created_at from content_reports r where r.target_user_id = p_user or r.target_id in (select id from publications where user_id = p_user union all select id from publication_comments where user_id = p_user)
    union all select 'message:' || m.id, 'message', m.title, m.body, m.created_at from operator_messages m where m.recipient_id = p_user
  ) select coalesce(jsonb_agg(to_jsonb(x)), '[]') into result from (select * from history order by created_at desc, id desc limit 51 offset greatest(coalesce(p_offset, 0), 0)) x;
  return result;
end $$;

revoke all on function admin_private.reason_label(text), public.operator_content_delete_prepare(text, uuid, text), public.operator_content_delete_finish(bigint, boolean) from public, anon, authenticated;
grant execute on function public.operator_content_delete_prepare(text, uuid, text) to authenticated;
grant execute on function public.operator_content_delete_finish(bigint, boolean) to service_role;

commit;
