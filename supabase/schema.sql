-- ==========================================================================
-- ULISTEN – cơ sở dữ liệu (Supabase / Postgres)
-- Chạy một lần trong Supabase → SQL Editor. Chạy lại an toàn trên dự án trống.
-- Bốn vai trò: student, listener, supervisor, admin.
-- Sinh viên không cần tài khoản: khi đặt lịch, web tạo một phiên ẩn danh (Supabase anonymous sign-in,
-- phải bật trong Authentication → Sign In / Providers) với vai trò student.
-- Người lắng nghe và giảng viên giám sát gửi đơn (role_requests) và chờ admin duyệt.
-- Admin đầu tiên gán bằng make-admin.sql. Người dùng không tự nâng quyền được.
-- ==========================================================================

do $$ begin
  create type public.user_role as enum ('student', 'listener', 'supervisor');
exception when duplicate_object then null; end $$;
-- Giá trị mới của enum chỉ dùng được sau khi lệnh này hoàn tất, nên phần dưới so sánh vai trò dạng chữ (role::text).
alter type public.user_role add value if not exists 'admin';

-- ---------- tài khoản ----------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  role       public.user_role not null default 'student',
  nickname   text check (char_length(nickname) <= 20),
  province   text,                       -- mã tỉnh quê, ví dụ 'hatinh'
  created_at timestamptz not null default now()
);

-- active: dùng được; pending: đang chờ admin duyệt yêu cầu làm người lắng nghe/giám sát viên; rejected: bị từ chối
alter table public.profiles add column if not exists status text not null default 'active'
  check (status in ('active', 'pending', 'rejected'));

-- Tạo hồ sơ khi có người đăng ký. Luôn bắt đầu là student; xin làm listener/supervisor thì
-- tài khoản ở trạng thái pending và có một yêu cầu gửi admin. Xin vai trò khác (ví dụ admin) bị bỏ qua.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare req text := new.raw_user_meta_data ->> 'requested_role';
begin
  insert into public.profiles (id, nickname, status)
  values (new.id, left(nullif(trim(new.raw_user_meta_data ->> 'nickname'), ''), 20),
          case when req in ('listener', 'supervisor') then 'pending' else 'active' end);
  if req in ('listener', 'supervisor') then
    insert into public.role_requests (user_id, email, requested_role, details)
    values (new.id, new.email, req, coalesce(new.raw_user_meta_data -> 'application', '{}'::jsonb));
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- security definer: đọc vai trò mà không vướng RLS của chính bảng profiles
create or replace function public.my_role() returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;
-- Giám sát viên và admin được xem toàn bộ dữ liệu
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role::text in ('supervisor', 'admin') and status = 'active' from public.profiles where id = auth.uid()), false)
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role::text = 'admin' and status = 'active' from public.profiles where id = auth.uid()), false)
$$;
-- Tài khoản đang chờ duyệt hoặc bị từ chối không đặt hẹn, không mở khung giờ được
create or replace function public.me_active() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select status = 'active' from public.profiles where id = auth.uid()), false)
$$;

-- ---------- yêu cầu làm người lắng nghe / giám sát viên ----------
create table if not exists public.role_requests (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references public.profiles (id) on delete cascade,
  email          text,
  requested_role text not null check (requested_role in ('listener', 'supervisor')),
  details        jsonb not null default '{}' check (pg_column_size(details) < 8000), -- hồ sơ người xin điền khi đăng ký
  status         text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reason         text check (char_length(reason) <= 500),                         -- lý do từ chối
  created_at     timestamptz not null default now(),
  decided_at     timestamptz,
  decided_by     uuid references public.profiles (id) on delete set null
);
create unique index if not exists role_requests_one_pending on public.role_requests (user_id) where status = 'pending';

