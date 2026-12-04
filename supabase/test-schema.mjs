// Kiểm tra schema.sql + quyền truy cập trên Postgres chạy trong Node (PGlite), không cần Supabase.
// Chạy: npm i @electric-sql/pglite@0.2.17 && node supabase/test-schema.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite();
// Giả lập phần Supabase có sẵn: vai trò anon/authenticated, bảng auth.users, hàm auth.uid(), quyền mặc định
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}', last_sign_in_at timestamptz,
    is_anonymous boolean not null default false, instance_id uuid, aud text, role text, encrypted_password text, email_confirmed_at timestamptz,
    confirmation_token text, recovery_token text, email_change_token_new text, email_change text, raw_app_meta_data jsonb, created_at timestamptz, updated_at timestamptz);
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
ok('sinh viên khác không thấy lịch; người lắng nghe và giảng viên giám sát thấy; người lắng nghe không xem được hồ sơ sinh viên');

const busy = await as(null, `select * from busy_slots`);
assert.equal(busy.length, 1); assert.deepEqual(Object.keys(busy[0]).sort(), ['listener_id', 'starts_at']);
ok('khách thấy giờ đã kín, không thấy ai đặt');

const [al] = await as(li, `insert into safety_alerts (booking_id, raised_by, risk) values ($1, $2, 'Nói về ý định tự hại') returning id`, [b1.id, li]);
await fails(as(s2, `insert into safety_alerts (booking_id, raised_by, risk) values ($1, $2, 'x')`, [b1.id, s2]), /row-level security/);
const [full] = await as(sup, `select call_code, listener_id, student_id, call_starts_at, risk from safety_alerts_full where id = $1`, [al.id]);
assert.equal(full.call_code, b1.call_code); assert.equal(full.listener_id, li); assert.equal(full.student_id, s1); assert.ok(full.call_starts_at);
assert.equal((await as(s2, `select * from safety_alerts_full`)).length, 0);
ok('người lắng nghe gửi cảnh báo; giảng viên giám sát nhận đủ Call ID, Listener ID, User ID, giờ gọi, nguy cơ; người ngoài không thấy');
await fails(as(li, `update safety_alerts set resolved_at = now(), resolved_by = $1 where id = $2 returning id`, [li, al.id]).then(r => { if (!r.length) throw new Error('row-level security: no rows'); }), /row-level security/);
await as(sup, `update safety_alerts set resolved_at = now(), resolved_by = $1, notes = 'Đã tiếp quản' where id = $2`, [sup, al.id]);
ok('chỉ giảng viên giám sát đánh dấu đã xử lý cảnh báo');

const upd = await as(s1, `update bookings set status = 'completed' where id = $1 returning id`, [b1.id]).catch(e => e);
assert.ok(upd instanceof Error || upd.length === 0);
await as(li, `update bookings set status = 'completed' where id = $1`, [b1.id]);
ok('sinh viên không tự đánh dấu hoàn thành; người lắng nghe thì được');

await as(s1, `insert into ratings (booking_id, student_id, experience, listener_score, mood, mood_before) values ($1, $2, 5, 4, 1, -1)`, [b1.id, s1]);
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

