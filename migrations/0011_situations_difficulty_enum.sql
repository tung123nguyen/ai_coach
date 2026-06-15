-- Đổi cột `difficulty` từ integer (1-5) sang text enum ('easy' | 'medium' | 'hard').
-- Mapping cũ → mới:
--   1, 2 → 'easy'
--   3    → 'medium'
--   4, 5 → 'hard'

-- Drop mọi CHECK constraint cũ trên cột (ví dụ: difficulty BETWEEN 1 AND 5).
-- Không biết chính xác tên constraint nên duyệt qua information_schema.
do $$
declare
  c text;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'situations'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%difficulty%'
  loop
    execute format('alter table situations drop constraint %I', c);
  end loop;
end $$;

-- Drop default cũ (vd: default 3) để alter type không bị block.
alter table situations
  alter column difficulty drop default;

alter table situations
  alter column difficulty type text
  using case
    when difficulty::int <= 2 then 'easy'
    when difficulty::int = 3 then 'medium'
    else 'hard'
  end;

alter table situations
  alter column difficulty set default 'medium';

alter table situations
  add constraint situations_difficulty_check
  check (difficulty in ('easy', 'medium', 'hard'));