-- ---------- người lắng nghe ----------
create table if not exists public.listeners (
  id           uuid primary key references public.profiles (id) on delete cascade,
  display_name text not null,                       -- tên/bí danh, ví dụ 'Chị Thu'
  gender       text check (gender in ('f', 'm')),
  year         smallint check (year between 1 and 6),
  province     text not null,
  town         text,
  topics       text[] not null default '{}',
  intro        text check (char_length(intro) <= 200),
  active       boolean not null default true
);
-- Vài sở thích hiện trên thẻ giới thiệu (ví dụ 'Nghe nhạc ballad')
alter table public.listeners add column if not exists hobbies text[] not null default '{}';

-- Khung giờ người lắng nghe nhận cuộc gọi
create table if not exists public.availability (
  id          bigint generated always as identity primary key,
  listener_id uuid not null references public.listeners (id) on delete cascade,
  starts_at   timestamptz not null,
  unique (listener_id, starts_at)
);

-- ---------- lịch hẹn (Call ID nằm ở đây) ----------
create table if not exists public.bookings (
  id          uuid primary key default gen_random_uuid(),
  -- Call ID: 8 ký tự hex ngẫu nhiên, ràng buộc unique chặn trùng
  call_code   text not null unique default ('UL-' || upper(substr(md5(gen_random_uuid()::text), 1, 8))),
  student_id  uuid not null references public.profiles (id) on delete cascade,
  listener_id uuid not null references public.listeners (id),
  nickname    text not null check (char_length(nickname) between 1 and 20),  -- tên người lắng nghe gọi bạn
  starts_at   timestamptz not null,
  minutes     smallint not null default 20 check (minutes in (15, 20, 30)),
  status      text not null default 'booked' check (status in ('booked', 'cancelled', 'in_call', 'completed', 'no_show')),
  created_at  timestamptz not null default now()
);
-- Một người lắng nghe không thể bị đặt hai lần cùng một giờ
create unique index if not exists bookings_no_double
  on public.bookings (listener_id, starts_at) where status <> 'cancelled';
create index if not exists bookings_student on public.bookings (student_id);

-- Email sinh viên tự nguyện để lại khi đặt lịch: chỉ để nhắc lịch và để giảng viên giám sát liên hệ khi có cảnh báo.
-- Bảng riêng để người lắng nghe (được đọc lịch hẹn của mình) không thấy email.
create table if not exists public.booking_contacts (
  booking_id uuid primary key references public.bookings (id) on delete cascade,
  email      text not null check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);
-- Lúc đã gửi email xác nhận và email nhắc (hàm send-reminders ghi, dùng khoá service role)
alter table public.booking_contacts add column if not exists confirmed_at timestamptz;
alter table public.booking_contacts add column if not exists reminded_at timestamptz;

-- ---------- ca trực của giám sát viên ----------
create table if not exists public.supervisor_shifts (
  id            bigint generated always as identity primary key,
  supervisor_id uuid not null references public.profiles (id) on delete cascade,
  starts_at     timestamptz not null,
  ends_at       timestamptz not null check (ends_at > starts_at)
);
-- closing: giảng viên đã bấm kết thúc ca nhưng còn cuộc gọi đang diễn ra và không ai thay.
-- Ca đang đóng không tính là "có người trực" (không mở cuộc gọi mới), nhưng các cuộc gọi đang diễn ra vẫn được theo dõi.
alter table public.supervisor_shifts add column if not exists closing boolean not null default false;

-- ---------- cảnh báo an toàn ----------
create table if not exists public.safety_alerts (
  id          bigint generated always as identity primary key,
  booking_id  uuid not null references public.bookings (id) on delete cascade,
  raised_by   uuid not null references public.profiles (id),
  risk        text not null check (char_length(risk) between 1 and 1000),  -- nguy cơ người lắng nghe báo
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id),
  notes       text
);
-- Ảnh chụp thông tin giám sát viên cần: Call ID, Listener ID, User ID, thời gian cuộc gọi
create or replace view public.safety_alerts_full with (security_invoker = true) as
  select a.*, b.call_code, b.listener_id, b.student_id, b.starts_at as call_starts_at
  from public.safety_alerts a join public.bookings b on b.id = a.booking_id;