// email tự nguyện khi đặt lịch: chỉ sinh viên đó và giảng viên giám sát, admin đọc được; người lắng nghe không thấy
await as(s1, `insert into booking_contacts (booking_id, email) values ($1, 'lan@vidu.com')`, [b3.id]);
await fails(as(s2, `insert into booking_contacts (booking_id, email) values ($1, 'x@vidu.com')`, [b3.id]), /row-level security|duplicate key/);
await fails(as(s1, `insert into booking_contacts (booking_id, email) values ($1, 'khong-phai-email')`, [b1.id]), /check constraint/);
assert.equal((await as(li, `select * from booking_contacts`)).length, 0);
assert.equal((await as(s2, `select * from booking_contacts`)).length, 0);
assert.equal((await as(s1, `select email from booking_contacts`))[0].email, 'lan@vidu.com');
assert.equal((await as(sup, `select email from booking_contacts where booking_id = $1`, [b3.id]))[0].email, 'lan@vidu.com');
await fails(as(null, `select * from booking_contacts`), /permission denied/);
await fails(as(s1, `insert into booking_contacts (booking_id, email, reminded_at) values ($1, 'lan@vidu.com', now())`, [b1.id]), /permission denied/);
await fails(as(s1, `update booking_contacts set reminded_at = now() where booking_id = $1`, [b3.id]), /permission denied/);
// hàm send-reminders (vai trò service_role) đọc email kèm lịch hẹn, tên người lắng nghe và ghi lúc đã gửi
await db.exec('set role service_role;');
try {
  const due = (await db.query(`select c.email, b.call_code, l.display_name from booking_contacts c join bookings b on b.id = c.booking_id join listeners l on l.id = b.listener_id where c.booking_id = $1`, [b3.id])).rows;
  assert.equal(due[0].email, 'lan@vidu.com');
  await db.query(`update booking_contacts set confirmed_at = now(), reminded_at = now() where booking_id = $1`, [b3.id]);
  await assert.rejects(db.query(`update booking_contacts set email = 'x@y.vn' where booking_id = $1`, [b3.id]), /permission denied/);
} finally { await db.exec('reset role;'); }
await db.query(`update booking_contacts set confirmed_at = null, reminded_at = null where booking_id = $1`, [b3.id]);
ok('email đặt lịch: sinh viên và giảng viên giám sát xem được; người lắng nghe, người khác, khách thì không; hàm gửi email đọc được và chỉ ghi được lúc đã gửi');

await fails(as(s1, `insert into ratings (booking_id, student_id, listener_score) values ($1, $2, 1)`, [b3.id, s1]), /row-level security/);
await fails(as(s2, `insert into ratings (booking_id, student_id, listener_score) values ($1, $2, 1)`, [b2.id, s2]), /row-level security/);
ok('không chấm điểm được lịch hẹn chưa gọi hoặc đã huỷ');

assert.equal((await as(null, `select supervisor_on_duty() as d`))[0].d, false);
await fails(as(s1, `insert into supervisor_shifts (supervisor_id, starts_at, ends_at) values ($1, now(), now() + interval '2 hours')`, [s1]), /row-level security/);
await as(sup, `insert into supervisor_shifts (supervisor_id, starts_at, ends_at) values ($1, now() - interval '1 minute', now() + interval '2 hours')`, [sup]);
assert.equal((await as(null, `select supervisor_on_duty() as d`))[0].d, true);
ok('giảng viên giám sát mở ca trực; hệ thống biết có người trực');

// bắt đầu cuộc gọi cần giảng viên giám sát đang trực; kết thúc ca khi còn cuộc gọi thì "đang đóng ca"
await db.query(`update supervisor_shifts set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 minute'`); // tạm không còn ai trực
assert.equal((await as(li, `select shift_state() as s`))[0].s, 'off');
await fails(as(li, `update bookings set status = 'in_call' where id = $1`, [b3.id]), /row-level security/);
await as(sup, `insert into supervisor_shifts (supervisor_id, starts_at, ends_at) values ($1, now() - interval '1 minute', now() + interval '2 hours')`, [sup]);
await as(li, `update bookings set status = 'in_call' where id = $1`, [b3.id]);
assert.equal((await as(li, `select calls_in_progress() as n`))[0].n, 1);
await fails(as(li, `select end_my_shift()`), /giảng viên giám sát hoặc admin/);
assert.equal((await as(sup, `select end_my_shift() as r`))[0].r, 'closing');
assert.equal((await as(li, `select shift_state() as s`))[0].s, 'closing');
assert.equal((await as(null, `select supervisor_on_duty() as d`))[0].d, false);
await as(li, `update bookings set status = 'completed' where id = $1`, [b3.id]); // cuộc gọi đang diễn ra vẫn kết thúc bình thường
assert.equal((await as(sup, `select end_my_shift() as r`))[0].r, 'ended');
assert.equal((await as(null, `select shift_state() as s`))[0].s, 'off');
await as(sup, `insert into supervisor_shifts (supervisor_id, starts_at, ends_at) values ($1, now() - interval '1 minute', now() + interval '2 hours')`, [sup]);
assert.equal((await as(sup, `select end_my_shift() as r`))[0].r, 'ended'); // không có cuộc gọi nào: đóng ngay
await as(sup, `insert into supervisor_shifts (supervisor_id, starts_at, ends_at) values ($1, now() - interval '1 minute', now() + interval '2 hours')`, [sup]);
assert.equal((await as(null, `select supervisor_on_duty() as d`))[0].d, true);
ok('chỉ mở cuộc gọi mới khi có giảng viên giám sát trực; kết thúc ca khi còn cuộc gọi thì ngừng nhận cuộc gọi mới và đóng sau khi cuộc gọi xong');

