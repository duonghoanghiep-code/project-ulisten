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

## 6. Trợ lý AI (Gemini)
Trợ lý trong khung chat (bấm chip giờ trực ở đầu trang, hoặc nút "Trò chuyện tạm với Trợ lý AI" ở hàng chờ) gọi hàm `assistant` trên Supabase; khoá Gemini nằm ở máy chủ, không xuống trình duyệt. Chưa cài hàm này thì trợ lý tự trả lời theo từ khoá như trước.

1. Lấy khoá: vào **Google AI Studio → Get API key** (https://aistudio.google.com/apikey).
   **Nên bật thanh toán (gói trả phí)** cho dự án Google đó: với gói miễn phí, Google có thể dùng nội dung tin nhắn để cải thiện sản phẩm, mà tin nhắn của sinh viên có thể nhạy cảm. Tin nhắn đã được giới hạn 30 tin mỗi 10 phút cho một địa chỉ IP, mỗi câu trả lời tối đa 800 token.
2. Supabase → **Edge Functions → Secrets**: thêm `GEMINI_API_KEY` = khoá vừa lấy. (Tuỳ chọn: `GEMINI_MODEL`, mặc định `gemini-2.5-flash`.)
3. **Edge Functions → Deploy a new function → Via Editor**, đặt tên đúng `assistant`, xoá code mẫu, dán toàn bộ [`functions/assistant/index.ts`](functions/assistant/index.ts) → **Deploy**.
4. Mở hàm `assistant` → **Details** (hoặc Settings) → **tắt "Enforce JWT verification"** (sinh viên chưa có phiên vẫn hỏi được) → Save.

## 7. Email xác nhận và nhắc lịch (Resend)
Khi sinh viên để lại email, hàm `send-reminders` gửi một email xác nhận ngay (trong vòng 5 phút) và một email nhắc trước giờ hẹn 1 tiếng. Email cố ý kín đáo, không nhắc chuyện sức khoẻ tinh thần. Email của lịch hẹn đã qua 7 ngày tự bị xoá.

1. Tạo tài khoản https://resend.com → **API Keys → Create** (quyền Sending).
2. **Domains → Add domain**, thêm các bản ghi DNS Resend đưa ra cho tên miền của nhóm và chờ xác minh. Chưa có tên miền thì chỉ thử được bằng địa chỉ `onboarding@resend.dev`, và **chỉ gửi được tới email của chính tài khoản Resend**.
3. Supabase → **Edge Functions → Secrets**, thêm:
   - `RESEND_API_KEY` = khoá Resend
   - `MAIL_FROM` = ví dụ `ULISTEN <nhac-lich@ten-mien-cua-nhom.vn>` (thử nghiệm: `ULISTEN <onboarding@resend.dev>`)
   - `CRON_SECRET` = một chuỗi ngẫu nhiên dài, tự đặt (ví dụ tạo bằng PowerShell: `[guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')`)
   - `SITE_URL` = `https://project-ulisten.vercel.app`
4. **Deploy a new function → Via Editor**, tên `send-reminders`, dán [`functions/send-reminders/index.ts`](functions/send-reminders/index.ts) → Deploy → **tắt "Enforce JWT verification"** (hàm tự kiểm tra `CRON_SECRET`).
5. Chạy lại [`schema.sql`](schema.sql) (thêm cột ghi lúc đã gửi), rồi mở [`email-reminders.sql`](email-reminders.sql), **thay `ĐỔI-THÀNH-CRON-SECRET` bằng đúng chuỗi ở bước 3** và Run. Lệnh này bật `pg_cron`, `pg_net` và đặt lịch gọi hàm mỗi 5 phút.
6. Kiểm tra: đặt một lịch hẹn có email của bạn; trong 5 phút sẽ có email xác nhận. Xem lần chạy gần nhất: `select status, return_message from cron.job_run_details order by start_time desc limit 5;` và tab **Logs** của hàm `send-reminders`.

## 8. Gọi giữa hai mạng khác nhau (Cloudflare TURN)
Chỉ có STUN thì hai máy phải nối thẳng với nhau; nhiều mạng 4G, Wi-Fi công ty, ký túc xá chặn việc này, khi đó hai bên vào được cuộc gọi nhưng không nghe thấy nhau. Máy chủ TURN chuyển tiếp âm thanh trong những trường hợp đó. Âm thanh vẫn mã hoá đầu cuối, máy chủ TURN không nghe được nội dung. Chưa cài bước này thì cuộc gọi vẫn chạy như trước (chỉ STUN).

1. Đăng nhập https://dash.cloudflare.com → **Realtime** (có nơi ghi **Calls**) → **TURN Server** → **Create**, đặt tên ví dụ `ulisten`. Chép **Turn Token ID** và **API Token** (token chỉ hiện một lần).
   Chi phí: 1.000 GB mỗi tháng miễn phí, sau đó 0,05 USD/GB; một cuộc gọi 20 phút qua TURN chỉ khoảng 10 MB.
2. Supabase → **Edge Functions → Secrets**, thêm `TURN_KEY_ID` = Turn Token ID và `TURN_KEY_API_TOKEN` = API Token.
3. **Deploy a new function → Via Editor**, tên `turn-credentials`, dán [`functions/turn-credentials/index.ts`](functions/turn-credentials/index.ts) → Deploy → **tắt "Enforce JWT verification"**. Hàm tự kiểm tra: chỉ cấp tài khoản TURN (hạn 4 giờ) cho người có lịch hẹn bắt đầu trong khoảng 60 phút trước tới 15 phút tới, hoặc giảng viên giám sát, admin.
4. Thử: một máy dùng 4G, máy kia dùng Wi-Fi, gọi như bình thường. Nếu vẫn không nghe được, mở Logs của hàm `turn-credentials` và tab Console của trình duyệt (dòng `turn`) để xem lý do.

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
| `booking_contacts` | Email sinh viên tự nguyện để lại, lúc đã gửi email xác nhận và nhắc | Sinh viên đó, giảng viên giám sát, admin; người lắng nghe không xem được. Tự xoá sau 7 ngày |

## Kiểm tra quyền truy cập (không cần Supabase)
`test-schema.mjs` chạy `schema.sql` trên một Postgres trong Node và thử 43 tình huống (đặt trùng giờ, xem lịch người khác, tự nâng quyền, duyệt tài khoản, ca trực, email…):

```sh
cd supabase
npm i @electric-sql/pglite@0.2.17
node test-schema.mjs
```

Sửa `schema.sql` xong thì chạy lại để chắc không mở nhầm quyền.

Ba Edge Function có bài kiểm tra riêng (giả lập Gemini, Resend, Cloudflare, cơ sở dữ liệu): `node supabase/functions/test-functions.mjs`.
