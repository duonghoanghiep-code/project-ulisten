// ==========================================================================
// ULISTEN – trợ lý AI (Supabase Edge Function, gọi Gemini API của Google)
// Khoá Gemini nằm ở máy chủ (secret GEMINI_API_KEY), không bao giờ xuống trình duyệt.
// Trang web gọi: sb.functions.invoke('assistant', { body: { mode, history, context } })
//   mode: 'intake' (ngoài ca trực), 'inshift' (trong ca trực), 'queue' (đang chờ người lắng nghe)
//   history: [{ role: 'user' | 'model', text }] – tối đa 12 tin, mỗi tin tối đa 500 ký tự
//   context: { next, sos } – ca trống gần nhất và số khẩn cấp theo nơi sinh viên ở (chỉ để trả lời, không lưu)
// Trả về: { reply }. Lỗi thì trả { error } và trang web tự quay về trả lời theo từ khoá.
// Không lưu tin nhắn ở đâu cả. Viết bằng JavaScript thuần trong file .ts để Node chạy được bài kiểm tra.
// ==========================================================================

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const MAX_TURNS = 12, MAX_CHARS = 500;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// shortcut: giới hạn theo IP chỉ trong bộ nhớ của từng máy chạy hàm (mất khi hàm khởi động lại), đủ chặn gửi dồn; muốn chặt hơn thì lưu vào bảng
const hits = new Map();
export function rateLimited(ip, now = Date.now(), limit = 30, windowMs = 10 * 60000) {
  const list = (hits.get(ip) || []).filter(t => now - t < windowMs);
  list.push(now); hits.set(ip, list);
  return list.length > limit;
}

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export function systemPrompt(mode, context = {}) {
  const sos = clip(context.sos, 120) || 'Việt Nam: 115 (cấp cứu) · 113 (công an)';
  const next = clip(context.next, 160);
  const hours = /^\d\d:\d\d – \d\d:\d\d$/.test(context.hours || '') ? context.hours : '20:00 – 23:00';
  const rules = [
    'Bạn là trợ lý tự động của ULISTEN – đường dây lắng nghe dành cho sinh viên học xa nhà, kết nối các bạn với người lắng nghe cùng quê qua cuộc gọi trên web.',
    'Xưng "mình", gọi người dùng là "bạn". Trả lời bằng tiếng Việt, ấm áp, ngắn gọn: tối đa 3–4 câu, không dùng markdown hay gạch đầu dòng.',
    'Bạn là AI, không phải người lắng nghe. Không chẩn đoán, không tư vấn tâm lý hay y tế, không kê đơn, không hứa hẹn điều ULISTEN không làm.',
    `Nếu người dùng có dấu hiệu nguy hiểm tới tính mạng (muốn tự hại, tự tử, đang bị bạo lực, khủng hoảng nặng): ngay câu đầu tiên hãy nói họ gọi số khẩn cấp (${sos}) và bấm nút đỏ "Mình cần giúp ngay" trên trang. Không trì hoãn, không hỏi thêm trước khi đưa số.`,
    'Không hỏi và không ghi nhận họ tên thật, số điện thoại, địa chỉ hay trường lớp cụ thể của người dùng.',
    `Thông tin dịch vụ: ca trực mỗi ngày ${hours} giờ Việt Nam; đặt lịch trước tối đa 7 tối; mỗi cuộc gọi 15, 20 hoặc 30 phút; không cần tài khoản, chỉ cần biệt danh; email không bắt buộc; cuộc gọi không ghi âm; luôn có giảng viên giám sát trong ca.`,
    next ? `Ca còn trống gần nhất: ${next}. Có thể gợi ý ca này; người dùng bấm nút "Đặt lịch ca gần nhất" trong khung chat để đặt.` : 'Hiện chưa biết ca trống gần nhất; hướng dẫn người dùng mở bản đồ, chọn quê và chọn giờ.',
  ];
  if (mode === 'queue') rules.push('Người dùng đang chờ trong ca trực vì mọi người lắng nghe đều bận. Bạn được trò chuyện nhẹ nhàng trong lúc chờ: lắng nghe ngắn, phản hồi đồng cảm, có thể gợi ý thở chậm (hít 4 nhịp, giữ 4, thở ra 6). Nhắc rằng người lắng nghe thật sẽ sớm rảnh. Không đóng vai chuyên gia, không đào sâu chuyện riêng.');
  else if (mode === 'inshift') rules.push('Đang trong giờ trực. Chỉ hỗ trợ xem giờ trống và cách đặt lịch; nếu người dùng muốn tâm sự, khuyến khích họ đặt lịch hoặc bấm "Nói chuyện ngay" để nói với người lắng nghe thật.');
  else rules.push('Đang ngoài giờ trực. Bạn CHỈ tiếp nhận: giải thích giờ mở cửa, cách đặt lịch và gợi ý ca gần nhất. Không trò chuyện tâm sự: nếu người dùng muốn kể chuyện, nhẹ nhàng nói rằng ngoài giờ trực bạn chỉ hỗ trợ đặt lịch và mời họ đặt ca gần nhất để nói với người lắng nghe thật.');
  return rules.join('\n');
}