// ---------- loại tài khoản khi đăng ký và admin duyệt ----------
const signupAs = async (email, meta) => (await db.query(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [email, meta])).rows[0].id;
const prof = async id => (await db.query(`select role::text, status from profiles where id = $1`, [id])).rows[0];
const st = await signupAs('sv@x.vn', { nickname: 'SV' });
assert.deepEqual(await prof(st), { role: 'student', status: 'active' });
assert.equal((await db.query(`select count(*)::int c from role_requests where user_id = $1`, [st])).rows[0].c, 0);
ok('đăng ký sinh viên: dùng được ngay, không có yêu cầu');

const app = { display_name: 'Anh Nam', gender: 'm', year: '3', province: 'nghean', town: 'Vinh', topics: ['Nhớ nhà', 'Việc học'], intro: 'Người Nghệ, nghe kỹ.' };
const ln = await signupAs('nam@x.vn', { nickname: 'Nam', requested_role: 'listener', application: app });
const sp = await signupAs('gs@x.vn', { nickname: 'GS2', requested_role: 'supervisor', application: { full_name: 'Trần B', org: 'Phòng CTSV' } });
const hk = await signupAs('hack@x.vn', { nickname: 'H', requested_role: 'admin' });
assert.deepEqual(await prof(ln), { role: 'student', status: 'pending' });
assert.deepEqual(await prof(sp), { role: 'student', status: 'pending' });
assert.deepEqual(await prof(hk), { role: 'student', status: 'active' });
const rq = (await db.query(`select id, email, requested_role, details from role_requests where user_id = $1`, [ln])).rows[0];
assert.equal(rq.email, 'nam@x.vn'); assert.equal(rq.requested_role, 'listener'); assert.equal(rq.details.display_name, 'Anh Nam');
ok('đăng ký người lắng nghe/giảng viên giám sát: chờ duyệt, yêu cầu có email và hồ sơ; xin làm admin chỉ thành sinh viên');

const t3 = new Date(Date.now() + 95000e3).toISOString();
await as(li, `insert into availability (listener_id, starts_at) values ($1, $2)`, [li, t3]);
await fails(as(ln, `insert into bookings (student_id, listener_id, nickname, starts_at) values ($1, $2, 'Nam', $3)`, [ln, li, t3]), /row-level security/);
ok('tài khoản chờ duyệt không đặt hẹn được');

assert.equal((await as(ln, `select * from role_requests`)).length, 1);
assert.equal((await as(s1, `select * from role_requests`)).length, 0);
await fails(as(ln, `update role_requests set status = 'approved' where user_id = $1`, [ln]), /permission denied/);
await fails(as(ln, `insert into role_requests (user_id, requested_role) values ($1, 'supervisor')`, [ln]), /permission denied/);
ok('người xin chỉ xem yêu cầu của mình, không tự duyệt hay tạo yêu cầu được');

await fails(as(sup, `select decide_request($1, true)`, [rq.id]), /Chỉ admin/);
assert.equal((await as(sup, `select * from admin_users()`)).length, 0);
ok('giảng viên giám sát không duyệt được và không xem được danh sách tài khoản');

