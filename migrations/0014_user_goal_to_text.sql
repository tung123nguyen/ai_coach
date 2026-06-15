-- ============================================================
-- 0014: Đổi situations.user_goal từ JSONB sang TEXT.
--
-- Trước đây user_goal lưu nhiều mục tiêu dạng object
-- {"primary":"...","secondary":"...","bonus":"..."}.
-- Giờ generator output 1 chuỗi tóm tắt nên column nên là TEXT.
--
-- Hai bước:
--   1) Flatten các row dạng object thành JSON string (nối value
--      bằng ". "), để row nào cũng có JSON scalar string.
--   2) ALTER COLUMN ... USING (user_goal #>> '{}') cast sang TEXT.
--
-- Idempotent: chỉ chạy nếu column hiện tại là JSONB.
-- ============================================================

begin;

do $$
declare
  current_type text;
begin
  select data_type into current_type
  from information_schema.columns
  where table_name = 'situations' and column_name = 'user_goal';

  if current_type = 'jsonb' then
    -- 1) Flatten object → JSON string. Subquery hợp lệ trong UPDATE.
    update situations
    set user_goal = to_jsonb(
      (
        select string_agg(value::text, '. ' order by key)
        from jsonb_each_text(user_goal)
      )
    )
    where jsonb_typeof(user_goal) = 'object';

    -- 2) Cast JSONB → TEXT. Toán tử #>> '{}' bóc JSON string ra text.
    alter table situations
      alter column user_goal type text
      using (user_goal #>> '{}');
  end if;
end$$;

commit;
