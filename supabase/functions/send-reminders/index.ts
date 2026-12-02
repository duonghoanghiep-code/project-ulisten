// ==========================================================================
// ULISTEN – gửi email xác nhận và nhắc lịch (Supabase Edge Function, gửi qua Resend)
// Supabase gọi hàm này mỗi 5 phút (pg_cron, xem supabase/email-reminders.sql), kèm header x-cron-secret.
// Mỗi lần chạy, với các lịch hẹn còn "booked" mà sinh viên có để lại email:
//   • chưa gửi xác nhận → gửi email xác nhận (một lần)
//   • còn ≤ 60 phút tới giờ hẹn và chưa nhắc → gửi email nhắc (một lần)
// Secrets cần đặt: RESEND_API_KEY, MAIL_FROM (ví dụ "ULISTEN <nhac-lich@ten-mien-cua-nhom.vn>"), CRON_SECRET, SITE_URL (tuỳ chọn).
// SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY có sẵn trong mọi Edge Function. Khoá service role bỏ qua quyền truy cập,
// nên chỉ dùng ở đây (máy chủ), không bao giờ ở trang web.
// Email cố ý kín đáo: không nhắc tới sức khoẻ tinh thần, phòng khi hộp thư dùng chung hoặc hiện trên màn hình khoá.
// ==========================================================================

const REMIND_BEFORE_MS = 60 * 60000;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Giờ Việt Nam, ví dụ "21:30 thứ Năm, 3/12"
export function vnTime(iso) {
  const d = new Date(iso), o = { timeZone: 'Asia/Ho_Chi_Minh' };
  const hm = new Intl.DateTimeFormat('vi-VN', { ...o, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
  const wd = new Intl.DateTimeFormat('vi-VN', { ...o, weekday: 'long' }).format(d);
  const dm = new Intl.DateTimeFormat('vi-VN', { ...o, day: 'numeric', month: 'numeric' }).format(d);
  return `${hm} ${wd}, ${dm}`;
}

// Việc cần làm cho một dòng (booking_contacts kèm bookings): 'confirm', 'remind' hoặc null
export function dueAction(row, now = Date.now()) {
  const b = row.bookings; if (!b || b.status !== 'booked') return null;
  const start = Date.parse(b.starts_at); if (!(start > now)) return null;
  if (start - now <= REMIND_BEFORE_MS && !row.reminded_at) return 'remind'; // sát giờ thì chỉ cần một email nhắc
  if (!row.confirmed_at) return 'confirm';
  return null;
}

export function buildEmail(kind, row, site) {
  const b = row.bookings, who = b.listeners?.display_name || 'người lắng nghe', when = vnTime(b.starts_at);
  const subject = kind === 'remind' ? `Nhắc lịch: ${when.split(' ')[0]} hôm nay với ${who}` : `Đã giữ lịch hẹn ${when}`;
  const lead = kind === 'remind'
    ? `Còn khoảng một tiếng nữa là tới lịch hẹn của bạn với ${who}, lúc ${when} (giờ Việt Nam).`
    : `ULISTEN đã giữ lịch hẹn của bạn với ${who} lúc ${when} (giờ Việt Nam), ${b.minutes} phút.`;
  const how = 'Mở ULISTEN trên đúng trình duyệt bạn đã dùng để đặt lịch, vào Phòng chờ và bấm "Vào cuộc gọi" (nút mở trước giờ hẹn 10 phút).';
  const lines = [`Chào ${b.nickname},`, lead, how, `Mã hẹn: ${b.call_code}. Bạn có thể huỷ trong Phòng chờ bất cứ lúc nào, không cần giải thích.`,
    'Nếu bạn đang gặp nguy hiểm tới tính mạng, hãy gọi 115 (hoặc số khẩn cấp nơi bạn ở) ngay.',
    'Cần hỗ trợ tâm lý gấp tại Việt Nam: Đường dây nóng Ngày Mai 096 306 1414 (13:00–20:30, thứ Tư – Chủ nhật).',
    'Bạn nhận email này vì đã để lại địa chỉ khi đặt lịch trên ULISTEN. Email chỉ dùng để nhắc lịch và để giảng viên giám sát liên hệ khi cần.'];
  const text = lines.join('\n\n') + (site ? `\n\n${site}/#/phong-cho` : '');
  const html = `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:15px;line-height:1.6;color:#2e261d;max-width:520px">`
    + lines.map((l, i) => `<p style="margin:0 0 14px${i === 1 ? ';font-weight:600' : ''}${i >= 4 ? ';font-size:13px;color:#62574a' : ''}">${esc(l)}</p>`).join('')
    + (site ? `<p style="margin:0 0 14px"><a href="${esc(site)}/#/phong-cho" style="color:#a8472c">Mở Phòng chờ ULISTEN</a></p>` : '') + '</div>';
  return { subject, text, html };
}

export async function handler(req, env = (k) => globalThis.Deno?.env.get(k), fetchImpl = fetch, now = Date.now()) {
  const secret = env('CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) return json({ error: 'unauthorized' }, 401);
  const url = env('SUPABASE_URL'), service = env('SUPABASE_SERVICE_ROLE_KEY'), resend = env('RESEND_API_KEY'), from = env('MAIL_FROM');
  if (!url || !service || !resend || !from) return json({ error: 'not_configured' }, 503);
  const site = (env('SITE_URL') || '').replace(/\/+$/, '');
  const db = (path, init = {}) => fetchImpl(`${url}/rest/v1/${path}`, { ...init, headers: { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json', ...(init.headers || {}) } });

  // Lịch hẹn còn tới, chưa xác nhận hoặc chưa nhắc (PostgREST: !inner để lọc theo cột của bảng bookings)
  const q = 'booking_contacts?select=booking_id,email,confirmed_at,reminded_at,bookings!inner(starts_at,minutes,status,nickname,call_code,listeners(display_name))'
    + `&bookings.status=eq.booked&bookings.starts_at=gt.${encodeURIComponent(new Date(now).toISOString())}&or=(confirmed_at.is.null,reminded_at.is.null)&limit=200`;
  const r = await db(q);
  // trả kèm mã lỗi của cơ sở dữ liệu (không chứa khoá) để dễ tìm nguyên nhân, ví dụ thiếu quyền bảng
  if (!r.ok) { const t = await r.text(); console.error('select', r.status, t); return json({ error: 'db', status: r.status, detail: t.slice(0, 300) }, 502); }
  const rows = await r.json();
  const sent = { confirm: 0, remind: 0 }, failed = [];
  for (const row of rows) {
    const kind = dueAction(row, now); if (!kind) continue;
    const mail = buildEmail(kind, row, site);
    const s = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${resend}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [row.email], subject: mail.subject, text: mail.text, html: mail.html }),
    }).catch(() => null);
    if (!s || !s.ok) { failed.push(row.booking_id); console.error('resend', s?.status, s && await s.text().catch(() => '')); continue; }
    // email nhắc cũng tính là đã xác nhận, để không gửi thêm email xác nhận sau đó
    const mark = kind === 'remind' ? { reminded_at: new Date(now).toISOString(), confirmed_at: row.confirmed_at || new Date(now).toISOString() } : { confirmed_at: new Date(now).toISOString() };
    const u = await db(`booking_contacts?booking_id=eq.${row.booking_id}`, { method: 'PATCH', body: JSON.stringify(mark), headers: { Prefer: 'return=minimal' } });
    if (!u.ok) console.error('mark', u.status, await u.text());
    sent[kind]++;
  }
  return json({ checked: rows.length, sent, failed: failed.length });
}

if (globalThis.Deno?.serve) Deno.serve(req => handler(req));
