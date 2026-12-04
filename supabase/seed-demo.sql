-- ==========================================================================
-- ULISTEN – người lắng nghe MẪU cho bản demo, đủ 3 miền
-- Chạy trong Supabase → SQL Editor, SAU schema.sql. Chạy lại an toàn (cũng dùng để gia hạn khung giờ).
--
-- Tạo 3 tài khoản mẫu không đăng nhập được (không có mật khẩu), mỗi người mở mọi khung giờ
-- của giờ trực (bảng shift_hours, mặc định 20:00–22:30) trong 30 ngày tới (giờ Việt Nam):
--   Hà My (Lào Cai, miền Bắc) · Minh Khoa (Huế, miền Trung) · Thảo Vy (TP. Hồ Chí Minh, miền Nam)
-- Nhờ có người ở TP.HCM, khi chọn một tỉnh miền Nam chưa có người trực (ví dụ Cần Thơ), web gợi ý TP.HCM trước.
-- Người mẫu không vào cuộc gọi được: đặt lịch với họ chỉ để thử luồng đặt lịch.
--
-- Gỡ dữ liệu mẫu: delete from auth.users where email like 'demo-%@ulisten.invalid';
-- ==========================================================================

do $$
declare
  demo jsonb := '[
    {"id":"00000000-0000-4000-8000-00000000d001","email":"demo-hamy@ulisten.invalid","name":"Hà My","gender":"f","year":3,
     "province":"laocai","town":"Sa Pa","topics":["Nhớ nhà","Chỉ cần ai đó nghe"],
     "hobbies":["Nghe nhạc ballad","Đi dạo chiều","Đọc truyện"],
     "intro":"Mình cũng từng trải qua những tối nhớ nhà nên hiểu cảm giác muốn có ai đó nghe mình nói. Cứ kể chuyện của bạn nhé, mình ở đây."},
    {"id":"00000000-0000-4000-8000-00000000d002","email":"demo-minhkhoa@ulisten.invalid","name":"Minh Khoa","gender":"m","year":4,
     "province":"hue","town":"Hương Thủy","topics":["Việc học","Bạn bè"],
     "hobbies":["Chơi guitar","Nấu ăn","Đạp xe ven sông"],
     "intro":"Mình thích những câu chuyện bình thường. Chuyện lớn hay nhỏ, bạn cứ nói, mình nghe hết."},
    {"id":"00000000-0000-4000-8000-00000000d003","email":"demo-thaovy@ulisten.invalid","name":"Thảo Vy","gender":"f","year":3,
     "province":"hcm","town":"Thủ Đức","topics":["Nhớ nhà","Gia đình"],
     "hobbies":["Xem phim","Pha cà phê","Chụp ảnh đường phố"],
     "intro":"Năm nhất xa nhà mình cũng lạc lõng lắm. Tối nay bạn không phải kể một mình đâu."}
  ]';
  p jsonb; uid uuid; d int; slot int;
begin
  for p in select * from jsonb_array_elements(demo) loop
    uid := (p ->> 'id')::uuid;
    -- tài khoản auth (trigger tạo hồ sơ profiles). Các cột token để chuỗi rỗng: Supabase Auth không đọc được giá trị NULL.
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', p ->> 'email', '', now(),
            '', '', '', '', '{"provider":"email","providers":["email"]}', jsonb_build_object('nickname', p ->> 'name'), now(), now())
    on conflict (id) do nothing;
    update public.profiles set role = 'listener', status = 'active', nickname = p ->> 'name' where id = uid;
    insert into public.listeners (id, display_name, gender, year, province, town, topics, hobbies, intro, active)
    values (uid, p ->> 'name', p ->> 'gender', (p ->> 'year')::smallint, p ->> 'province', p ->> 'town',
            array(select jsonb_array_elements_text(p -> 'topics')), array(select jsonb_array_elements_text(p -> 'hobbies')),
            p ->> 'intro', true)
    on conflict (id) do update set display_name = excluded.display_name, gender = excluded.gender, year = excluded.year,
      province = excluded.province, town = excluded.town, topics = excluded.topics, hobbies = excluded.hobbies,
      intro = excluded.intro, active = true;
    -- mở mọi khung 30 phút của giờ trực (bảng shift_hours, mặc định 20:00 … 22:30 giờ Việt Nam) trong 30 ngày tới
    for d in 0..29 loop
      for slot in select generate_series(open_min, close_min - 30, 30) from public.shift_hours loop
        insert into public.availability (listener_id, starts_at)
        values (uid, (((now() at time zone 'Asia/Ho_Chi_Minh')::date + d) + make_interval(mins => slot)) at time zone 'Asia/Ho_Chi_Minh')
        on conflict do nothing;
      end loop;
    end loop;
  end loop;
end $$;