// Chuyển lịch sử trò chuyện sang định dạng Gemini; bỏ tin rỗng, cắt độ dài, bảo đảm tin cuối là của người dùng
export function toContents(history) {
  if (!Array.isArray(history)) return null;
  const msgs = history.slice(-MAX_TURNS).map(m => ({ role: m?.role === 'model' ? 'model' : 'user', text: clip(m?.text, MAX_CHARS) })).filter(m => m.text);
  while (msgs.length && msgs[0].role === 'model') msgs.shift(); // Gemini cần bắt đầu bằng người dùng
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return null;
  return msgs.map(m => ({ role: m.role, parts: [{ text: m.text }] }));
}

export async function handler(req, env = (k) => globalThis.Deno?.env.get(k), fetchImpl = fetch) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const key = env('GEMINI_API_KEY');
  if (!key) return json({ error: 'not_configured' }, 503);
  const ip = (req.headers.get('x-forwarded-for') || 'x').split(',')[0].trim();
  if (rateLimited(ip)) return json({ error: 'rate_limited' }, 429);
  let body; try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
  const contents = toContents(body?.history);
  if (!contents) return json({ error: 'bad_history' }, 400);
  const mode = ['intake', 'inshift', 'queue'].includes(body?.mode) ? body.mode : 'intake';
  const model = env('GEMINI_MODEL') || 'gemini-2.5-flash';
  const r = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt(mode, body?.context) }] },
      contents,
      // dòng 2.5 Flash mặc định "suy nghĩ" trước và phần đó tính vào giới hạn token: tắt đi cho câu trả lời ngắn
      generationConfig: { temperature: 0.6, maxOutputTokens: 800, ...(/2\.5-flash/.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {}) },
    }),
  }).catch(() => null);
  if (!r || !r.ok) {
    // trả kèm mã và câu báo lỗi của Gemini (không chứa khoá), ví dụ khoá sai, model không tồn tại, hết hạn mức
    const t = r ? await r.text().catch(() => '') : 'network'; console.error('gemini', r?.status, t);
    let detail = t; try { detail = JSON.parse(t)?.error?.message || t; } catch {}
    return json({ error: 'upstream', status: r?.status || 0, detail: String(detail).slice(0, 300) }, 502);
  }
  const data = await r.json().catch(() => null);
  const reply = clip((data?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join(' '), 1200);
  if (!reply) return json({ error: 'empty' }, 502); // ví dụ bị bộ lọc an toàn của Gemini chặn
  return json({ reply });
}

if (globalThis.Deno?.serve) Deno.serve(req => handler(req));
