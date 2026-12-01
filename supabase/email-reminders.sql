-- ==========================================================================
-- ULISTEN – lịch chạy tự động cho email xác nhận và nhắc lịch
-- Chạy trong Supabase → SQL Editor, SAU khi đã deploy hàm send-reminders và đặt secret CRON_SECRET
-- (xem SETUP-SUPABASE.md, mục "Email nhắc lịch"). Chạy lại an toàn: lịch cùng tên được ghi đè.
--
-- TRƯỚC KHI CHẠY: thay ĐỔI-THÀNH-CRON-SECRET bằng đúng chuỗi bạn đã đặt cho secret CRON_SECRET.
-- Chuỗi này nằm trong bảng cron.job, chỉ người quản trị cơ sở dữ liệu xem được.
-- ==========================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Mỗi 5 phút: gọi hàm gửi email xác nhận (lịch mới có email) và email nhắc (trước giờ hẹn ≤ 1 tiếng)
select cron.schedule('ulisten-email-reminders', '*/5 * * * *', $job$
  select net.http_post(
    url := 'https://vjpcraxdikwpptxhxlfq.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '7ae8cb2e0a474d50a249b82b05e762c00b09d1c97c994997aef8987bab27b3b7'),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
$job$);

-- Mỗi ngày 03:00 (giờ máy chủ, UTC): xoá email của lịch hẹn đã qua hơn 7 ngày. Không giữ email lâu hơn mức cần.
select cron.schedule('ulisten-purge-contacts', '0 3 * * *', $job$
  delete from public.booking_contacts c using public.bookings b
  where b.id = c.booking_id and b.starts_at < now() - interval '7 days';
$job$);

-- Xem lịch đã đặt và lần chạy gần nhất:
-- select jobname, schedule, active from cron.job;
-- select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
-- Tắt: select cron.unschedule('ulisten-email-reminders'); select cron.unschedule('ulisten-purge-contacts');