const ad = await signupAs('admin@x.vn', { nickname: 'Admin' });
await db.query(`update profiles set role = 'admin' where id = $1`, [ad]); // như make-admin.sql
await as(ad, `select decide_request($1, true)`, [rq.id]);
assert.deepEqual(await prof(ln), { role: 'listener', status: 'active' });
const lrow = (await db.query(`select display_name, gender, year, province, town, topics, intro, active from listeners where id = $1`, [ln])).rows[0];
assert.deepEqual(lrow, { display_name: 'Anh Nam', gender: 'm', year: 3, province: 'nghean', town: 'Vinh', topics: ['Nhớ nhà', 'Việc học'], intro: 'Người Nghệ, nghe kỹ.', active: true });
assert.equal((await db.query(`select status from role_requests where id = $1`, [rq.id])).rows[0].status, 'approved');
await fails(as(ad, `select decide_request($1, false)`, [rq.id]), /không còn chờ duyệt/);
ok('admin duyệt người lắng nghe: thành listener, hồ sơ tạo từ thông tin đăng ký; không duyệt lại được');

await as(ln, `insert into availability (listener_id, starts_at) values ($1, $2)`, [ln, t3]);
ok('người lắng nghe vừa được duyệt mở khung giờ được');

const rq2 = (await db.query(`select id from role_requests where user_id = $1`, [sp])).rows[0].id;
await as(ad, `select decide_request($1, false, 'Chưa đủ thông tin')`, [rq2]);
assert.deepEqual(await prof(sp), { role: 'student', status: 'rejected' });
assert.equal((await as(sp, `select reason from role_requests`))[0].reason, 'Chưa đủ thông tin');
ok('admin từ chối: tài khoản bị từ chối, người xin xem được lý do');

const users = await as(ad, `select email, role, status from admin_users()`);
assert.ok(users.some(u => u.email === 'nam@x.vn' && u.role === 'listener'));
assert.equal((await as(ad, `select * from bookings`)).length, (await db.query(`select * from bookings`)).rows.length);
ok('admin xem được mọi tài khoản (kèm email) và mọi lịch hẹn');

// sinh viên đặt lịch bằng phiên ẩn danh: là sinh viên dùng được ngay, không hiện trong danh sách tài khoản của admin
const anon = (await db.query(`insert into auth.users (is_anonymous, raw_user_meta_data) values (true, '{"nickname":"Mây"}') returning id`)).rows[0].id;
assert.deepEqual(await prof(anon), { role: 'student', status: 'active' });
const t4 = new Date(Date.now() + 95000e3).toISOString();
await as(li, `insert into availability (listener_id, starts_at) values ($1, $2)`, [li, t4]);
const [ba] = await as(anon, `insert into bookings (student_id, listener_id, nickname, starts_at) values ($1, $2, 'Mây', $3) returning id`, [anon, li, t4]);
assert.ok(ba.id);
assert.ok(!(await as(ad, `select id from admin_users()`)).some(u => u.id === anon));
await db.query(`update bookings set status = 'cancelled' where id = $1`, [ba.id]);
ok('phiên ẩn danh đặt được lịch và không lẫn vào danh sách tài khoản');

// admin trực thay giảng viên giám sát: vào ca, xử lý cảnh báo; người khác vẫn không làm được
const [adShift] = await as(ad, `insert into supervisor_shifts (supervisor_id, starts_at, ends_at) values ($1, now(), now() + interval '1 hour') returning id`, [ad]);
assert.equal((await as(null, `select supervisor_on_duty() as d`))[0].d, true);
assert.equal((await as(ad, `update safety_alerts set notes = 'Admin xem lại', resolved_by = $1 where id = $2 returning id`, [ad, al.id])).length, 1);
await fails(as(ln, `insert into supervisor_shifts (supervisor_id, starts_at, ends_at) values ($1, now(), now() + interval '1 hour')`, [ln]), /row-level security/);
assert.equal((await as(ln, `update safety_alerts set notes = 'x', resolved_by = $1 where id = $2 returning id`, [ln, al.id])).length, 0);
await db.query(`delete from supervisor_shifts where id = $1`, [adShift.id]);
await db.query(`update safety_alerts set resolved_by = $1, notes = 'Đã tiếp quản' where id = $2`, [sup, al.id]); // trả lại cho các kiểm tra sau
ok('admin vào ca và xử lý cảnh báo được; người lắng nghe thì không');

