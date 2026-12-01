-- Biến một tài khoản đã đăng ký thành admin (quản trị viên chính).
-- Chạy trong Supabase → SQL Editor, SAU schema.sql. Sửa email rồi chạy. Chạy lại an toàn.
-- Admin duyệt yêu cầu làm người lắng nghe / giảng viên giám sát và đổi vai trò mọi tài khoản,
-- nên chỉ gán cho người phụ trách chính của nhóm.

update public.profiles set role = 'admin', status = 'active'
  where id = (select id from auth.users where email = 'admin@example.com');   -- «email»

-- Huỷ yêu cầu đang chờ (nếu tài khoản này từng xin làm người lắng nghe/giảng viên giám sát)
update public.role_requests set status = 'rejected', reason = 'Đã là admin', decided_at = now()
  where status = 'pending' and user_id = (select id from auth.users where email = 'admin@example.com');   -- «email»
