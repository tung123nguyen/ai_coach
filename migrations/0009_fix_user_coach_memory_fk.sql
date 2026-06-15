-- Migration 0001 tạo user_coach_profile với FK trỏ tới `profiles(id)` — một bảng
-- không được tạo bởi bất kỳ migration nào trong repo. Bảng `profiles`, trigger
-- `on_auth_user_created_user_profile` và function `handle_new_user_profile()`
-- tồn tại trên Supabase từ thời kỳ đầu của project nhưng không còn được code
-- tham chiếu. Trigger này fail khi đăng ký tài khoản mới → lỗi
-- "Database error saving new user".
--
-- Migration này:
--   1. Trỏ FK của user_coach_memory về auth.users(id) — nguồn sự thật duy nhất.
--   2. Gỡ trigger + function liên quan đến `profiles`.
--   3. Drop bảng `profiles` (cascade sẽ tự gỡ FK cũ nếu còn).

alter table user_coach_memory
  drop constraint if exists user_coach_profile_user_id_fkey;

alter table user_coach_memory
  drop constraint if exists user_coach_memory_user_id_fkey;

drop trigger if exists on_auth_user_created_user_profile on auth.users;
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user_profile();
drop function if exists public.handle_new_user();

drop table if exists public.profiles cascade;

alter table user_coach_memory
  add constraint user_coach_memory_user_id_fkey
    foreign key (user_id) references auth.users(id) on delete cascade;