await as(ad, `select admin_set_role($1, 'student')`, [ln]);
assert.deepEqual(await prof(ln), { role: 'student', status: 'active' });
assert.equal((await db.query(`select active from listeners where id = $1`, [ln])).rows[0].active, false);
assert.equal((await as(null, `select * from listeners where id = $1`, [ln])).length, 0);
await as(ad, `select admin_set_role($1, 'listener')`, [ln]);
assert.equal((await db.query(`select active from listeners where id = $1`, [ln])).rows[0].active, true);
await fails(as(ad, `select admin_set_role($1, 'listener')`, [s1]), /chưa có hồ sơ/);
await fails(as(ad, `select admin_set_role($1, 'student')`, [ad]), /chính mình/);
await fails(as(s1, `select admin_set_role($1, 'admin')`, [s1]), /Chỉ admin/);
ok('admin gỡ và trả quyền người lắng nghe (giữ hồ sơ); không tự đổi vai trò mình; người khác không gọi được');

// người lắng nghe bị gỡ quyền không tự bật lại hồ sơ, không mở giờ; sinh viên không đặt được với hồ sơ đã ẩn
await as(ad, `select admin_set_role($1, 'student')`, [ln]);
assert.equal(await (async () => (await db.query(`select count(*)::int c from availability where listener_id = $1 and starts_at > now()`, [ln])).rows[0].c)(), 0);
assert.equal((await as(ln, `update listeners set active = true where id = $1 returning id`, [ln])).length, 0);
assert.equal((await db.query(`select active from listeners where id = $1`, [ln])).rows[0].active, false);
await fails(as(ln, `insert into availability (listener_id, starts_at) values ($1, $2)`, [ln, t3]), /row-level security/);
await db.query(`insert into availability (listener_id, starts_at) values ($1, $2)`, [ln, t3]); // giờ cũ còn sót lại
await fails(as(s1, `insert into bookings (student_id, listener_id, nickname, starts_at) values ($1, $2, 'Lan', $3)`, [s1, ln, t3]), /row-level security/);
await as(ad, `select admin_set_role($1, 'listener')`, [ln]);
ok('gỡ quyền người lắng nghe: xoá giờ sắp tới, họ không tự bật lại hồ sơ hay mở giờ, không ai đặt được với hồ sơ đã ẩn');

// ---------- giờ trực do admin chỉnh ----------
assert.deepEqual(await as(null, `select open_min, close_min from shift_hours`), [{ open_min: 1200, close_min: 1380 }]);
assert.equal((await as(s1, `update shift_hours set open_min = 600 returning id`)).length, 0);
assert.equal((await as(sup, `update shift_hours set open_min = 600 returning id`)).length, 0);
await fails(as(ad, `update shift_hours set open_min = 1400`), /check/);
await fails(as(ad, `update shift_hours set open_min = 615`), /check/);
await fails(as(ad, `insert into shift_hours (id) values (false)`), /permission denied/);
assert.equal((await as(ad, `update shift_hours set open_min = 840, close_min = 1020 returning id`)).length, 1);
assert.deepEqual(await as(null, `select open_min, close_min from shift_hours`), [{ open_min: 840, close_min: 1020 }]);
await db.query(`update shift_hours set open_min = 1200, close_min = 1380`);
ok('giờ trực: ai cũng đọc được, chỉ admin sửa, giờ mở phải trước giờ đóng và theo bước 30 phút');

// ---------- admin xoá tài khoản ----------
const count = async (sql, p = []) => (await db.query(`select count(*)::int c from ${sql}`, p)).rows[0].c;
await fails(as(sup, `select admin_delete_user($1)`, [s2]), /Chỉ admin/);
await fails(as(s1, `select admin_delete_user($1)`, [s2]), /Chỉ admin/);
await fails(as(ad, `select admin_delete_user($1)`, [ad]), /chính mình/);
await fails(as(ad, `select admin_delete_user($1)`, ['00000000-0000-0000-0000-000000000000']), /Không tìm thấy/);
ok('chỉ admin xoá được tài khoản, không tự xoá mình, báo rõ khi không có tài khoản');