-- ---------- sau cuộc gọi ----------
create table if not exists public.ratings (
  booking_id     uuid primary key references public.bookings (id) on delete cascade,
  student_id     uuid not null references public.profiles (id) on delete cascade,
  experience     smallint check (experience between 1 and 5),        -- đánh giá trải nghiệm
  listener_score smallint check (listener_score between 1 and 5),    -- đánh giá người lắng nghe
  mood           smallint check (mood between -2 and 2),             -- thang cảm nhận hiện có
  wants_referral boolean not null default false,
  comment        text check (char_length(comment) <= 1000),
  created_at     timestamptz not null default now()
);
-- cảm xúc sinh viên tự chọn trước cuộc gọi (không bắt buộc), để so với sau cuộc gọi
alter table public.ratings add column if not exists mood_before smallint check (mood_before between -2 and 2);

create table if not exists public.listener_reports (
  booking_id  uuid primary key references public.bookings (id) on delete cascade,
  listener_id uuid not null references public.listeners (id),
  completed   boolean not null,
  minutes     smallint check (minutes between 0 and 180),
  had_alert   boolean not null default false,
  survey      jsonb not null default '{}',
  created_at  timestamptz not null default now()
);

-- ---------- dữ liệu công khai, không lộ người gọi ----------
-- Hai view dưới cố ý chạy bằng quyền chủ sở hữu (bỏ qua RLS) và chỉ trả cột không định danh.
-- Supabase sẽ cảnh báo "security definer view": đó là chủ ý.
-- Giờ đã có người đặt (chỉ người lắng nghe + giờ), để lưới đặt hẹn hiện "kín"
create or replace view public.busy_slots as
  select listener_id, starts_at from public.bookings where status <> 'cancelled';
-- Điểm trung bình của người lắng nghe (hiện trong danh sách ở bước Đặt lịch)
create or replace view public.listener_scores as
  select b.listener_id, round(avg(r.listener_score), 1) as score, count(r.listener_score) as votes
  from public.ratings r join public.bookings b on b.id = r.booking_id
  group by b.listener_id;

-- Có giảng viên giám sát đang trực (ca chưa hết, không phải ca đang đóng). Không có thì không mở cuộc gọi mới.
create or replace function public.supervisor_on_duty() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.supervisor_shifts where now() between starts_at and ends_at and not closing)
$$;
-- Trạng thái ca cho người lắng nghe và sinh viên: 'on' có người trực, 'closing' đang đóng ca, 'off' không có ai
create or replace function public.shift_state() returns text
language sql stable security definer set search_path = public as $$
  select case when public.supervisor_on_duty() then 'on'
              when exists (select 1 from public.supervisor_shifts where now() between starts_at and ends_at) then 'closing'
              else 'off' end
$$;
-- Cuộc gọi còn đang diễn ra (bắt đầu chưa quá 45 phút: dài nhất 30 phút, mở sớm 10 phút)
create or replace function public.calls_in_progress() returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.bookings where status = 'in_call' and starts_at > now() - interval '45 minutes'
$$;
-- Giảng viên kết thúc ca của mình. Nếu không còn ai trực thay mà vẫn có cuộc gọi đang diễn ra:
-- ca chuyển sang 'closing' (ngừng mở cuộc gọi mới) và chỉ đóng hẳn khi các cuộc gọi đó kết thúc
-- (trang Giám sát gọi lại hàm này). Trả về 'ended' hoặc 'closing'.
create or replace function public.end_my_shift() returns text
language plpgsql security definer set search_path = public as $$
declare s public.supervisor_shifts;
begin
  if not public.is_staff() then raise exception 'Chỉ giảng viên giám sát hoặc admin' using errcode = '42501'; end if;
  select * into s from public.supervisor_shifts
    where supervisor_id = auth.uid() and now() between starts_at and ends_at order by starts_at desc limit 1 for update;
  if not found then return 'ended'; end if;
  if public.calls_in_progress() > 0 and not exists (
       select 1 from public.supervisor_shifts o where o.id <> s.id and now() between o.starts_at and o.ends_at and not o.closing) then
    update public.supervisor_shifts set closing = true where id = s.id;
    return 'closing';
  end if;
  update public.supervisor_shifts set ends_at = greatest(now(), starts_at + interval '1 second'), closing = false where id = s.id;
  return 'ended';
