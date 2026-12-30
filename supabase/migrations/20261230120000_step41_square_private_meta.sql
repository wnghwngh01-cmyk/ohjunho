-- step41: 광장에 공유한 기록·일기·독서록에서 기분, 태그, 쓴 날짜, 분류, 사진 파일 이름을 공개 데이터에서 뺀다.
-- 2026-12-30 준비. 운영 DB 적용은 사용자 승인 후에만 한다.
-- 원본 기록(records)은 건드리지 않는다. 광장 화면은 이 값들을 쓰지 않으므로 보이는 내용은 그대로다.

begin;

-- 이미 설치된 옛 앱이 예전 방식으로 보내도 허용한 항목만 저장된다.
create or replace function admin_private.keep_public_meta_only()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  source jsonb := case when jsonb_typeof(new.meta) = 'object' then new.meta else '{}'::jsonb end;
  clean jsonb := '{}'::jsonb;
  author text;
begin
  if new.source_type not in ('record', 'diary', 'book') then
    return new;
  end if;

  if new.source_type = 'book' then
    author := coalesce(source->>'author', '');
    -- 옛 독서록은 저자가 태그("저자:이름")에만 있다.
    if author = '' and jsonb_typeof(source->'tags') = 'array' then
      select substr(tag, 4) into author
      from jsonb_array_elements_text(source->'tags') as tag
      where tag like '저자:%' limit 1;
    end if;
    clean := jsonb_build_object('author', coalesce(author, ''));
  end if;

  if jsonb_typeof(source->'public_media') = 'array' then
    clean := clean || jsonb_build_object('public_media', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'path', case when jsonb_typeof(item) = 'string' then item#>>'{}' else item->>'path' end,
          'name', '공유 사진 ' || position
        ) order by position)
      from jsonb_array_elements(source->'public_media') with ordinality as media(item, position)
    ), '[]'::jsonb));
  end if;
  if source ? 'public_file_path' then
    clean := clean || jsonb_build_object('public_file_path', source->'public_file_path');
  end if;

  new.meta := clean;
  return new;
end
$$;

revoke all on function admin_private.keep_public_meta_only() from public, anon, authenticated;

drop trigger if exists keep_public_meta_only on public.publications;
create trigger keep_public_meta_only before insert or update on public.publications
  for each row execute function admin_private.keep_public_meta_only();

-- 이미 공유된 글 정리: 값은 위 트리거가 바꾼다. 운영자가 숨긴 글도 함께 정리하려고 수정 금지 트리거만 잠시 끈다.
alter table public.publications disable trigger operator_community_guard;
update public.publications set meta = meta where source_type in ('record', 'diary', 'book');
alter table public.publications enable trigger operator_community_guard;

commit;