// giảng viên giám sát từng xử lý cảnh báo và có ca trực: cảnh báo vẫn giữ, chỉ bỏ tên người xử lý
assert.equal(await count(`safety_alerts where resolved_by = $1`, [sup]), 1);
await as(ad, `select admin_delete_user($1)`, [sup]);
assert.equal(await count(`auth.users where id = $1`, [sup]), 0);
assert.equal(await count(`profiles where id = $1`, [sup]), 0);
assert.equal(await count(`supervisor_shifts`), 0);
assert.equal(await count(`safety_alerts where id = $1 and resolved_by is null and notes = 'Đã tiếp quản'`, [al.id]), 1);
ok('xoá giảng viên giám sát: mất tài khoản và ca trực, cảnh báo đã xử lý vẫn còn');

// người lắng nghe có lịch hẹn, cảnh báo, đánh giá, báo cáo, khung giờ
const before = { bookings: await count(`bookings`), mine: await count(`bookings where listener_id = $1`, [li]), lnSlots: await count(`availability where listener_id = $1`, [ln]) };
assert.ok(before.mine >= 3);
await as(ad, `select admin_delete_user($1)`, [li]);
assert.equal(await count(`auth.users where id = $1`, [li]), 0);
assert.equal(await count(`listeners where id = $1`, [li]), 0);
assert.equal(await count(`availability where listener_id = $1`, [li]), 0);
assert.equal(await count(`bookings where listener_id = $1`, [li]), 0);
assert.equal(await count(`bookings`), before.bookings - before.mine);
assert.equal(await count(`safety_alerts`), 0); assert.equal(await count(`ratings`), 0); assert.equal(await count(`listener_reports`), 0);
assert.equal(await count(`profiles where id in ($1, $2)`, [s1, s2]), 2);
assert.equal(await count(`availability where listener_id = $1`, [ln]), before.lnSlots);
ok('xoá người lắng nghe: mất lịch hẹn của họ kèm cảnh báo, đánh giá, báo cáo; sinh viên và người lắng nghe khác giữ nguyên');

await as(ad, `select admin_delete_user($1)`, [sp]);
assert.equal(await count(`role_requests where user_id = $1`, [sp]), 0);
assert.equal(await count(`profiles where id = $1`, [ad]), 1);
ok('xoá người xin bị từ chối: mất cả yêu cầu; admin vẫn còn');

await db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
ok('chạy lại schema.sql lần hai không lỗi');

// người lắng nghe mẫu đủ 3 miền
const seed = readFileSync(new URL('./seed-demo.sql', import.meta.url), 'utf8');
await db.exec(seed); await db.exec(seed); // chạy lại an toàn
const demo = await as(null, `select display_name, province, hobbies, intro from listeners where id::text like '00000000-0000-4000-8000-00000000d00%'`);
assert.deepEqual(demo.map(d => d.province).sort(), ['hcm', 'hue', 'laocai']);
const hamy = demo.find(d => d.display_name === 'Hà My');
assert.deepEqual(hamy.hobbies, ['Nghe nhạc ballad', 'Đi dạo chiều', 'Đọc truyện']);
assert.ok(hamy.intro.startsWith('Mình cũng từng trải qua những tối nhớ nhà'));
assert.equal(await count(`availability where listener_id = '00000000-0000-4000-8000-00000000d001'`), 180);
assert.equal(await count(`availability where listener_id = '00000000-0000-4000-8000-00000000d001' and to_char(starts_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI') = '20:00'`), 30);
assert.equal(await count(`profiles where role = 'listener' and id::text like '00000000-0000-4000-8000-00000000d00%'`), 3);
ok('dữ liệu mẫu: 3 người lắng nghe ở Lào Cai, Huế, TP.HCM, mỗi người mở 6 giờ mỗi tối trong 30 tối (giờ Việt Nam)');
console.log(`\nTất cả ${n} kiểm tra đều đạt.`);
