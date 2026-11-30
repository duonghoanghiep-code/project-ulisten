-- ==========================================================================
-- ULISTEN – cơ sở dữ liệu (Supabase / Postgres)
-- Chạy một lần trong Supabase → SQL Editor. Chạy lại an toàn trên dự án trống.
-- Ba vai trò: student (mặc định khi đăng ký), listener, supervisor.
-- Vai trò chỉ đổi được bằng SQL của quản trị viên (xem SETUP-SUPABASE.md),
-- người dùng không tự nâng quyền được.
-- ==========================================================================

do $$ begin
  create type public.user_role as enum ('student', 'listener', 'supervisor');
exception when duplicate_object then null; end $$;

-- ---------- tài khoản ----------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  role       public.user_role not null default 'student',
  nickname   text check (char_length(nickname) <= 20),
  province   text,                       -- mã tỉnh quê, ví dụ 'hatinh'
  created_at timestamptz not null default now()
);

-- Tạo hồ sơ khi có người đăng ký. Luôn là student; vai trò khác do quản trị viên gán.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nickname)
  values (new.id, left(nullif(trim(new.raw_user_meta_data ->> 'nickname'), ''), 20));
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

-- ---------- ca trực của giám sát viên ----------
create table if not exists public.supervisor_shifts (
  id            bigint generated always as identity primary key,
  supervisor_id uuid not null references public.profiles (id) on delete cascade,
  starts_at     timestamptz not null,
  ends_at       timestamptz not null check (ends_at > starts_at)
);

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

create or replace function public.supervisor_on_duty() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.supervisor_shifts where now() between starts_at and ends_at)
$$;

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

-- Cấp quyền tường minh cho từng bảng (dự án Supabase mới không tự cấp cho bảng mới).
-- Cột được phép sửa: khoá cứng ở mức quyền, policy chỉ lọc hàng
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (nickname, province) on public.profiles to authenticated;
revoke insert, update, delete on public.listeners from anon, authenticated;
grant select on public.listeners to anon, authenticated;
grant update (intro, topics, active, town) on public.listeners to authenticated;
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
  using (id = auth.uid() or public.my_role() = 'supervisor');
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- listeners: ai cũng xem được người đang hoạt động; người lắng nghe sửa hồ sơ của mình
drop policy if exists listeners_read on public.listeners;
create policy listeners_read on public.listeners for select to anon, authenticated
  using (active or id = auth.uid() or public.my_role() = 'supervisor');
drop policy if exists listeners_update_own on public.listeners;
create policy listeners_update_own on public.listeners for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- availability: công khai; người lắng nghe quản lý giờ của mình
drop policy if exists availability_read on public.availability;
create policy availability_read on public.availability for select to anon, authenticated using (true);
drop policy if exists availability_own on public.availability;
create policy availability_own on public.availability for all to authenticated
  using (listener_id = auth.uid()) with check (listener_id = auth.uid());

-- bookings
drop policy if exists bookings_read on public.bookings;
create policy bookings_read on public.bookings for select to authenticated
  using (student_id = auth.uid() or listener_id = auth.uid() or public.my_role() = 'supervisor');
-- Sinh viên chỉ đặt cho chính mình, vào đúng khung giờ người lắng nghe mở, trong tương lai
drop policy if exists bookings_insert on public.bookings;
create policy bookings_insert on public.bookings for insert to authenticated
  with check (
    student_id = auth.uid() and status = 'booked' and starts_at > now()
    and exists (select 1 from public.availability a
                where a.listener_id = bookings.listener_id and a.starts_at = bookings.starts_at)
  );
-- Sinh viên chỉ được huỷ; người lắng nghe cập nhật trạng thái cuộc gọi của mình
drop policy if exists bookings_student_cancel on public.bookings;
create policy bookings_student_cancel on public.bookings for update to authenticated
  using (student_id = auth.uid() and status = 'booked')
  with check (student_id = auth.uid() and status = 'cancelled');
drop policy if exists bookings_listener_status on public.bookings;
create policy bookings_listener_status on public.bookings for update to authenticated
  using (listener_id = auth.uid() and status in ('booked', 'in_call'))
  with check (listener_id = auth.uid() and status in ('in_call', 'completed', 'no_show'));

-- supervisor_shifts
drop policy if exists shifts_supervisor on public.supervisor_shifts;
create policy shifts_supervisor on public.supervisor_shifts for all to authenticated
  using (public.my_role() = 'supervisor')
  with check (public.my_role() = 'supervisor' and supervisor_id = auth.uid());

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
  using (raised_by = auth.uid() or public.my_role() = 'supervisor');
drop policy if exists alerts_resolve on public.safety_alerts;
create policy alerts_resolve on public.safety_alerts for update to authenticated
  using (public.my_role() = 'supervisor')
  with check (public.my_role() = 'supervisor' and resolved_by = auth.uid());

-- ratings: sinh viên chấm một lần cho cuộc hẹn của mình
drop policy if exists ratings_insert on public.ratings;
create policy ratings_insert on public.ratings for insert to authenticated
  with check (student_id = auth.uid()
    and exists (select 1 from public.bookings b where b.id = booking_id and b.student_id = auth.uid()));
drop policy if exists ratings_read on public.ratings;
create policy ratings_read on public.ratings for select to authenticated
  using (student_id = auth.uid() or public.my_role() = 'supervisor');

-- listener_reports: người lắng nghe báo cáo cuộc gọi của mình, một lần
drop policy if exists reports_insert on public.listener_reports;
create policy reports_insert on public.listener_reports for insert to authenticated
  with check (listener_id = auth.uid()
    and exists (select 1 from public.bookings b where b.id = booking_id and b.listener_id = auth.uid()));
drop policy if exists reports_read on public.listener_reports;
create policy reports_read on public.listener_reports for select to authenticated
  using (listener_id = auth.uid() or public.my_role() = 'supervisor');
