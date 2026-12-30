-- step42: 내보내기에서 빠져 있던 운동·단백질·게임·문의 기록을 담고, 운동·단백질은 복원도 되게 한다.
-- 2026-12-30 사용자 승인 후 운영 DB에 적용했다.
-- 기존 기록과 표 구조는 바꾸지 않는다. 백업 버전도 4 그대로여서 예전 백업 파일을 계속 쓸 수 있다.
-- 게임 기록은 순위에 영향을 주고 문의는 운영자에게 새로 전달되므로 내보내기만 하고 복원하지 않는다.

begin;

alter function public.export_my_data() rename to export_my_data_before_fitness;
revoke all on function public.export_my_data_before_fitness() from public, anon, authenticated;

create function public.export_my_data()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  u uuid := auth.uid();
begin
  if u is null then raise exception '로그인이 필요합니다.'; end if;
  return public.export_my_data_before_fitness() || jsonb_build_object(
    'fitness_version', 1,
    'workout_sections', coalesce((select jsonb_agg(to_jsonb(x) order by x.sort_order, x.created_at) from public.workout_sections x where x.user_id = u), '[]'::jsonb),
    'workout_exercises', coalesce((select jsonb_agg(to_jsonb(x) order by x.sort_order, x.created_at) from public.workout_exercises x where x.user_id = u), '[]'::jsonb),
    'workout_sets', coalesce((select jsonb_agg(to_jsonb(x) order by x.exercise_id, x.set_number) from public.workout_sets x where x.user_id = u), '[]'::jsonb),
    'workout_snapshots', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.workout_snapshots x where x.user_id = u), '[]'::jsonb),
    'protein_logs', coalesce((select jsonb_agg(to_jsonb(x) order by x.log_date, x.created_at) from public.protein_logs x where x.user_id = u), '[]'::jsonb),
    'shelter_weekly_best', coalesce((select jsonb_agg(to_jsonb(x) order by x.week_key) from public.shelter_weekly_best x where x.user_id = u), '[]'::jsonb),
    'shelter_forge_swords', coalesce((select jsonb_agg(to_jsonb(x)) from public.shelter_forge_swords x where x.user_id = u), '[]'::jsonb),
    'shelter_forge_best', coalesce((select jsonb_agg(to_jsonb(x)) from public.shelter_forge_best x where x.user_id = u), '[]'::jsonb),
    'shelter_forge_graveyard', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.shelter_forge_graveyard x where x.user_id = u), '[]'::jsonb),
    'shelter_forge_attempts', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' order by x.id) from public.shelter_forge_attempts x where x.user_id = u), '[]'::jsonb),
    'support_tickets', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.support_tickets x where x.user_id = u), '[]'::jsonb),
    -- 답변을 쓴 운영자의 계정 번호는 넣지 않는다.
    'support_replies', coalesce((select jsonb_agg(jsonb_build_object('kind', x.kind, 'case_id', x.case_id, 'case_title', x.case_title, 'body', x.body, 'created_at', x.created_at) order by x.created_at) from admin_private.case_replies x where x.recipient_id = u), '[]'::jsonb),
    'operator_messages', coalesce((select jsonb_agg(jsonb_build_object('title', x.title, 'body', x.body, 'created_at', x.created_at) order by x.created_at) from public.operator_messages x where x.recipient_id = u), '[]'::jsonb),
    'support_entitlements', coalesce((select jsonb_agg(to_jsonb(x)) from public.support_entitlements x where x.user_id = u), '[]'::jsonb),
    'pledge_certificates', coalesce((select jsonb_agg(to_jsonb(x)) from public.pledge_certificates x where x.user_id = u), '[]'::jsonb),
    'notification_states', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' order by x.notification_key) from public.notification_states x where x.user_id = u), '[]'::jsonb)
  );
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

alter function public.restore_my_data(jsonb) rename to restore_my_data_before_fitness;
revoke all on function public.restore_my_data_before_fitness(jsonb) from public, anon, authenticated;

