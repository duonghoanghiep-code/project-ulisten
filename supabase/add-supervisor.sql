-- Biến một tài khoản đã đăng ký thành giám sát viên.
-- Chạy trong Supabase → SQL Editor. Sửa email rồi chạy. Chạy lại an toàn.
-- Giám sát viên xem mọi lịch hẹn và cảnh báo an toàn, nên chỉ gán cho người đã được nhóm duyệt.

update public.profiles set role = 'supervisor'
  where id = (select id from auth.users where email = 'giamsat@example.com');   -- «email»