end $$;

-- ==========================================================================
-- Quyền truy cập (RLS). Mặc định chặn hết, chỉ mở đúng phần cần.
-- ==========================================================================
alter table public.profiles          enable row level security;
alter table public.listeners         enable row level security;
alter table public.availability      enable row level security;
alter table public.bookings          enable row level security;
alter table public.supervisor_shifts enable row level security;
alter table public.safety_alerts     enable row level security;
alter table public.ratings           enable row level security;
alter table public.listener_reports  enable row level security;
alter table public.booking_contacts  enable row level security;

-- Cấp quyền tường minh cho từng bảng (dự án Supabase mới không tự cấp cho bảng mới).
-- Cột được phép sửa: khoá cứng ở mức quyền, policy chỉ lọc hàng
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (nickname, province) on public.profiles to authenticated;
revoke insert, update, delete on public.listeners from anon, authenticated;
grant select on public.listeners to anon, authenticated;
grant update (intro, topics, hobbies, active, town) on public.listeners to authenticated;
revoke all on public.booking_contacts from anon;
revoke update, delete on public.booking_contacts from authenticated;
revoke insert on public.booking_contacts from authenticated;
grant select on public.booking_contacts to authenticated;
-- Hàm send-reminders đọc lịch có email và ghi lúc đã gửi bằng vai trò service_role (bỏ qua RLS nhưng vẫn cần quyền bảng;
-- dự án Supabase mới không tự cấp quyền cho bảng mới)
grant select, update (confirmed_at, reminded_at) on public.booking_contacts to service_role;
grant select on public.bookings, public.listeners to service_role;
grant insert (booking_id, email) on public.booking_contacts to authenticated; -- sinh viên không tự đánh dấu "đã gửi"
revoke all on public.bookings from anon;
revoke update on public.bookings from authenticated;
grant select, insert on public.bookings to authenticated;
grant update (status) on public.bookings to authenticated;
grant select on public.availability to anon;
grant select, insert, update, delete on public.availability, public.supervisor_shifts to authenticated;
revoke update on public.safety_alerts from authenticated;
grant select, insert on public.safety_alerts to authenticated;
grant update (resolved_at, resolved_by, notes) on public.safety_alerts to authenticated;
revoke update, delete on public.ratings, public.listener_reports from authenticated;
grant select, insert on public.ratings, public.listener_reports to authenticated;
grant select on public.busy_slots, public.listener_scores to anon, authenticated;
grant select on public.safety_alerts_full to authenticated;
revoke all on public.safety_alerts_full from anon;

-- profiles
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- listeners: ai cũng xem được người đang hoạt động; người lắng nghe sửa hồ sơ của mình
drop policy if exists listeners_read on public.listeners;
create policy listeners_read on public.listeners for select to anon, authenticated
  using (active or id = auth.uid() or public.is_staff());
drop policy if exists listeners_update_own on public.listeners;
-- chỉ tài khoản đang là người lắng nghe: người đã bị gỡ quyền không tự bật lại hồ sơ được
create policy listeners_update_own on public.listeners for update to authenticated
  using (id = auth.uid() and public.my_role()::text = 'listener') with check (id = auth.uid());

-- availability: công khai; người lắng nghe quản lý giờ của mình
drop policy if exists availability_read on public.availability;
create policy availability_read on public.availability for select to anon, authenticated using (true);
drop policy if exists availability_own on public.availability;
create policy availability_own on public.availability for all to authenticated
  using (listener_id = auth.uid()) with check (listener_id = auth.uid() and public.me_active() and public.my_role()::text = 'listener');

