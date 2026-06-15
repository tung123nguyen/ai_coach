-- Scenario 02 — Từ chối người tử tế nhưng không có cảm xúc (Hẹn hò / Tình cảm)
-- Mục tiêu luyện: Clear and Compassionate Honesty — rõ ràng + trắc ẩn,
-- không dùng lý do giả tạo (vd "đang bận công việc").
-- AI persona chủ động nhắn rủ date 4 → persona_data.opener có giá trị.
--
-- Idempotent: WHERE NOT EXISTS theo (name, created_by IS NULL) - chạy lại
-- nhiều lần cũng chỉ insert 1 row, không tạo duplicate.

INSERT INTO situations (name, description, difficulty, category, image_situation, persona_data, user_goal)
SELECT
  'Từ chối người quá tử tế',
  'Bạn đã đi date 3 lần với người này - họ luôn đưa đón, nhớ từng sở thích nhỏ, không làm gì sai. Vấn đề là bạn không có cảm xúc lãng mạn. Hôm nay họ nhắn hào hứng rằng đã book vé VIP show ca nhạc bạn thích cho cuối tuần - bạn phải chủ động kết thúc ngay để chặn kỳ vọng đang lên cao.',
  'hard', 'dating',
  '/scenario2.png',
  '{"name":"Khang","age":30,"background":"Quen bạn qua một sự kiện chung 2 tháng trước, đã đi date 3 lần. Lần nào cũng đặt bàn trước, đưa đón đúng giờ, nhớ bạn dị ứng tôm và thích jazz. Tuần này dành cả buổi trưa đi săn vé VIP show ca nhạc indie bạn nhắc thoáng ở date 2. Đang xem bạn là người có thể đi đường dài, chưa biết bạn không có cảm xúc lãng mạn.","personality":"Tinh tế, hiền lành, chu đáo, đúng giờ, sống thiên về tình cảm, đầu tư thật cho người mình thấy hợp, dễ tổn thương lòng tự trọng nếu sự chân thành bị khước từ - thường giấu cảm xúc đau bằng cách lịch sự quá mức","goal":"Chốt được kế hoạch cuối tuần (ăn tối + show ca nhạc) như một date 4 đáng nhớ, đẩy mối quan hệ sang giai đoạn nghiêm túc hơn, xác nhận bạn cũng đang đầu tư tương tự"}'::jsonb
    || jsonb_build_object('opener', 'Cuối tuần này anh book được vé VIP show indie em hay nghe rồi nha! Anh đặt luôn bàn quán Ý gần đó lúc 6h, mình ăn xong qua thẳng cho kịp 8h. Em mặc gì đi cho ấm nha, sân ngoài trời đó.'),
  'Từ chối rõ ràng và có trắc ẩn - không hứa hẹn mơ hồ, không né tránh bằng lý do giả như "đang bận công việc", tách bạch sự tử tế của họ với sự thật là không có cảm xúc lãng mạn, đóng cánh cửa hẹn hò một cách dứt khoát nhưng tôn trọng.'
WHERE NOT EXISTS (
  SELECT 1 FROM situations
  WHERE name = 'Từ chối người quá tử tế' AND created_by IS NULL
);
