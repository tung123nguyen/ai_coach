-- ============================================================
-- DROP migration: gỡ toàn bộ schema của feature Learn.
-- Chạy 1 lần trong Supabase SQL editor sau khi đã xóa code learn.
--
-- Phạm vi:
-- - 9 bảng: courses, lessons, learning_topics, learning_sections,
--   learning_points, user_lessons, teacher_tasks, learning_sessions,
--   learning_messages.
-- - Tất cả index, RLS policy, FK liên quan sẽ bị drop kèm qua CASCADE.
--
-- KHÔNG đụng tới: user_profiles, auth.users, situations, sessions,
-- messages, coach_logs, feedbacks, user_coach_profile, coach_memory_items.
--
-- CẢNH BÁO: thao tác KHÔNG thể hồi phục — dump trước nếu cần backup.
-- ============================================================

begin;

-- Drop child tables trước (CASCADE chỉ để chắc ăn với FK còn sót).
drop table if exists learning_messages cascade;
drop table if exists learning_sessions cascade;
drop table if exists teacher_tasks cascade;
drop table if exists user_lessons cascade;
drop table if exists learning_points cascade;
drop table if exists learning_sections cascade;
drop table if exists learning_topics cascade;
drop table if exists lessons cascade;
drop table if exists courses cascade;

commit;
