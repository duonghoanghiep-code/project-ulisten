// Kiểm tra schema.sql + quyền truy cập trên Postgres chạy trong Node (PGlite), không cần Supabase.
// Chạy: npm i @electric-sql/pglite@0.2.17 && node supabase/test-schema.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite();
// Giả lập phần Supabase có sẵn: vai trò anon/authenticated, bảng auth.users, hàm auth.uid(), quyền mặc định
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
`);
// Dự án Supabase cũ tự cấp mọi quyền cho bảng mới, dự án mới thì không. TEST_LEGACY_GRANTS=1 để thử kiểu cũ.
if (process.env.TEST_LEGACY_GRANTS) await db.exec(`
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;`);
await db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));

const signup = async (nick) => (await db.query(`insert into auth.users (raw_user_meta_data) values ($1) returning id`, [{ nickname: nick }])).rows[0].id;
// Chạy câu lệnh với tư cách một người dùng (uid) hoặc khách (null)
async function as(uid, sql, params = []) {
  await db.exec(uid ? `set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);` : `set role anon; select set_config('request.jwt.claim.sub', '', false);`);
  try { return (await db.query(sql, params)).rows; } finally { await db.exec('reset role;'); }
}
const fails = async (p, re) => { await assert.rejects(p, re); };
let n = 0; const ok = (name) => console.log(`✓ ${++n}. ${name}`);

const s1 = await signup('Lan'), s2 = await signup('Nam'), li = await signup('Thu'), sup = await signup('GS');
assert.deepEqual((await db.query(`select role, nickname from profiles where id = $1`, [s1])).rows[0], { role: 'student', nickname: 'Lan' });
ok('đăng ký tạo hồ sơ student kèm nickname');

await fails(as(s1, `update profiles set role = 'supervisor' where id = $1`, [s1]), /permission denied/);
ok('sinh viên không tự nâng vai trò');
await as(s1, `update profiles set nickname = 'Lan Anh' where id = $1`, [s1]);
await as(s1, `update profiles set nickname = 'hack' where id = $1`, [s2]);
assert.equal((await db.query(`select nickname from profiles where id = $1`, [s2])).rows[0].nickname, 'Nam');
ok('chỉ sửa được nickname của chính mình');

// Quản trị viên gán vai trò (như hướng dẫn trong SETUP-SUPABASE.md)
await db.query(`update profiles set role = 'listener' where id = $1`, [li]);
await db.query(`insert into listeners (id, display_name, gender, year, province, town, topics) values ($1, 'Chị Thu', 'f', 3, 'hatinh', 'Hồng Lĩnh', '{Nhớ nhà}')`, [li]);
await db.query(`update profiles set role = 'supervisor' where id = $1`, [sup]);

assert.equal((await as(null, `select display_name from listeners`)).length, 1);
await fails(as(null, `select * from bookings`), /permission denied/);
ok('khách xem được người lắng nghe, không xem được lịch hẹn');

await fails(as(s1, `insert into listeners (id, display_name, province) values ($1, 'Fake', 'hanoi')`, [s1]), /permission denied/);
ok('sinh viên không tự biến mình thành người lắng nghe');

const t = new Date(Date.now() + 86400e3).toISOString(), t2 = new Date(Date.now() + 90000e3).toISOString();
await as(li, `insert into availability (listener_id, starts_at) values ($1, $2), ($1, $3)`, [li, t, t2]);
await fails(as(s1, `insert into availability (listener_id, starts_at) values ($1, $2)`, [li, t2]), /row-level security/);
assert.equal((await as(null, `select * from availability`)).length, 2);
ok('chỉ người lắng nghe mở khung giờ của mình; khách xem được khung giờ');

const [b1] = await as(s1, `insert into bookings (student_id, listener_id, nickname, starts_at) values ($1, $2, 'Lan', $3) returning id, call_code, minutes`, [s1, li, t]);
assert.match(b1.call_code, /^UL-[0-9A-F]{8}$/); assert.equal(b1.minutes, 20);
ok(`sinh viên đặt hẹn, nhận Call ID ${b1.call_code}`);

await fails(as(s2, `insert into bookings (student_id, listener_id, nickname, starts_at) values ($1, $2, 'Nam', $3)`, [s2, li, t]), /bookings_no_double|duplicate key/);
ok('không đặt trùng giờ đã có người đặt');
await fails(as(s2, `insert into bookings (student_id, listener_id, nickname, starts_at) values ($1, $2, 'Nam', $3)`, [s2, li, new Date(Date.now() + 99000e3).toISOString()]), /row-level security/);
ok('không đặt vào giờ người lắng nghe không mở');
await db.query(`insert into availability (listener_id, starts_at) values ($1, now() - interval '1 hour')`, [li]);
await fails(as(s2, `insert into bookings (student_id, listener_id, nickname, starts_at) select $1, $2, 'Nam', starts_at from availability where starts_at < now()`, [s2, li]), /row-level security/);
ok('không đặt vào giờ đã qua');
await fails(as(s2, `insert into bookings (student_id, listener_id, nickname, starts_at) values ($1, $2, 'Lan', $3)`, [s1, li, t2]), /row-level security/);
ok('không đặt hộ người khác');
await fails(as(s1, `insert into bookings (student_id, listener_id, nickname, starts_at, minutes) values ($1, $2, 'Lan', $3, 45)`, [s1, li, t2]), /check constraint/);
ok('thời lượng chỉ 15, 20 hoặc 30 phút');

assert.equal((await as(s2, `select * from bookings`)).length, 0);
assert.equal((await as(li, `select * from bookings`)).length, 1);
assert.equal((await as(sup, `select * from bookings`)).length, 1);
assert.equal((await as(li, `select * from profiles where id = $1`, [s1])).length, 0);
ok('sinh viên khác không thấy lịch; người lắng nghe và giám sát viên thấy; người lắng nghe không xem được hồ sơ sinh viên');

const busy = await as(null, `select * from busy_slots`);
assert.equal(busy.length, 1); assert.deepEqual(Object.keys(busy[0]).sort(), ['listener_id', 'starts_at']);
ok('khách thấy giờ đã kín, không thấy ai đặt');

const [al] = await as(li, `insert into safety_alerts (booking_id, raised_by, risk) values ($1, $2, 'Nói về ý định tự hại') returning id`, [b1.id, li]);
await fails(as(s2, `insert into safety_alerts (booking_id, raised_by, risk) values ($1, $2, 'x')`, [b1.id, s2]), /row-level security/);
const [full] = await as(sup, `select call_code, listener_id, student_id, call_starts_at, risk from safety_alerts_full where id = $1`, [al.id]);
assert.equal(full.call_code, b1.call_code); assert.equal(full.listener_id, li); assert.equal(full.student_id, s1); assert.ok(full.call_starts_at);
assert.equal((await as(s2, `select * from safety_alerts_full`)).length, 0);
ok('người lắng nghe gửi cảnh báo; giám sát viên nhận đủ Call ID, Listener ID, User ID, giờ gọi, nguy cơ; người ngoài không thấy');
await fails(as(li, `update safety_alerts set resolved_at = now(), resolved_by = $1 where id = $2 returning id`, [li, al.id]).then(r => { if (!r.length) throw new Error('row-level security: no rows'); }), /row-level security/);
await as(sup, `update safety_alerts set resolved_at = now(), resolved_by = $1, notes = 'Đã tiếp quản' where id = $2`, [sup, al.id]);
ok('chỉ giám sát viên đánh dấu đã xử lý cảnh báo');

const upd = await as(s1, `update bookings set status = 'completed' where id = $1 returning id`, [b1.id]).catch(e => e);
assert.ok(upd instanceof Error || upd.length === 0);
await as(li, `update bookings set status = 'completed' where id = $1`, [b1.id]);
ok('sinh viên không tự đánh dấu hoàn thành; người lắng nghe thì được');

await as(s1, `insert into ratings (booking_id, student_id, experience, listener_score, mood) values ($1, $2, 5, 4, 1)`, [b1.id, s1]);
await fails(as(s2, `insert into ratings (booking_id, student_id, listener_score) values ($1, $2, 1)`, [b1.id, s2]), /row-level security/);
await fails(as(s1, `insert into ratings (booking_id, student_id, listener_score) values ($1, $2, 1)`, [b1.id, s1]), /duplicate key/);
assert.equal(Number((await as(null, `select score from listener_scores`))[0].score), 4);
ok('sinh viên chấm điểm một lần cho cuộc gọi của mình; điểm trung bình công khai');

await as(li, `insert into listener_reports (booking_id, listener_id, completed, minutes, had_alert, survey) values ($1, $2, true, 20, true, '{"q1":"ok"}')`, [b1.id, li]);
assert.equal((await as(s1, `select * from listener_reports`)).length, 0);
ok('người lắng nghe báo cáo cuộc gọi; sinh viên không xem được');

const [b2] = await as(s2, `insert into bookings (student_id, listener_id, nickname, starts_at) values ($1, $2, 'Nam', $3) returning id`, [s2, li, t2]);
await as(s2, `update bookings set status = 'cancelled' where id = $1`, [b2.id]);
const [b3] = await as(s1, `insert into bookings (student_id, listener_id, nickname, starts_at) values ($1, $2, 'Lan', $3) returning id`, [s1, li, t2]);
assert.ok(b3.id);
assert.equal((await as(li, `update bookings set status = 'in_call' where id = $1 returning id`, [b2.id])).length, 0);
ok('sinh viên huỷ được; giờ đã huỷ đặt lại được; người lắng nghe không mở lại lịch đã huỷ');

assert.equal((await as(null, `select supervisor_on_duty() as d`))[0].d, false);
await fails(as(s1, `insert into supervisor_shifts (supervisor_id, starts_at, ends_at) values ($1, now(), now() + interval '2 hours')`, [s1]), /row-level security/);
await as(sup, `insert into supervisor_shifts (supervisor_id, starts_at, ends_at) values ($1, now() - interval '1 minute', now() + interval '2 hours')`, [sup]);
assert.equal((await as(null, `select supervisor_on_duty() as d`))[0].d, true);
ok('giám sát viên mở ca trực; hệ thống biết có người trực');

await db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
ok('chạy lại schema.sql lần hai không lỗi');
console.log(`\nTất cả ${n} kiểm tra đều đạt.`);
