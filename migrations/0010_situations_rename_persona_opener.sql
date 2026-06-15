-- Đổi tên cột `opening_line` → `persona_opener` cho rõ nghĩa: đây là câu mở
-- đầu của NHÂN VẬT (AI persona), không phải của user.
--
-- Đồng thời cho phép NULL: một số tình huống user phải là người mở lời trước
-- (vd: xin tăng lương, xin lỗi, rủ đi chơi). Khi đó situation không có câu
-- mở đầu của AI và bảng messages cũng không insert tin đầu.

alter table situations
  rename column opening_line to persona_opener;

alter table situations
  alter column persona_opener drop not null;
