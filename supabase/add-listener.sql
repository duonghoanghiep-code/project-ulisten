-- Biến một tài khoản đã đăng ký thành người lắng nghe và mở lịch 7 tối tới (20:00–22:30, mỗi 30 phút, giờ Việt Nam).
-- Chạy trong Supabase → SQL Editor. Sửa email và thông tin ở 3 chỗ có dấu «».
-- Chạy lại an toàn: không tạo trùng hồ sơ hay khung giờ.

update public.profiles set role = 'listener'
  where id = (select id from auth.users where email = 'thu@example.com');            -- «email»

insert into public.listeners (id, display_name, gender, year, province, town, topics, intro)
  select id, 'Chị Thu', 'f', 3, 'hatinh', 'Hồng Lĩnh', '{Nhớ nhà,Việc học}',          -- «thông tin»
         'Năm nhất mình cũng từng khóc vì nhớ nhà.'
  from auth.users where email = 'thu@example.com'                                     -- «email»
  on conflict (id) do nothing;

insert into public.availability (listener_id, starts_at)
  select l.id, (d::date + t::time) at time zone 'Asia/Ho_Chi_Minh'
  from public.listeners l
  cross join generate_series((now() at time zone 'Asia/Ho_Chi_Minh')::date,
                             (now() at time zone 'Asia/Ho_Chi_Minh')::date + 6, interval '1 day') d
  cross join unnest(array['20:00', '20:30', '21:00', '21:30', '22:00', '22:30']) t
  where l.id = (select id from auth.users where email = 'thu@example.com')            -- «email»
  on conflict (listener_id, starts_at) do nothing;
