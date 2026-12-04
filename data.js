/* ==========================================================================
   ULISTEN – dữ liệu nội dung
   Nhóm chỉ cần sửa file này để cập nhật tiếng quê, người lắng nghe, câu nói chung.
   ========================================================================== */

/* Kết nối Supabase (xem supabase/SETUP-SUPABASE.md). Để trống thì web chạy như bản demo, không có đăng nhập.
   url: chỉ địa chỉ dự án, không kèm /rest/v1. anonKey: khoá "Publishable" (sb_publishable_…) hoặc "anon" cũ – được phép công khai.
   KHÔNG dán khoá "Secret" (sb_secret_…) hay service_role vào file này. */
window.SUPABASE = { url: 'https://vjpcraxdikwpptxhxlfq.supabase.co', anonKey: 'sb_publishable_uHL3-MX2J92wVKox00LpKQ_b_iWMI61' };

/* Máy chủ giúp hai trình duyệt tìm đường nối cuộc gọi. STUN công khai đủ cho phần lớn mạng.
   Mạng chặn (một số mạng di động, Wi-Fi công ty) cần thêm máy chủ TURN, ví dụ:
   { urls: 'turn:turn.example.com:3478', username: '...', credential: '...' } */
window.ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

/* Câu nói chung đã thu âm bằng nhiều giọng tỉnh.
   TODO(nhóm): thay bằng đúng câu nhóm đã thu. */
window.COMMON_LINE = 'Chào em!';

/* Tệp ghi âm theo tỉnh (đặt file vào thư mục /audio).
   Khoá là mã tỉnh mới (xem js/map-data.js). Tỉnh nào chưa có file thì để trống. */
window.VOICES = {
  hatinh: { file: 'ha-tinh.m4a', by: 'Bạn Hà Tĩnh' },
  nghean: { file: 'nghe-an.m4a', by: 'Bạn Nghệ An' },
  thanhhoa: { file: 'thanh-hoa.m4a', by: 'Bạn Thanh Hóa' },
  laocai: { file: 'lao-cai.m4a', by: 'Bạn Lào Cai' },
  // Tỉnh có nhiều giọng: dùng [ ... ] và đặt nhãn cho từng giọng
  hcm: [
    { file: 'tp-hcm-nu.m4a',  label: 'Giọng nữ' },
    { file: 'tp-hcm-nam.m4a', label: 'Giọng nam' },
  ],
};
/* Tỉnh đang thu âm (hiện ở mục "Một câu nói, nhiều tiếng quê") */
window.VOICES_SOON = ['hanoi', 'nghean', 'hue', 'cantho'];

/* Ca trực mặc định (giờ Việt Nam, tính bằng phút từ 00:00). Bản có Supabase đọc giờ admin đặt trong bảng shift_hours. */
window.HOURS = { open: 20 * 60, close: 23 * 60 };
window.SLOTS = ['20:00', '20:30', '21:00', '21:30', '22:00', '22:30'];

/* Người lắng nghe – DỮ LIỆU MINH HOẠ cho bản demo.
   slots: f = còn trống, b = đã kín, - = không trực. Thứ tự theo SLOTS. */
window.LISTENERS = [
  { id: 'thu',   name: 'Chị Thu',   g: 'f', year: 3, prov: 'hatinh', town: 'Hồng Lĩnh',   topics: ['Nhớ nhà', 'Việc học'], intro: 'Năm nhất mình cũng từng khóc vì nhớ nhà.', slots: 'bbffff', tmr: 'ffbf-f' },
  { id: 'minh',  name: 'Anh Minh',  g: 'm', year: 4, prov: 'hatinh', town: 'Cẩm Xuyên',   topics: ['Việc học', 'Bạn bè'],  intro: 'Mình học Bách khoa, rất giỏi ngồi nghe.',   slots: '-bbfff', tmr: 'fff-bb' },
  { id: 'ha',    name: 'Chị Hà',    g: 'f', year: 2, prov: 'hatinh', town: 'Kỳ Anh',      topics: ['Gia đình'],            intro: 'Cứ kể thong thả, mình không vội đâu.',      slots: '---bff', tmr: '--ffff' },
  { id: 'mai',   name: 'Chị Mai',   g: 'f', year: 3, prov: 'nghean', town: 'Thanh Chương', topics: ['Nhớ nhà'],            intro: 'Người Nghệ, nói chậm, nghe kỹ.',           slots: 'fbffb-', tmr: 'bfff--' },
  { id: 'khoa',  name: 'Anh Khoa',  g: 'm', year: 4, prov: 'hue',    town: 'Hương Thủy',  topics: ['Bạn bè', 'Việc học'],  intro: 'Mình thích những câu chuyện bình thường.',  slots: 'ff-bff', tmr: 'f-ffbf' },
  { id: 'vy',    name: 'Chị Vy',    g: 'f', year: 3, prov: 'hcm',    town: 'Thủ Đức',     topics: ['Nhớ nhà', 'Gia đình'], intro: 'Ra Hà Nội học, mình hiểu cái lạnh đầu tiên.', slots: 'fffbbf', tmr: 'ffbbff' },
  { id: 'phuc',  name: 'Anh Phúc',  g: 'm', year: 2, prov: 'hcm',    town: 'Vũng Tàu',    topics: ['Việc học'],            intro: 'Chuyện gì cũng được, mình nghe hết.',        slots: 'bfffff', tmr: 'fffff-' },
  { id: 'ngoc',  name: 'Chị Ngọc',  g: 'f', year: 4, prov: 'hcm',    town: 'Bình Dương',  topics: ['Bạn bè', 'Gia đình'],  intro: 'Mình từng là tân sinh viên lạc lõng.',      slots: '--ffbf', tmr: '-fffff' },
  { id: 'duc',   name: 'Anh Đức',   g: 'm', year: 3, prov: 'hanoi',  town: 'Sóc Sơn',     topics: ['Việc học'],            intro: 'Không quê xa, nhưng mình biết cảm giác lạc lõng.', slots: 'ffbbff', tmr: 'ffffbb' },
  { id: 'linh',  name: 'Chị Linh',  g: 'f', year: 2, prov: 'hanoi',  town: 'Ba Vì',       topics: ['Nhớ nhà', 'Bạn bè'],   intro: 'Mình ở đây, cứ từ từ nói nhé.',             slots: 'bfffbf', tmr: 'fbffff' },
];