-- bookings
drop policy if exists bookings_read on public.bookings;
create policy bookings_read on public.bookings for select to authenticated
  using (student_id = auth.uid() or listener_id = auth.uid() or public.is_staff());
-- Sinh viên chỉ đặt cho chính mình, vào đúng khung giờ người lắng nghe mở, trong tương lai
drop policy if exists bookings_insert on public.bookings;
create policy bookings_insert on public.bookings for insert to authenticated
  with check (
    student_id = auth.uid() and public.me_active() and status = 'booked' and starts_at > now()
    and exists (select 1 from public.availability a
                where a.listener_id = bookings.listener_id and a.starts_at = bookings.starts_at)
    and exists (select 1 from public.listeners l where l.id = bookings.listener_id and l.active)
  );
-- Sinh viên chỉ được huỷ; người lắng nghe cập nhật trạng thái cuộc gọi của mình
drop policy if exists bookings_student_cancel on public.bookings;
create policy bookings_student_cancel on public.bookings for update to authenticated
  using (student_id = auth.uid() and status = 'booked')
  with check (student_id = auth.uid() and status = 'cancelled');
drop policy if exists bookings_listener_status on public.bookings;
-- Bắt đầu cuộc gọi (chuyển sang in_call) chỉ khi có giảng viên giám sát đang trực
create policy bookings_listener_status on public.bookings for update to authenticated
  using (listener_id = auth.uid() and status in ('booked', 'in_call'))
  with check (listener_id = auth.uid() and status in ('in_call', 'completed', 'no_show')
              and (status <> 'in_call' or public.supervisor_on_duty()));

-- booking_contacts: sinh viên để lại email cho lịch hẹn của mình; chỉ sinh viên đó và giảng viên giám sát, admin đọc được
drop policy if exists contacts_insert on public.booking_contacts;
create policy contacts_insert on public.booking_contacts for insert to authenticated
  with check (exists (select 1 from public.bookings b where b.id = booking_id and b.student_id = auth.uid()));
drop policy if exists contacts_read on public.booking_contacts;
create policy contacts_read on public.booking_contacts for select to authenticated
  using (public.is_staff() or exists (select 1 from public.bookings b where b.id = booking_id and b.student_id = auth.uid()));

-- supervisor_shifts
drop policy if exists shifts_supervisor on public.supervisor_shifts;
-- giám sát viên và admin (admin trực thay khi chưa có giám sát viên)
create policy shifts_supervisor on public.supervisor_shifts for all to authenticated
  using (public.is_staff())
  with check (public.is_staff() and supervisor_id = auth.uid());

-- safety_alerts: người trong cuộc gọi báo; giám sát viên xem và xử lý
drop policy if exists alerts_insert on public.safety_alerts;
create policy alerts_insert on public.safety_alerts for insert to authenticated
  with check (
    raised_by = auth.uid() and resolved_at is null
    and exists (select 1 from public.bookings b where b.id = booking_id
                and (b.listener_id = auth.uid() or b.student_id = auth.uid()))
  );
drop policy if exists alerts_read on public.safety_alerts;
create policy alerts_read on public.safety_alerts for select to authenticated
  using (raised_by = auth.uid() or public.is_staff());
drop policy if exists alerts_resolve on public.safety_alerts;
create policy alerts_resolve on public.safety_alerts for update to authenticated
  using (public.is_staff())
  with check (public.is_staff() and resolved_by = auth.uid());

-- ratings: sinh viên chấm một lần cho cuộc hẹn của mình
drop policy if exists ratings_insert on public.ratings;
-- chỉ chấm cho cuộc gọi đã bắt đầu: không cần tài khoản nữa, nên không để ai đặt hẹn rồi chấm điểm người lắng nghe mà không gọi
create policy ratings_insert on public.ratings for insert to authenticated
  with check (student_id = auth.uid()
    and exists (select 1 from public.bookings b where b.id = booking_id and b.student_id = auth.uid() and b.status in ('in_call', 'completed')));
