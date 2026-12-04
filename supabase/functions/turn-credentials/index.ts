// ==========================================================================
// ULISTEN – tài khoản TURN tạm thời cho cuộc gọi (Supabase Edge Function, dùng Cloudflare TURN)
// TURN chuyển tiếp âm thanh khi hai máy không nối thẳng được (nhiều mạng 4G, Wi-Fi công ty, ký túc xá).
// Âm thanh vẫn mã hoá đầu cuối (WebRTC), máy chủ TURN không nghe được nội dung.
// Trang web gọi: sb.functions.invoke('turn-credentials') ngay trước khi nối cuộc gọi → { iceServers }.
// Chỉ cấp cho người có lịch hẹn quanh giờ hiện tại (sinh viên, người lắng nghe của lịch đó) hoặc giảng viên giám sát, admin:
// hàm hỏi lại bảng bookings bằng chính phiên của người gọi, nên quyền truy cập (RLS) quyết định ai thấy lịch nào.
// Secrets cần đặt: TURN_KEY_ID, TURN_KEY_API_TOKEN (Cloudflare → Realtime → TURN Server).
// SUPABASE_URL và SUPABASE_ANON_KEY có sẵn trong mọi Edge Function.
// ==========================================================================

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const TTL = 4 * 3600; // tài khoản hết hạn sau 4 giờ: đủ cho một cuộc gọi, hạn chế bị lấy đi dùng lại
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// Chuẩn hoá danh sách máy chủ Cloudflare trả về. Bỏ địa chỉ cổng 53: trình duyệt hay bị chặn ở cổng này và chờ tới hết giờ.
export function iceList(data) {
  const raw = data?.iceServers, list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list.map(s => ({ ...s, urls: [].concat(s?.urls || []).filter(u => typeof u === 'string' && !/:53(\?|$)/.test(u)) })).filter(s => s.urls.length);
}

export async function handler(req, env = (k) => globalThis.Deno?.env.get(k), fetchImpl = fetch, now = Date.now()) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const keyId = env('TURN_KEY_ID'), token = env('TURN_KEY_API_TOKEN'), url = env('SUPABASE_URL'), anon = env('SUPABASE_ANON_KEY');
  if (!keyId || !token || !url || !anon) return json({ error: 'not_configured' }, 503);
  const auth = req.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+$/.test(auth)) return json({ error: 'unauthorized' }, 401);

  // Có lịch hẹn bắt đầu trong khoảng 60 phút trước tới 15 phút tới (nút gọi mở trước 10 phút; giảng viên có thể vào muộn)
  const iso = ms => encodeURIComponent(new Date(ms).toISOString());
  const q = `bookings?select=id&status=in.(booked,in_call)&starts_at=gte.${iso(now - 60 * 60000)}&starts_at=lte.${iso(now + 15 * 60000)}&limit=1`;
  const b = await fetchImpl(`${url}/rest/v1/${q}`, { headers: { apikey: anon, Authorization: auth } }).catch(() => null);
  if (!b || !b.ok) return json({ error: 'unauthorized' }, 401); // phiên sai, hết hạn, hoặc khách chưa có phiên
  const rows = await b.json().catch(() => []);
  if (!Array.isArray(rows) || !rows.length) return json({ error: 'no_call' }, 403);

  const r = await fetchImpl(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: TTL }),
  }).catch(() => null);
  if (!r || !r.ok) { const t = r ? await r.text().catch(() => '') : 'network'; console.error('cloudflare', r?.status, t); return json({ error: 'upstream', status: r?.status || 0, detail: t.slice(0, 300) }, 502); }
  const iceServers = iceList(await r.json().catch(() => null));
  if (!iceServers.length) return json({ error: 'empty' }, 502);
  return json({ iceServers });
}

if (globalThis.Deno?.serve) Deno.serve(req => handler(req));
