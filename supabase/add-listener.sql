-- Biến một tài khoản đã đăng ký thành người lắng nghe và mở lịch 7 tối tới (theo giờ trực admin đặt, mỗi 30 phút, giờ Việt Nam).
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
  select l.id, (d::date + make_interval(mins => m)) at time zone 'Asia/Ho_Chi_Minh'
  from public.listeners l
  cross join generate_series((now() at time zone 'Asia/Ho_Chi_Minh')::date,
                             (now() at time zone 'Asia/Ho_Chi_Minh')::date + 6, interval '1 day') d
  cross join public.shift_hours h
  cross join generate_series(h.open_min, h.close_min - 30, 30) m
  where l.id = (select id from auth.users where email = 'thu@example.com')            -- «email»
  on conflict (listener_id, starts_at) do nothing;
