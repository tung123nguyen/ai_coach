-- ============================================================
-- DELETE migration: xóa toàn bộ situation + dữ liệu phụ thuộc.
-- Chạy 1 lần trong Supabase SQL editor.
--
-- Phạm vi:
-- - situations: xóa SẠCH (cả seed lẫn custom user tạo).
-- - sessions: xóa theo situation_id (vì có FK NOT NULL).
-- - messages, coach_logs, feedbacks, coach_memory_items:
--   xóa theo session_id (đa số FK đã có ON DELETE CASCADE,
--   nhưng vẫn delete tường minh để chắc ăn với DB cũ).
--
-- KHÔNG đụng tới: auth.users, user_profiles, user_coach_profile.
--   → Profile dài hạn và memory NON-session-scoped vẫn giữ.
--
-- CẢNH BÁO: thao tác KHÔNG hồi phục — dump trước nếu cần backup.
-- ============================================================

begin;

-- Bước 1: xóa các bảng con của session (không phụ thuộc thứ tự FK).
delete from coach_memory_items
  where source_session_id in (select id from sessions);

delete from coach_logs
  where session_id in (select id from sessions);

delete from messages
  where session_id in (select id from sessions);

delete from feedbacks
  where session_id in (select id from sessions);

-- Bước 2: xóa sessions (giải phóng FK trỏ về situations).
delete from sessions;

-- Bước 3: xóa toàn bộ situations.
delete from situations;

commit;