create function public.restore_my_data(p_backup jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  u uuid := auth.uid();
  result jsonb;
  k text;
  n integer;
  total integer := 0;
begin
  if u is null then raise exception '로그인이 필요합니다.'; end if;
  -- 계정·크기·버전 검사는 기존 함수가 먼저 한다. 아래에서 실패하면 전체가 함께 취소된다.
  result := public.restore_my_data_before_fitness(p_backup);
  if not (p_backup ? 'fitness_version') then return result; end if;
  if p_backup->>'fitness_version' is distinct from '1' then raise exception '운동 백업 형식을 확인해 주세요.'; end if;

  foreach k in array array['workout_sections','workout_exercises','workout_sets','workout_snapshots','protein_logs'] loop
    if jsonb_typeof(coalesce(p_backup->k, '[]'::jsonb)) <> 'array' then raise exception '% 항목은 배열이어야 합니다.', k; end if;
    n := jsonb_array_length(coalesce(p_backup->k, '[]'::jsonb));
    if n > 20000 then raise exception '% 항목이 20000개를 초과합니다.', k; end if;
    total := total + n;
  end loop;

  insert into public.workout_sections(id, user_id, name, sort_order, created_at)
  select x.id, u, x.name, coalesce(x.sort_order, 0), coalesce(x.created_at, now())
  from jsonb_to_recordset(coalesce(p_backup->'workout_sections', '[]'::jsonb)) as x(id uuid, name text, sort_order integer, created_at timestamptz)
  on conflict (id) do update set name = excluded.name, sort_order = excluded.sort_order, updated_at = now()
  where workout_sections.user_id = u;

  insert into public.workout_exercises(id, user_id, section_id, name, memo, sort_order, created_at)
  select x.id, u, x.section_id, x.name, coalesce(x.memo, ''), coalesce(x.sort_order, 0), coalesce(x.created_at, now())
  from jsonb_to_recordset(coalesce(p_backup->'workout_exercises', '[]'::jsonb)) as x(id uuid, section_id uuid, name text, memo text, sort_order integer, created_at timestamptz)
  where exists (select 1 from public.workout_sections s where s.id = x.section_id and s.user_id = u)
  on conflict (id) do update set section_id = excluded.section_id, name = excluded.name, memo = excluded.memo, sort_order = excluded.sort_order, updated_at = now()
  where workout_exercises.user_id = u;

  -- 세트는 저장할 때마다 번호(id)가 새로 생기므로 운동과 순서로 맞춘다.
  insert into public.workout_sets(user_id, exercise_id, set_number, weight, reps)
  select u, x.exercise_id, x.set_number, coalesce(x.weight, 0), coalesce(x.reps, 0)
  from jsonb_to_recordset(coalesce(p_backup->'workout_sets', '[]'::jsonb)) as x(exercise_id uuid, set_number integer, weight numeric, reps integer)
  where exists (select 1 from public.workout_exercises e where e.id = x.exercise_id and e.user_id = u)
  on conflict (exercise_id, set_number) do update set weight = excluded.weight, reps = excluded.reps, updated_at = now()
  where workout_sets.user_id = u;

  if exists (
    select 1 from jsonb_array_elements(coalesce(p_backup->'workout_snapshots', '[]'::jsonb)) s
    where jsonb_typeof(s->'sets') is distinct from 'array'
  ) then raise exception '운동 백업 형식을 확인해 주세요.'; end if;
  insert into public.workout_snapshots(id, user_id, exercise_id, sets, memo, created_at)
  select x.id, u, x.exercise_id,
    (select jsonb_agg(jsonb_build_object('weight', (i->>'weight')::numeric(7,2), 'reps', (i->>'reps')::integer) order by o) from jsonb_array_elements(x.sets) with ordinality a(i, o)),
    coalesce(x.memo, ''), coalesce(x.created_at, now())
  from jsonb_to_recordset(coalesce(p_backup->'workout_snapshots', '[]'::jsonb)) as x(id uuid, exercise_id uuid, sets jsonb, memo text, created_at timestamptz)
  where exists (select 1 from public.workout_exercises e where e.id = x.exercise_id and e.user_id = u)
  on conflict (id) do nothing;

  insert into public.protein_logs(id, user_id, log_date, label, grams, created_at)
  select x.id, u, x.log_date, coalesce(x.label, ''), x.grams, coalesce(x.created_at, now())
  from jsonb_to_recordset(coalesce(p_backup->'protein_logs', '[]'::jsonb)) as x(id uuid, log_date date, label text, grams numeric, created_at timestamptz)
  on conflict (id) do update set log_date = excluded.log_date, label = excluded.label, grams = excluded.grams
  where protein_logs.user_id = u;

  return result || jsonb_build_object('restored', coalesce((result->>'restored')::integer, 0) + total);
end $$;
revoke all on function public.restore_my_data(jsonb) from public, anon;
grant execute on function public.restore_my_data(jsonb) to authenticated;

commit;