window.TOPICS = ['Việc học', 'Nhớ nhà', 'Bạn bè', 'Gia đình', 'Chỉ cần ai đó nghe'];

/* Tên gọi khác / viết tắt để ô tìm kiếm hiểu (ngoài tên tỉnh cũ đã có sẵn trong map-data). */
window.ALIASES = {
  hcm: ['HCM', 'TPHCM', 'TP HCM', 'Sài Gòn', 'Saigon', 'Vũng Tàu', 'Bà Rịa'],
  hue: ['Thừa Thiên Huế', 'TT Huế'],
  danang: ['Hội An', 'Tam Kỳ'],
  khanhhoa: ['Nha Trang', 'Phan Rang', 'Cam Ranh'],
  lamdong: ['Đà Lạt', 'Phan Thiết', 'Gia Nghĩa'],
  gialai: ['Quy Nhơn', 'Pleiku'],
  daklak: ['Buôn Ma Thuột', 'Tuy Hòa'],
  quangngai: ['Kon Tum'],
  cantho: ['Sóc Trăng', 'Vị Thanh'],
  angiang: ['Phú Quốc', 'Rạch Giá', 'Long Xuyên', 'Châu Đốc'],
  camau: ['Bạc Liêu'],
  laocai: ['Sa Pa', 'Sapa'],
  quangninh: ['Hạ Long'],
  phutho: ['Việt Trì', 'Vĩnh Yên', 'Hòa Bình'],
  hanoi: ['HN', 'Thủ đô'],
};

window.REGIONS = {
  bac:   { name: 'Miền Bắc',  short: 'Bắc' },
  trung: { name: 'Miền Trung', short: 'Trung' },
  nam:   { name: 'Miền Nam',  short: 'Nam' },
};

/* "Mình đang ở nước ngoài": giờ địa phương của ca trực và số khẩn cấp bản địa.
   tz là múi giờ IANA (nước nhiều múi giờ thì ghi rõ thành phố). */
window.ABROAD = [
  { c: 'jp', n: 'Nhật Bản', tz: 'Asia/Tokyo', sos: '110 (cảnh sát) · 119 (cấp cứu, cứu hoả)' },
  { c: 'kr', n: 'Hàn Quốc', tz: 'Asia/Seoul', sos: '112 (cảnh sát) · 119 (cấp cứu, cứu hoả)' },
  { c: 'cn', n: 'Trung Quốc', tz: 'Asia/Shanghai', sos: '110 (cảnh sát) · 120 (cấp cứu)' },
  { c: 'tw', n: 'Đài Loan', tz: 'Asia/Taipei', sos: '110 (cảnh sát) · 119 (cấp cứu)' },
  { c: 'sg', n: 'Singapore', tz: 'Asia/Singapore', sos: '999 (cảnh sát) · 995 (cấp cứu)' },
  { c: 'my', n: 'Malaysia', tz: 'Asia/Kuala_Lumpur', sos: '999' },
  { c: 'th', n: 'Thái Lan', tz: 'Asia/Bangkok', sos: '191 (cảnh sát) · 1669 (cấp cứu)' },
  { c: 'au', n: 'Úc (Sydney, Melbourne)', tz: 'Australia/Sydney', sos: '000' },
  { c: 'nz', n: 'New Zealand', tz: 'Pacific/Auckland', sos: '111' },
  { c: 'us-e', n: 'Mỹ (bờ Đông, New York)', tz: 'America/New_York', sos: '911' },
  { c: 'us-w', n: 'Mỹ (bờ Tây, Los Angeles)', tz: 'America/Los_Angeles', sos: '911' },
  { c: 'ca', n: 'Canada (Toronto)', tz: 'America/Toronto', sos: '911' },
  { c: 'uk', n: 'Anh', tz: 'Europe/London', sos: '999 hoặc 112' },
  { c: 'fr', n: 'Pháp', tz: 'Europe/Paris', sos: '112 · 15 (cấp cứu SAMU)' },
  { c: 'de', n: 'Đức', tz: 'Europe/Berlin', sos: '112 (cấp cứu) · 110 (cảnh sát)' },
  { c: 'nl', n: 'Hà Lan', tz: 'Europe/Amsterdam', sos: '112' },
  { c: 'fi', n: 'Phần Lan', tz: 'Europe/Helsinki', sos: '112' },
  { c: 'ru', n: 'Nga (Moskva)', tz: 'Europe/Moscow', sos: '112' },
];

/* U-Care – kênh hỗ trợ tâm lý chuyên sâu của Trường, hiện ở màn hình sau cuộc gọi.
   Điền thông tin liên hệ thật vào contacts, ví dụ { label: 'Email', value: '…', href: 'mailto:…' }. Để trống thì chỉ hiện tên và mô tả. */
window.UCARE = {
  name: 'U-Care',
  desc: 'Kênh hỗ trợ tâm lý chuyên sâu của Trường Đại học Ngoại ngữ – ĐHQGHN, với chuyên gia tư vấn.',
  contacts: [],
};
