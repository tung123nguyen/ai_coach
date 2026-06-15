-- ============================================================
-- 0013: Đổi tên + dồn cấu trúc situations.
--
-- 1) situations.objectives  → situations.user_goal
--    Đổi tên rõ nghĩa: đây là mục tiêu người luyện tập phải thể
--    hiện (cũng được dùng làm tín hiệu chấm điểm), không phải
--    objectives chung chung.
--
-- 2) situations.persona_opener (top-level)
--      → situations.persona_data ->> 'opener' (nested JSONB)
--    persona_opener là tin mở đầu của persona AI nên nó thuộc
--    persona, không phải attribute riêng của situation.
--
-- Idempotent guards: kiểm tra column tồn tại trước khi đổi/drop
-- để chạy lại không lỗi.
-- ============================================================

begin;

-- 1) objectives → user_goal
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_name = 'situations' and column_name = 'objectives'
  ) then
    alter table situations rename column objectives to user_goal;
  end if;
end$$;

-- 2) Merge persona_opener vào persona_data.opener, sau đó drop column.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_name = 'situations' and column_name = 'persona_opener'
  ) then
    update situations
    set persona_data = jsonb_set(
      coalesce(persona_data, '{}'::jsonb),
      '{opener}',
      to_jsonb(persona_opener)
    )
    where persona_opener is not null;

    alter table situations drop column persona_opener;
  end if;
end$$;

commit;