drop policy if exists ratings_read on public.ratings;
create policy ratings_read on public.ratings for select to authenticated
  using (student_id = auth.uid() or public.is_staff());

-- listener_reports: người lắng nghe báo cáo cuộc gọi của mình, một lần
drop policy if exists reports_insert on public.listener_reports;
create policy reports_insert on public.listener_reports for insert to authenticated
  with check (listener_id = auth.uid()
    and exists (select 1 from public.bookings b where b.id = booking_id and b.listener_id = auth.uid()));
drop policy if exists reports_read on public.listener_reports;
create policy reports_read on public.listener_reports for select to authenticated
  using (listener_id = auth.uid() or public.is_staff());

-- ==========================================================================
-- Admin: duyệt yêu cầu, quản lý tài khoản. Mọi thao tác đi qua hàm kiểm tra quyền admin;
-- người dùng thường không sửa được role_requests hay vai trò của ai.
-- ==========================================================================
alter table public.role_requests enable row level security;
revoke all on public.role_requests from anon;
revoke insert, update, delete on public.role_requests from authenticated;
grant select on public.role_requests to authenticated;
drop policy if exists requests_read on public.role_requests;
create policy requests_read on public.role_requests for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Duyệt hoặc từ chối một yêu cầu. Duyệt người lắng nghe thì tạo hồ sơ từ thông tin đã điền khi đăng ký.
create or replace function public.decide_request(req_id bigint, approve boolean, why text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r public.role_requests; d jsonb;
begin
  if not public.is_admin() then raise exception 'Chỉ admin được duyệt yêu cầu' using errcode = '42501'; end if;
  select * into r from public.role_requests where id = req_id and status = 'pending' for update;
  if not found then raise exception 'Yêu cầu không còn chờ duyệt' using errcode = 'P0002'; end if;
  d := r.details;
  if approve then
    update public.profiles set role = r.requested_role::public.user_role, status = 'active' where id = r.user_id;
    if r.requested_role = 'listener' then
      insert into public.listeners (id, display_name, gender, year, province, town, topics, hobbies, intro)
      values (r.user_id,
              coalesce(nullif(left(trim(d ->> 'display_name'), 40), ''), 'Người lắng nghe'),
              case when d ->> 'gender' in ('f', 'm') then d ->> 'gender' end,
              case when d ->> 'year' ~ '^[1-6]$' then (d ->> 'year')::smallint end,
              coalesce(nullif(d ->> 'province', ''), 'hanoi'),
              nullif(left(trim(d ->> 'town'), 60), ''),
              coalesce(array(select left(x, 40) from jsonb_array_elements_text(case when jsonb_typeof(d -> 'topics') = 'array' then d -> 'topics' else '[]' end) x limit 8), '{}'),
              coalesce(array(select left(trim(x), 40) from jsonb_array_elements_text(case when jsonb_typeof(d -> 'hobbies') = 'array' then d -> 'hobbies' else '[]' end) x where trim(x) <> '' limit 5), '{}'),
              nullif(left(trim(d ->> 'intro'), 200), ''))
      on conflict (id) do update set active = true;
    end if;
  else
    update public.profiles set status = 'rejected' where id = r.user_id;
  end if;
  update public.role_requests
    set status = case when approve then 'approved' else 'rejected' end, reason = left(why, 500), decided_at = now(), decided_by = auth.uid()
    where id = req_id;
end $$;

-- Danh sách tài khoản kèm email (email nằm trong auth.users, chỉ admin xem được qua hàm này)
create or replace function public.admin_users()
returns table (id uuid, email text, nickname text, role text, status text, created_at timestamptz, last_sign_in_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, u.email::text, p.nickname, p.role::text, p.status, p.created_at, u.last_sign_in_at
  from public.profiles p join auth.users u on u.id = p.id
  where public.is_admin() and not coalesce(u.is_anonymous, false) -- phiên ẩn danh của sinh viên không phải tài khoản

  order by p.created_at desc
$$;

-- Đổi vai trò một tài khoản (ví dụ gỡ quyền người lắng nghe về sinh viên). Không đổi được vai trò của chính mình.
create or replace function public.admin_set_role(target uuid, new_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Chỉ admin được đổi vai trò' using errcode = '42501'; end if;
  if target = auth.uid() then raise exception 'Không đổi vai trò của chính mình' using errcode = '22023'; end if;
  if new_role not in ('student', 'listener', 'supervisor', 'admin') then raise exception 'Vai trò không hợp lệ' using errcode = '22023'; end if;
  if new_role = 'listener' and not exists (select 1 from public.listeners where id = target) then
    raise exception 'Tài khoản này chưa có hồ sơ người lắng nghe – họ cần đăng ký làm người lắng nghe' using errcode = '22023';
  end if;
  update public.profiles set role = new_role::public.user_role, status = 'active' where id = target;
  update public.listeners set active = (new_role = 'listener') where id = target; -- giữ hồ sơ để lịch hẹn cũ vẫn còn
  if new_role <> 'listener' then delete from public.availability where listener_id = target and starts_at > now(); end if;
  update public.role_requests set status = 'rejected', reason = 'Admin đã đổi vai trò', decided_at = now(), decided_by = auth.uid()
    where user_id = target and status = 'pending';
end $$;

-- Xoá hẳn một tài khoản (không khôi phục được). Kéo theo hồ sơ, lịch hẹn đã đặt, khung giờ, ca trực, yêu cầu.
-- Lịch hẹn người đó nhận với vai trò người lắng nghe cũng bị xoá (kèm cảnh báo, đánh giá, báo cáo của các lịch hẹn đó),
-- vì các bảng này không tự xoá theo. Muốn giữ lịch sử thì dùng admin_set_role để gỡ quyền thay vì xoá.
create or replace function public.admin_delete_user(target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Chỉ admin được xoá tài khoản' using errcode = '42501'; end if;
  if target = auth.uid() then raise exception 'Không xoá được tài khoản của chính mình' using errcode = '22023'; end if;
  if not exists (select 1 from auth.users where id = target) then raise exception 'Không tìm thấy tài khoản' using errcode = 'P0002'; end if;
  delete from public.bookings where listener_id = target;
  delete from public.safety_alerts where raised_by = target;
  update public.safety_alerts set resolved_by = null where resolved_by = target;
  delete from auth.users where id = target;
end $$;

revoke execute on function public.decide_request(bigint, boolean, text), public.admin_users(), public.admin_set_role(uuid, text), public.admin_delete_user(uuid) from public, anon;
grant execute on function public.decide_request(bigint, boolean, text), public.admin_users(), public.admin_set_role(uuid, text), public.admin_delete_user(uuid) to authenticated;
-- Giờ trực (giờ Việt Nam): một dòng duy nhất, admin chỉnh trong trang Quản trị. Tính bằng phút từ 00:00, bước 30 phút.
-- Trang web chia ca thành các khung 30 phút từ open_min tới close_min.
create table if not exists public.shift_hours (
  id        boolean primary key default true check (id),
  open_min  int not null default 1200,
  close_min int not null default 1380,
  check (open_min >= 0 and close_min <= 1440 and open_min < close_min and open_min % 30 = 0 and close_min % 30 = 0)
);
insert into public.shift_hours default values on conflict do nothing;
alter table public.shift_hours enable row level security;
grant select on public.shift_hours to anon, authenticated;
grant update (open_min, close_min) on public.shift_hours to authenticated;
drop policy if exists shift_hours_read on public.shift_hours;
create policy shift_hours_read on public.shift_hours for select to anon, authenticated using (true);
drop policy if exists shift_hours_admin on public.shift_hours;
create policy shift_hours_admin on public.shift_hours for update to authenticated using (public.is_admin()) with check (public.is_admin());
