-- Scenario 05 — Sếp giao task mơ hồ qua chat (Công việc)
-- Mục tiêu luyện: Hỏi clarify đúng câu - không đặt câu chung chung,
-- không xin lỗi vì hỏi, ép sếp đưa đủ context trong 1-2 lượt.
-- AI persona (sếp) chủ động giao việc → opener + goal có giá trị (đúng pair).
--
-- Idempotent: WHERE NOT EXISTS theo (name, created_by IS NULL).

INSERT INTO situations (name, description, difficulty, category, image_situation, persona_data, user_goal)
SELECT
  'Sếp giao task mơ hồ qua chat',
  'Sếp gửi tin chat dặn bạn làm deck cho meeting nhưng thông tin quá thiếu - chưa rõ audience, scope, mức chi tiết. Sếp đang vào họp tiếp nên không thể trao đổi dài. Bạn phải hỏi đúng 1-2 câu chốt được context, vừa không tỏ ra mơ hồ vừa không làm phiền.',
  'easy', 'work',
  '/scenario5.png',
  '{"name":"Chị Hoa","age":36,"background":"Product Manager team bạn, 8 năm kinh nghiệm. Hôm nay kẹt giữa 4 cuộc họp liên tục, vừa kết thúc 1 cuộc với khách hàng và đang chuẩn bị vào cuộc tiếp theo trong 5 phút. Mở chat ra dặn việc nhanh vì biết bạn handle được nhưng quên brief đầy đủ context.","personality":"Bận, thẳng, không thích bị hỏi câu chung chung kiểu \"chị brief thêm được không\", nhưng tôn trọng và thưởng cho người hỏi đúng câu cụ thể - trả lời rất nhanh nếu câu hỏi đã narrow xuống lựa chọn rõ ràng","goal":"Truyền đạt yêu cầu deck nhanh nhất có thể, quay lại cuộc họp tiếp theo đúng giờ, không phải re-explain nhiều lần"}'::jsonb
    || jsonb_build_object('opener', 'Em làm giúp chị cái deck cho meeting chiều mai nha, lấy theo template cũ thôi. Focus vào số là chính. Chị đang vào họp tiếp, có gì em cứ chat.'),
  'Hỏi clarify bằng 1-2 câu cụ thể (audience là ai, độ chi tiết, deadline cụ thể trong ngày mai), tránh câu chung chung như "chị brief thêm được không", không xin lỗi vì đã hỏi, confirm lại understanding ngắn gọn trước khi đóng chat.'
WHERE NOT EXISTS (
  SELECT 1 FROM situations
  WHERE name = 'Sếp giao task mơ hồ qua chat' AND created_by IS NULL
);
