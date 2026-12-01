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
5. (Bản demo) Mở query mới, dán [`seed-demo.sql`](seed-demo.sql) → **Run**: tạo 3 người lắng nghe mẫu ở Lào Cai, Huế, TP.HCM, mở mọi khung giờ trong 30 tối tới. Chạy lại để gia hạn. Gỡ: `delete from auth.users where email like 'demo-%@ulisten.invalid';`

**Cập nhật từ bản trước:** chạy lại `schema.sql` rồi `realtime.sql` (cả hai chạy lại an toàn), sau đó `seed-demo.sql` nếu cần người trực mẫu.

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
- **Redirect URLs**: thêm `https://<địa chỉ Vercel>/**` (cần cho link **Quên mật khẩu** quay về đúng trang), và cả `http://localhost:3000` (hoặc cổng nhóm dùng khi chạy thử).

**Sinh viên không cần tài khoản:** bật **Authentication → Sign In / Providers → Allow anonymous sign-ins**. Khi sinh viên xác nhận lịch hẹn, web tạo một phiên ẩn danh (không email, không mật khẩu) để giữ lịch hẹn trên trình duyệt đó. Phiên ẩn danh không hiện trong danh sách tài khoản ở trang Quản trị. Nút **Đăng nhập** trên thanh menu chỉ dành cho người lắng nghe, giảng viên giám sát và quản trị viên.

Mặc định người đăng ký phải bấm link trong email xác nhận rồi mới đăng nhập được. Gói miễn phí chỉ gửi được vài email mỗi giờ; khi chạy thật nên nối dịch vụ email riêng (Authentication → Emails → SMTP).

## 5. Tạo admin và duyệt tài khoản
Khi đăng ký, người dùng chọn **loại tài khoản**:

| Loại | Cần gì để dùng |
|---|---|
| Sinh viên | Bấm link trong email xác nhận là dùng được ngay |
| Người lắng nghe | Điền thêm hồ sơ (tên hiển thị, giới tính, năm học, quê, chủ đề, giới thiệu), xác nhận email, rồi **chờ admin duyệt** |
| Giảng viên giám sát | Điền họ tên và đơn vị, xác nhận email, rồi **chờ admin duyệt** |

Trong lúc chờ, tài khoản không đặt hẹn hay nhận cuộc gọi được; nút đầu trang ghi **Chờ duyệt**.

**Tạo admin đầu tiên (một lần):** đăng ký một tài khoản sinh viên cho người phụ trách, xác nhận email, rồi chạy [`make-admin.sql`](make-admin.sql) với email đó (sau `schema.sql`). Đăng nhập lại, nút đầu trang đổi thành **Quản trị** (trang `#/admin`).

**Trên trang Quản trị**, admin:
- **Duyệt** yêu cầu: người lắng nghe được tạo hồ sơ từ thông tin đã điền, rồi tự mở khung giờ ở trang **Lịch trực**. Giảng viên giám sát vào được trang **Giám sát** ngay.
- **Từ chối** kèm lý do: người xin thấy lý do khi bấm vào tên tài khoản.
- **Đổi vai trò** bất kỳ tài khoản (ví dụ gỡ quyền người lắng nghe về sinh viên). Hồ sơ người lắng nghe được giữ lại (ẩn đi) để lịch hẹn và báo cáo cũ vẫn còn, nên có thể trả quyền lại sau. Admin không tự đổi vai trò của mình.
- **Trực thay giảng viên giám sát**: admin vào được trang Giám sát (vào ca, xử lý cảnh báo, vào nghe và tiếp quản cuộc gọi), nên khi chưa có giảng viên giám sát nào, admin vẫn trực được. Cần chạy lại cả `schema.sql` và `realtime.sql` sau khi cập nhật.
- **Xoá** hẳn một tài khoản (gõ lại email để xác nhận). Không khôi phục được: xoá cả lịch hẹn, đánh giá, khung giờ, ca trực của người đó; xoá người lắng nghe thì xoá luôn mọi lịch hẹn họ nhận (kèm cảnh báo, báo cáo). Cảnh báo mà một giảng viên giám sát đã xử lý vẫn được giữ. Admin không tự xoá mình.

Mọi quyền được kiểm tra trong cơ sở dữ liệu: người dùng không tự duyệt mình, không tự đổi vai trò, và ai xin làm admin khi đăng ký chỉ nhận tài khoản sinh viên.

**Cách cũ bằng SQL** vẫn dùng được khi cần: [`add-listener.sql`](add-listener.sql) (gán vai trò, tạo hồ sơ và mở lịch 7 tối tới cho một tài khoản) và [`add-supervisor.sql`](add-supervisor.sql).

## Có gì trong cơ sở dữ liệu

| Bảng | Dùng cho | Ai xem / sửa |
|---|---|---|
| `profiles` | Tài khoản, vai trò, tên gọi, trạng thái (đang dùng / chờ duyệt / bị từ chối) | Mỗi người xem/sửa tên gọi của mình; giảng viên giám sát và admin xem hết |
| `role_requests` | Yêu cầu làm người lắng nghe / giảng viên giám sát, kèm hồ sơ đã điền | Người xin xem yêu cầu của mình; chỉ admin duyệt hoặc từ chối |
| `listeners` | Hồ sơ người lắng nghe | Ai cũng xem; người lắng nghe sửa giới thiệu, chủ đề của mình |
| `availability` | Khung giờ nhận cuộc gọi | Ai cũng xem; người lắng nghe tự mở giờ của mình |
| `bookings` | Lịch hẹn, **Call ID**, thời lượng 15/20/30 phút | Sinh viên đặt và huỷ lịch của mình; người lắng nghe xem lịch được phân công; giảng viên giám sát xem hết. Không thể đặt trùng giờ |
| `supervisor_shifts` | Ca trực giám sát | Giảng viên giám sát |
| `safety_alerts` | Cảnh báo an toàn | Người trong cuộc gọi gửi; giảng viên giám sát xem đủ Call ID, Listener ID, User ID, giờ gọi, nguy cơ, và đánh dấu đã xử lý |
| `ratings` | Sinh viên chấm trải nghiệm và người lắng nghe | Sinh viên chấm một lần; giảng viên giám sát xem |
| `listener_reports` | Người lắng nghe báo cáo sau cuộc gọi và khảo sát | Người lắng nghe; giảng viên giám sát xem |

## Kiểm tra quyền truy cập (không cần Supabase)
`test-schema.mjs` chạy `schema.sql` trên một Postgres trong Node và thử 32 tình huống (đặt trùng giờ, xem lịch người khác, tự nâng quyền, duyệt tài khoản…):

```sh
cd supabase
npm i @electric-sql/pglite@0.2.17
node test-schema.mjs
```

Sửa `schema.sql` xong thì chạy lại để chắc không mở nhầm quyền.

## Chưa làm ở bước này
Trang web mới có đăng nhập. Đặt hẹn, phòng chờ, cuộc gọi vẫn chạy như bản demo (lưu trên trình duyệt). Các bước sau sẽ nối từng phần vào các bảng trên.
