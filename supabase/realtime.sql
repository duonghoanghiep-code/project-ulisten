-- ==========================================================================
-- ULISTEN – quyền dùng kênh cuộc gọi (Supabase Realtime, kênh riêng tư)
-- Chạy trong Supabase → SQL Editor, SAU schema.sql. Chạy lại an toàn.
--
-- Cuộc gọi là âm thanh nối thẳng giữa hai trình duyệt (WebRTC), không đi qua máy chủ
-- và không được ghi âm. Supabase chỉ chuyển vài tin nhắn để hai bên tìm thấy nhau,
-- trên kênh tên 'call:<id lịch hẹn>'. Chỉ sinh viên và người lắng nghe của lịch hẹn đó
-- (và giám sát viên) được gửi/nhận trên kênh.
-- ==========================================================================

create or replace function public.can_join_call(topic text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.bookings b
    where 'call:' || b.id::text = topic
      and b.status in ('booked', 'in_call')
      and (b.student_id = auth.uid() or b.listener_id = auth.uid() or public.my_role() = 'supervisor')
  )
$$;

drop policy if exists call_receive on realtime.messages;
create policy call_receive on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and public.can_join_call(realtime.topic()));

drop policy if exists call_send on realtime.messages;
create policy call_send on realtime.messages for insert to authenticated
  with check (realtime.messages.extension = 'broadcast' and public.can_join_call(realtime.topic()));
