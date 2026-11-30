# Kết nối ULISTEN với Supabase

Supabase lo phần đăng nhập và cơ sở dữ liệu. Gói miễn phí đủ cho giai đoạn thử nghiệm. Làm một lần, khoảng 10 phút.

## 1. Tạo dự án
1. Vào [supabase.com](https://supabase.com) → đăng nhập → **New project**.
2. Đặt tên (ví dụ `ulisten`), đặt mật khẩu cơ sở dữ liệu (lưu lại, đừng đưa lên GitHub), chọn vùng **Southeast Asia (Singapore)**.

## 2. Tạo bảng và quyền truy cập
1. Trong dự án: **SQL Editor → New query**.
2. Dán toàn bộ nội dung [`schema.sql`](schema.sql) → **Run**. Chạy lại lần nữa cũng không sao.
3. Mở thêm một query mới, dán [`realtime.sql`](realtime.sql) → **Run**. File này cho phép sinh viên và người lắng nghe của cùng một lịch hẹn nối cuộc gọi với nhau (và chặn người ngoài).
4. Supabase có thể cảnh báo `busy_slots` và `listener_scores` là "security definer view". Đó là chủ ý: hai bảng này chỉ cho biết giờ đã kín và điểm trung bình, không lộ ai đã đặt.

## 3. Nối trang web với dự án
1. **Project Settings → API Keys**: chép khoá **Publishable** (bắt đầu bằng `sb_publishable_`). Dự án cũ gọi khoá này là **anon public**, nằm ở thẻ *Legacy API Keys*.
2. **Project Settings → Data API**: chép **Project URL** (dạng `https://xxxx.supabase.co`, **không** kèm `/rest/v1/`).
3. Mở `data.js`, điền vào:
   ```js
   window.SUPABASE = { url: 'https://xxxx.supabase.co', anonKey: 'sb_publishable_...' };
   ```
   Khoá Publishable được phép công khai. **Tuyệt đối không** dán khoá **Secret** (`sb_secret_…`) hay `service_role` vào web hay GitHub: khoá đó bỏ qua mọi quyền.
4. Đẩy lên Vercel như thường. Góc trên bên phải sẽ có nút **Đăng nhập**.

## 4. Cài đặt đăng nhập
**Authentication → URL Configuration**:
- **Site URL**: địa chỉ Vercel của nhóm, ví dụ `https://ulisten.vercel.app`. Email xác nhận sẽ dẫn về đây.
- **Redirect URLs**: thêm cả `http://localhost:3000` (hoặc cổng nhóm dùng khi chạy thử).

Mặc định người đăng ký phải bấm link trong email xác nhận rồi mới đăng nhập được. Gói miễn phí chỉ gửi được vài email mỗi giờ; khi chạy thật nên nối dịch vụ email riêng (Authentication → Emails → SMTP).

## 5. Gán vai trò người lắng nghe và giám sát viên
Ai đăng ký cũng là **sinh viên**. Người dùng không tự đổi vai trò được; quản trị viên gán bằng SQL Editor sau khi người đó đã đăng ký:

```sql
-- Người lắng nghe (sửa email và thông tin)
update profiles set role = 'listener'
  where id = (select id from auth.users where email = 'thu@example.com');
insert into listeners (id, display_name, gender, year, province, town, topics, intro)
  select id, 'Chị Thu', 'f', 3, 'hatinh', 'Hồng Lĩnh', '{Nhớ nhà,Việc học}', 'Năm nhất mình cũng từng khóc vì nhớ nhà.'
  from auth.users where email = 'thu@example.com';

-- Giám sát viên
update profiles set role = 'supervisor'
  where id = (select id from auth.users where email = 'giamsat@example.com');
```

`province` dùng mã tỉnh mới (danh sách trong README). `gender`: `'f'` hoặc `'m'`.

Giám sát viên: [`add-supervisor.sql`](add-supervisor.sql). Sau khi đăng nhập, nút đầu trang đổi thành **Giám sát** (trang `#/giam-sat`): vào ca, xem cảnh báo an toàn, vào nghe và tiếp quản cuộc gọi.

Cách nhanh hơn cho người lắng nghe: [`add-listener.sql`](add-listener.sql) làm cả ba việc (gán vai trò, tạo hồ sơ, mở lịch 7 tối tới từ 20:00 đến 22:30 theo giờ Việt Nam). Sửa email và thông tin rồi chạy. Khi người lắng nghe đã có trang riêng, họ sẽ tự mở lịch.

## Có gì trong cơ sở dữ liệu

| Bảng | Dùng cho | Ai xem / sửa |
|---|---|---|
| `profiles` | Tài khoản, vai trò, tên gọi | Mỗi người xem/sửa tên gọi của mình; giám sát viên xem hết |
| `listeners` | Hồ sơ người lắng nghe | Ai cũng xem; người lắng nghe sửa giới thiệu, chủ đề của mình |
| `availability` | Khung giờ nhận cuộc gọi | Ai cũng xem; người lắng nghe tự mở giờ của mình |
| `bookings` | Lịch hẹn, **Call ID**, thời lượng 15/20/30 phút | Sinh viên đặt và huỷ lịch của mình; người lắng nghe xem lịch được phân công; giám sát viên xem hết. Không thể đặt trùng giờ |
| `supervisor_shifts` | Ca trực giám sát | Giám sát viên |
| `safety_alerts` | Cảnh báo an toàn | Người trong cuộc gọi gửi; giám sát viên xem đủ Call ID, Listener ID, User ID, giờ gọi, nguy cơ, và đánh dấu đã xử lý |
| `ratings` | Sinh viên chấm trải nghiệm và người lắng nghe | Sinh viên chấm một lần; giám sát viên xem |
| `listener_reports` | Người lắng nghe báo cáo sau cuộc gọi và khảo sát | Người lắng nghe; giám sát viên xem |

## Kiểm tra quyền truy cập (không cần Supabase)
`test-schema.mjs` chạy `schema.sql` trên một Postgres trong Node và thử 22 tình huống (đặt trùng giờ, xem lịch người khác, tự nâng quyền…):

```sh
cd supabase
npm i @electric-sql/pglite@0.2.17
node test-schema.mjs
```

Sửa `schema.sql` xong thì chạy lại để chắc không mở nhầm quyền.

## Chưa làm ở bước này
Trang web mới có đăng nhập. Đặt hẹn, phòng chờ, cuộc gọi vẫn chạy như bản demo (lưu trên trình duyệt). Các bước sau sẽ nối từng phần vào các bảng trên.
