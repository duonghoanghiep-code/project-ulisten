/* ==========================================================================
   ULISTEN – ứng dụng (router, bản đồ, đặt hẹn, phòng chờ, cuộc gọi)
   ========================================================================== */
(function () {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const D = window.VN_MAP, PROV = {}; D.provs.forEach(p => PROV[p.k] = p);
  // LIVE: có cấu hình Supabase → người lắng nghe, khung giờ, lịch hẹn lấy từ cơ sở dữ liệu; không thì dùng dữ liệu minh hoạ trong data.js
  const LIVE = !!(window.SUPABASE && SUPABASE.url && window.supabase);
  const R = window.REGIONS, L = LIVE ? [] : window.LISTENERS, SLOTS = window.SLOTS;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().replace(/^(tinh|thanh pho|tp\.?)\s+/, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const avCls = id => ['av-a', 'av-b', 'av-c', 'av-d'][[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 4];
  const store = { get: k => { try { return JSON.parse(localStorage.getItem('ulisten:' + k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem('ulisten:' + k, JSON.stringify(v)); } catch (e) {} }, del: k => { try { localStorage.removeItem('ulisten:' + k); } catch (e) {} } };
  const ICON = {
    play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><rect x="7" y="5.5" width="3.4" height="13" rx="1"/><rect x="13.6" y="5.5" width="3.4" height="13" rx="1"/></svg>',
    arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
    chev: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>',
    bolt: '<svg class="bolt" viewBox="0 0 24 24"><path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/></svg>',
    mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>',
    micoff: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M9 9v2a3 3 0 0 0 5 2.2M15 9.5V6a3 3 0 0 0-5.8-1M5.5 11a6.5 6.5 0 0 0 10.4 5.2M18.5 11a6.4 6.4 0 0 1-.4 2.2M12 17.5V21"/></svg>',
    vol: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
    end: '<svg viewBox="0 0 24 24"><path d="M3 13.5c5-4.2 13-4.2 18 0l-1.9 2.7a1.2 1.2 0 0 1-1.5.4l-2.7-1.3a1.2 1.2 0 0 1-.7-1.1v-1.7a11.5 11.5 0 0 0-4.4 0v1.7a1.2 1.2 0 0 1-.7 1.1l-2.7 1.3a1.2 1.2 0 0 1-1.5-.4z"/></svg>',
    hand: '<svg viewBox="0 0 24 24"><path d="M12 21c-4 0-7-3-7-7V9.5a1.5 1.5 0 0 1 3 0V12M8 12V5.5a1.5 1.5 0 0 1 3 0V11M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6.5a1.5 1.5 0 0 1 3 0V14c0 4-2 7-5 7z"/></svg>',
    shield: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" style="stroke:var(--amb)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7.5-3.6 7.5-9.4V5.3L12 2.6 4.5 5.3v6.3C4.5 17.4 12 21 12 21z"/><path d="M9 11.8l2.1 2.1 4-4"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  };

  /* ---------- toast & modal ---------- */
  let tT; function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(tT); tT = setTimeout(() => t.classList.remove('on'), 3200); }
  let lastFocus = null;
  function modal(html, onMount) {
    const m = $('#modal'), c = $('.modal-card', m); lastFocus = document.activeElement;
    c.innerHTML = `<button class="x" data-close aria-label="Đóng">${ICON.x}</button>` + html; m.hidden = false;
    document.body.style.overflow = 'hidden';
    onMount && onMount(c);
    setTimeout(() => { const f = c.querySelector('input,button.btn,[autofocus]'); f && f.focus(); }, 50);
  }
  function closeModal() { const m = $('#modal'); if (m.hidden) return; m.hidden = true; document.body.style.overflow = ''; m.dispatchEvent(new Event('closed')); lastFocus && lastFocus.focus && lastFocus.focus(); }
  $('#modal').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeModal(); });

  /* ---------- giờ Việt Nam ----------
     Ca trực tính theo giờ Việt Nam (UTC+7, không đổi giờ mùa hè), kể cả khi máy của sinh viên ở nước ngoài. */
  const VN_OFF = 7 * 36e5;
  const vnd = ms => new Date(ms + VN_OFF); // đọc bằng getUTC*() ra giờ Việt Nam
  const vnMidnight = (day = 0) => { const n = vnd(Date.now()); return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + day) - VN_OFF; };
  // Giờ trực: HOURS tính bằng phút từ 00:00 giờ Việt Nam; admin đổi trong trang Quản trị (bảng shift_hours)
  const hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const nowMin = () => { const d = vnd(Date.now()); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  const inShiftNow = () => nowMin() >= HOURS.open && nowMin() < HOURS.close;
  const shiftText = () => hhmm(HOURS.open) + ' – ' + hhmm(HOURS.close);
  function applyHours(open, close) {
    HOURS.open = open; HOURS.close = close;
    SLOTS.splice(0, SLOTS.length, ...Array.from({ length: (close - open) / 30 }, (_, i) => hhmm(open + i * 30)));
  }

  /* ---------- status (open tonight?) ---------- */
  function updateStatus() {
    const m = nowMin(), open = inShiftNow(), chip = $('#statusChip');
    chip.classList.toggle('closed', !open);
    const a = abroad(), o = vnMidnight(m >= HOURS.close ? 1 : 0) + HOURS.open * 6e4; // ở nước ngoài: kèm giờ mở theo giờ địa phương
    // nút ghi 'Trợ lý AI'; giờ trực nằm ở chú thích khi rê chuột
    chip.title = 'Trợ lý AI · ' + (open ? 'Đang mở · tới ' + hhmm(HOURS.close) : (m < HOURS.open ? 'Hôm nay mở ' + shiftText() : 'Mở lại ' + hhmm(HOURS.open) + ' ngày mai')) + (a && !open ? ` · ${loc(o, true, a)} nơi bạn ở` : '');
  }
  updateStatus(); setInterval(updateStatus, 60000);
  addEventListener('scroll', () => $('#top').classList.toggle('solid', scrollY > 30), { passive: true });

  /* ---------- listeners helpers ---------- */
  const listenersIn = k => L.filter(l => l.prov === k);
  const activeProvs = [...new Set(L.map(l => l.prov))];
  // today's slots that have already passed become 'p' so they can't be booked
  const slotPassed = i => { const [h, m] = SLOTS[i].split(':').map(Number), d = vnd(Date.now()); return d.getUTCHours() * 60 + d.getUTCMinutes() >= h * 60 + m; };
  // day = số ngày tính từ hôm nay (0 = tối nay). Bản demo chỉ có tối nay và tối mai.
  const DAYS = LIVE ? 7 : 2, WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const slotAt = (day, i) => { const [h, m] = SLOTS[i].split(':').map(Number); return new Date(vnMidnight(day) + (h * 60 + m) * 60000); };
  const dayOf = ms => { const a = vnd(ms); return Math.round((Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate()) - VN_OFF - vnMidnight(0)) / 864e5); };
  const dayName = day => day === 0 ? 'tối nay' : day === 1 ? 'tối mai' : (d => `tối ${WD[d.getUTCDay()]} ${d.getUTCDate()}/${d.getUTCMonth() + 1}`)(vnd(+slotAt(day, 0)));
  const hm = ms => { const d = vnd(ms); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); }; // giờ Việt Nam
  const cap = s => s[0].toUpperCase() + s.slice(1);
  let live = null; // { open, taken }: Set các khoá "listenerId|thời điểm ms" của giờ đã mở và giờ đã có người đặt
  const slotsOf = (l, day) => {
    if (live) return SLOTS.map((_, i) => { const t = slotAt(day, i).getTime(), k = l.id + '|' + t; return live.taken.has(k) ? 'b' : !live.open.has(k) ? '-' : t <= Date.now() ? 'p' : 'f'; });
    if (day > 1) return SLOTS.map(() => '-');
    const a = (day ? l.tmr : l.slots).split(''); return day ? a : a.map((s, i) => slotPassed(i) && s !== '-' ? 'p' : s);
  };
  const todayOver = () => slotPassed(SLOTS.length - 1);
  const earliest = (list, day = 0) => {
    for (let i = 0; i < SLOTS.length; i++) for (const l of list) if (slotsOf(l, day)[i] === 'f') return { l, i, day };
    return null;
  };
  const earliestAny = list => { for (let d = 0; d < DAYS; d++) { const e = earliest(list, d); if (e) return e; } return null; };
  const scoreTag = l => l.votes ? `<span class="tag">★ ${l.score} · ${l.votes} đánh giá</span>` : '';
  function nearestActive(k) {
    const p = PROV[k]; let best = null, bd = 1e9;
    activeProvs.forEach(a => { if (a === k) return; const q = PROV[a]; const d = Math.hypot(q.c[0] - p.c[0], q.c[1] - p.c[1]) * (q.r === p.r ? 1 : 1.6); if (d < bd) { bd = d; best = a; } });
    return best;
  }

  /* ---------- audio player (shared) ---------- */
  // VOICES[k] may be one object or a list of voices (e.g. female + male)
  const vlist = k => { const v = VOICES[k]; return !v ? [] : Array.isArray(v) ? v : [v]; };
  const vparse = id => { const [k, i] = String(id).split('.'); return { k, v: vlist(k)[+i || 0] || {} }; };
  const vname = id => { const { k, v } = vparse(id); return PROV[k].n + (v.label ? ' · ' + v.label.toLowerCase() : ''); };
  const audio = new Audio(); audio.preload = 'none';
  const Player = {
    cur: null, sim: null,
    toggle(k, btn) {
      if (this.cur === k) { this.stop(); return; }
      this.stop(); this.cur = k; const v = vparse(k).v;
      $$(`[data-voice="${k}"]`).forEach(b => { b.innerHTML = ICON.pause; b.setAttribute('aria-label', 'Tạm dừng'); b.closest('.vc')?.classList.add('playing'); });
      const tick = (t, d) => $$(`.wv[data-voice-wave="${k}"]`).forEach(w => { const bars = w.children, n = bars.length, p = d ? t / d : 0; for (let i = 0; i < n; i++) bars[i].classList.toggle('p', i / n < p); w.parentElement.querySelector('.tm') && (w.parentElement.querySelector('.tm').textContent = '0:' + String(Math.floor(t)).padStart(2, '0')); });
      const simulate = () => { const d = 4, t0 = performance.now(); const f = () => { const t = (performance.now() - t0) / 1000; tick(Math.min(t, d), d); if (t < d && this.cur === k) this.sim = requestAnimationFrame(f); else if (this.cur === k) this.stop(); }; f(); };
      if (v && v.file) {
        audio.src = v.file; audio.currentTime = 0;
        audio.ontimeupdate = () => tick(audio.currentTime, audio.duration);
        audio.onended = () => this.stop();
        audio.play().catch(() => { toast('Chưa có tệp ghi âm – nhóm thêm file vào thư mục audio/'); simulate(); });
      } else simulate();
    },
    stop() {
      const k = this.cur; this.cur = null; audio.pause(); cancelAnimationFrame(this.sim);
      if (!k) return;
      $$(`[data-voice="${k}"]`).forEach(b => { b.innerHTML = ICON.play; b.setAttribute('aria-label', 'Nghe giọng ' + vname(k)); b.closest('.vc')?.classList.remove('playing'); });
      $$(`.wv[data-voice-wave="${k}"] i`).forEach(i => i.classList.remove('p'));
    }
  };
  function waveHTML(k, n = 36) { let s = 7 + String(k).length * 13, h = ''; for (let i = 0; i < n; i++) { s = (s * 9301 + 49297) % 233280; const env = .35 + .65 * Math.sin(Math.PI * (i + .5) / n); h += `<i style="height:${Math.max(4, (.3 + .7 * s / 233280) * env * 30)}px"></i>`; } return `<div class="wv" data-voice-wave="${k}" aria-hidden="true">${h}</div>`; }
  document.addEventListener('click', e => { const b = e.target.closest('[data-voice]'); if (b) { e.stopPropagation(); Player.toggle(b.dataset.voice, b); } });

  /* ---------- map ---------- */
  const hero = $('#hero'), mapBox = $('#mapBox'), panel = $('#panel'), tip = $('#mapTip');
  const map = new VNMap(mapBox, {
    active: activeProvs,
    onRegion: r => nav('#/ban-do/' + r),
    onProv: k => nav('#/ban-do/' + PROV[k].r + '/' + k),
    onBack: () => back(),
    onCountry: () => nav('#/ban-do'),
    onHover: h => showTip(h),
    onState: s => { mapBox.dataset.lit = s.region || ''; renderCrumb(s); }
  });
  function back() { if (map.level === 'province') nav('#/ban-do/' + map.region); else if (map.level === 'region') nav('#/ban-do'); }
  function renderCrumb(s) {
    const c = $('#crumb'); if (s.level === 'country') { c.innerHTML = ''; return; }
    c.innerHTML = `<button data-go="#/ban-do">Việt Nam</button><span class="sep">›</span>` +
      (s.level === 'province' ? `<button data-go="#/ban-do/${s.region}">${R[s.region].name}</button><span class="sep">›</span><b>${esc(PROV[s.prov].n)}</b>` : `<b>${R[s.region].name}</b>`) +
      `<span class="esc">Esc để lùi lại</span>`;
  }
  mapBox.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) nav(b.dataset.go); });
  $$('.zoombar button').forEach(b => b.addEventListener('click', () => {
    const z = b.dataset.zoom; if (z === 'in') map.zoomBy(.75); else if (z === 'out') { if (map.level === 'country') map.zoomBy(1.33); else back(); } else nav('#/ban-do');
  }));
  let tipPos = { x: 0, y: 0 };
  mapBox.addEventListener('pointermove', e => { const r = mapBox.getBoundingClientRect(); tipPos = { x: e.clientX - r.left, y: e.clientY - r.top }; placeTip(); });
  function placeTip() { if (tip.hidden) return; const W = mapBox.clientWidth; const x = tipPos.x + 280 > W ? tipPos.x - 280 : tipPos.x + 22; tip.style.left = x + 'px'; tip.style.top = Math.max(10, tipPos.y - 40) + 'px'; }
  function showTip(h) {
    if (matchMedia('(hover:none)').matches) return;
    if (map.level === 'country' && h.region) {
      const ps = D.provs.filter(p => p.r === h.region), act = ps.filter(p => activeProvs.includes(p.k));
      tip.innerHTML = `<p class="eyebrow">${R[h.region].name}</p><div class="t">${ps.length} tỉnh, thành</div>${act.length ? `<div class="s"><span class="live"></span>${act.map(p => p.n).join(', ')} đang có người trực</div>` : '<div class="s">Chưa có người trực tối nay</div>'}<div class="go">Bấm để xem các tỉnh →</div>`;
      tip.hidden = false; placeTip();
    } else if (map.level !== 'country' && h.prov) {
      const p = PROV[h.prov], n = listenersIn(h.prov).length;
      tip.innerHTML = `<div class="t">${esc(p.n)}</div>${p.old.length > 1 ? `<div>Gồm ${p.old.join(', ')} cũ</div>` : ''}<div class="s">${n ? `<span class="live"></span>${n} người lắng nghe đang trực` : `<span class="ring"></span>Chưa có người trực${nearestActive(h.prov) ? ' · gần nhất: ' + PROV[nearestActive(h.prov)].n : ''}`}</div>`;
      tip.hidden = false; placeTip();
    } else tip.hidden = true;
  }

  /* ---------- panel ---------- */
  function renderRegionPanel(r) {
    const ps = D.provs.filter(p => p.r === r).sort((a, b) => listenersIn(b.k).length - listenersIn(a.k).length || a.n.localeCompare(b.n, 'vi'));
    const n = ps.filter(p => listenersIn(p.k).length).length;
    panel.innerHTML = `<div class="pcard">
      <div class="hd"><p class="eyebrow">Miền · ${ps.length} tỉnh, thành</p><span class="chip${n ? ' on' : ''}">${n ? '<span class="live"></span>' : ''}${n} tỉnh có người trực</span></div>
      <h2>${R[r].name}</h2><p class="merged">Chọn tỉnh trên bản đồ hoặc trong danh sách.</p>
      <div class="lst">${ps.map(p => { const c = listenersIn(p.k).length, v = VOICES[p.k]; return `<button class="li" data-prov="${p.k}"><div class="grow"><div class="nm">${esc(p.n)}</div><div class="mt">${c ? c + ' người đang trực' : 'Chưa có người trực'}${p.old.length > 1 ? ' · gồm ' + p.old.slice(1).join(', ') : ''}</div></div>${v ? `<span class="chip on">Có lời chào</span>` : ''}${ICON.chev}</button>`; }).join('')}</div>
    </div>`;
  }
  function renderProvPanel(k) {
    const p = PROV[k], ls = listenersIn(k), v = VOICES[k], sib = D.provs.filter(q => q.r === p.r), i = sib.findIndex(q => q.k === k);
    const prev = sib[(i - 1 + sib.length) % sib.length], next = sib[(i + 1) % sib.length];
    const near = nearestActive(k), e = earliestAny(ls);
    panel.innerHTML = `<div class="pcard">
      <div class="hd"><p class="eyebrow">Tỉnh · ${R[p.r].name}</p><div class="nav2"><button data-prov="${prev.k}" aria-label="Tỉnh trước: ${esc(prev.n)}">← ${esc(prev.n)}</button><span>|</span><button data-prov="${next.k}" aria-label="Tỉnh sau: ${esc(next.n)}">${esc(next.n)} →</button></div></div>
      <div class="hd" style="align-items:flex-end"><h2>${esc(p.n)}</h2>${ls.length ? `<span class="chip on"><span class="live"></span>${ls.length} người đang trực</span>` : `<span class="chip">Chưa có người trực</span>`}</div>
      <p class="merged">${p.old.length > 1 ? 'Gồm ' + p.old.join(', ') + ' cũ' : 'Không thay đổi sau sáp nhập'}</p>
      ${v ? `<div class="voice"><div class="vlabel">Nghe giọng ${esc(p.n)}</div><div class="q">“${esc(COMMON_LINE)}”</div>${vlist(k).map((vv, j) => `<div class="player" style="margin-top:${j ? 12 : 0}px"><button class="play" data-voice="${k}.${j}" aria-label="Nghe giọng ${esc(vname(k + '.' + j))}">${ICON.play}</button>${vv.label ? `<span class="vtag">${esc(vv.label)}</span>` : ''}${waveHTML(k + '.' + j, vlist(k).length > 1 ? 30 : 40)}<span class="tm">0:00</span></div>`).join('')}</div>`
           : `<div class="empty-note">Chưa có lời chào thu sẵn bằng giọng ${esc(p.n)}.${VOICES[near] ? ` Nghe thử giọng gần nhất: <b>${esc(PROV[near].n)}</b>.` : ''} <button class="chip" data-modal="record" style="margin-top:10px">Góp tiếng quê ${esc(p.n)}</button></div>`}
      ${ls.length ? `<p class="sub">Người lắng nghe</p><div class="lst">${ls.map(l => { const f = earliestAny([l]); return `<button class="li" data-book="${k}" data-l="${l.id}"><div class="grow"><div class="nm">${esc(l.name)}</div><div class="mt">Quê ${esc(PROV[l.prov].n)}${l.hobbies?.length ? ' · ' + esc(l.hobbies.join(', ')) : ''}</div></div><span class="chip">${f ? (f.day ? dayName(f.day) + ' ' : 'rảnh từ ') + SLOTS[f.i] : 'kín lịch'}</span></button>`; }).join('')}</div>
        <div class="acts"><a class="btn btn-a" href="#/hen/${k}">Chọn người lắng nghe</a>${e ? `<button class="btn btn-g" data-quick="${k}">${ICON.bolt.replace('class="bolt"', 'width="17" height="17" fill="none" style="stroke:var(--amb-l)" stroke-width="1.7"')}Ghép nhanh</button>` : ''}</div>`
        : near ? `<p class="sub">Người lắng nghe</p><div class="empty-note">Chưa có người lắng nghe từ ${esc(p.n)}. Bạn vẫn có thể trò chuyện với <b>${esc(PROV[near].n)}</b> (giọng gần nhất) hoặc chọn <b>giọng bất kỳ</b>.</div>
        <div class="acts"><a class="btn btn-a" href="#/hen/${near}?scope=region">Giọng gần nhất</a><a class="btn btn-g" href="#/hen/${k}?scope=any">Giọng bất kỳ</a></div>`
        : `<p class="sub">Người lắng nghe</p><div class="empty-note">Hiện chưa có người lắng nghe nào mở lịch. Bạn quay lại sau nhé.</div>`}
    </div>`;
  }
  panel.addEventListener('click', e => {
    const pv = e.target.closest('[data-prov]'); if (pv) { nav('#/ban-do/' + PROV[pv.dataset.prov].r + '/' + pv.dataset.prov); return; }
    const bk = e.target.closest('[data-book]'); if (bk) { nav(`#/hen/${bk.dataset.book}?l=${bk.dataset.l}`); return; }
    const q = e.target.closest('[data-quick]'); if (q) { const e2 = earliestAny(listenersIn(q.dataset.quick)); if (e2) nav(`#/hen/${q.dataset.quick}?l=${e2.l.id}&s=${e2.i}&d=${e2.day}`); }
  });

  /* ---------- search (incl. old names) ---------- */
  const IDX = [];
  D.provs.forEach(p => {
    IDX.push({ k: p.k, t: norm(p.n), label: p.n });
    p.old.forEach(o => { if (norm(o) !== norm(p.n)) IDX.push({ k: p.k, t: norm(o), label: p.n, via: o }); });
    (ALIASES[p.k] || []).forEach(a => IDX.push({ k: p.k, t: norm(a), label: p.n, via: a }));
  });
  const q = $('#q'), qList = $('#qList'); let qSel = -1, qRes = [];
  function search(v) {
    const n = norm(v); if (!n) return [];
    const seen = new Set(), out = [];
    IDX.map(x => ({ ...x, sc: x.t.startsWith(n) ? 0 : x.t.split(' ').some(w => w.startsWith(n)) ? 1 : x.t.includes(n) ? 2 : 9 }))
      .filter(x => x.sc < 9).sort((a, b) => a.sc - b.sc || (a.via ? 1 : 0) - (b.via ? 1 : 0) || a.label.localeCompare(b.label, 'vi'))
      .forEach(x => { if (!seen.has(x.k)) { seen.add(x.k); out.push(x); } });
    return out.slice(0, 7);
  }
  function renderQ() {
    qRes = search(q.value); qSel = qRes.length ? 0 : -1;
    if (!q.value.trim()) { qList.hidden = true; q.setAttribute('aria-expanded', 'false'); return; }
    qList.innerHTML = qRes.length ? qRes.map((x, i) => { const c = listenersIn(x.k).length; return `<li role="option" id="qo${i}" data-k="${x.k}" aria-selected="${i === qSel}"><span>${esc(x.label)} ${x.via ? `<small>· gồm ${esc(x.via)} cũ</small>` : `<small>· ${R[PROV[x.k].r].name}</small>`}</span>${c ? `<span class="st"><span class="live"></span>${c} đang trực</span>` : ''}</li>`; }).join('')
      : `<li class="empty">Không tìm thấy “${esc(q.value)}”. Thử gõ tên tỉnh cũ hoặc thành phố.</li>`;
    qList.hidden = false; q.setAttribute('aria-expanded', 'true');
  }
  function pickQ(k) { q.value = ''; qList.hidden = true; q.blur(); nav('#/ban-do/' + PROV[k].r + '/' + k); }
  q.addEventListener('input', renderQ);
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!qRes.length) return; qSel = (qSel + (e.key === 'ArrowDown' ? 1 : -1) + qRes.length) % qRes.length; $$('li', qList).forEach((li, i) => li.setAttribute('aria-selected', i === qSel)); q.setAttribute('aria-activedescendant', 'qo' + qSel); }
    else if (e.key === 'Enter') { if (qRes[qSel]) pickQ(qRes[qSel].k); }
    else if (e.key === 'Escape') { q.value = ''; renderQ(); q.blur(); e.stopPropagation(); }
  });
  qList.addEventListener('mousedown', e => { const li = e.target.closest('li[data-k]'); if (li) { e.preventDefault(); pickQ(li.dataset.k); } });
  q.addEventListener('blur', () => setTimeout(() => qList.hidden = true, 120));
  $$('[data-region]').forEach(b => b.addEventListener('click', () => nav('#/ban-do/' + b.dataset.region)));
  $$('[data-region]').forEach(b => { b.addEventListener('mouseenter', () => { if (map.level === 'country') { map.hover(D.provs.find(p => p.r === b.dataset.region).k); tip.hidden = true; } }); b.addEventListener('mouseleave', () => map.level === 'country' && map.hover(null)); });

  /* ---------- home sections ---------- */
  function renderVoices() {
    const first = Object.keys(VOICES)[0] + '.0';
    $('#lineCard').innerHTML = `<button class="play" data-voice="${first}" aria-label="Nghe giọng ${esc(vname(first))}">${ICON.play}</button><div style="flex:1"><div class="q">“${esc(COMMON_LINE)}”</div><div class="now">Bấm để nghe · giọng ${esc(vname(first))}</div></div>${waveHTML(first, 46)}`;
    const cards = Object.keys(VOICES).flatMap(k => vlist(k).map((vv, j) => { const c = listenersIn(k).length; return `<div class="vc card"><button class="play" data-voice="${k}.${j}" aria-label="Nghe giọng ${esc(vname(k + '.' + j))}">${ICON.play}</button><div class="grow"><div class="nm">${esc(PROV[k].n)}${vv.label ? ` <span class="vtag">${esc(vv.label)}</span>` : ''}</div><div class="s">${R[PROV[k].r].name}${c ? ' · ' + c + ' người đang trực' : ''}</div></div>${c ? '<span class="live"></span>' : ''}</div>`; }))
      .concat(VOICES_SOON.filter(k => !VOICES[k]).map(k => `<div class="vc card soon" aria-disabled="true"><span class="play ghost">${ICON.mic}</span><div class="grow"><div class="nm">${esc(PROV[k].n)}</div><div class="s">Đang thu âm</div></div></div>`))
      .concat([`<button class="vc card add" data-modal="record"><span class="play ghost" style="border:1px dashed rgba(var(--amb-rgb),.5);background:transparent"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" style="stroke:var(--amb)" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span><div class="grow"><div class="nm">Góp tiếng quê bạn</div><div class="s">Thu một câu, khoảng 10 giây</div></div></button>`]);
    $('#voiceGrid').innerHTML = cards.join('');
    $$('#voiceGrid .play.ghost svg').forEach(s => { s.setAttribute('width', 18); s.setAttribute('height', 18); s.setAttribute('fill', 'none'); s.style.stroke = 'var(--ink-3)'; s.setAttribute('stroke-width', '1.7'); });
    // mini map in step 1
    const sv = $('.step-vis.v1 svg'), NS = 'http://www.w3.org/2000/svg';
    if (!sv.children.length) D.provs.forEach(p => { const u = document.createElementNS(NS, 'use'); u.setAttribute('href', '#p-' + p.k); u.style.fill = p.k === 'hatinh' ? 'var(--map-lit-1)' : p.r === 'trung' ? 'var(--map-lit-2)' : 'var(--map-dim)'; u.style.stroke = p.r === 'trung' ? 'var(--map-lit-stroke)' : 'var(--map-stroke)'; u.setAttribute('stroke-width', '.8'); if (p.k === 'hatinh') u.setAttribute('transform', 'translate(0 -6)'); sv.appendChild(u); });
  }
  renderVoices();

  /* ---------- modals: record + join ---------- */
  document.addEventListener('click', e => {
    const m = e.target.closest('[data-modal]'); if (!m) return;
    if (m.dataset.modal === 'record') openRecorder(); else if (m.dataset.modal === 'join') openJoin();
  });
  function openRecorder() {
    modal(`<p class="eyebrow">Góp tiếng quê</p><h3 id="modalTitle">Đọc một câu bằng tiếng quê bạn</h3>
      <div class="voice" style="margin:14px 0"><div class="q" style="margin:0">“${esc(COMMON_LINE)}”</div></div>
      <div class="player" style="gap:16px"><button class="play" id="recBtn" aria-label="Bắt đầu thu">${ICON.mic.replace('<svg', '<svg width="20" height="20" fill="none" stroke="#3d1f08" stroke-width="1.8" stroke-linecap="round"')}</button><div class="meter" id="recMeter" style="flex:1;height:30px">${'<i></i>'.repeat(32)}</div><span class="tm" id="recT">0:00</span></div>
      <audio id="recOut" controls hidden style="width:100%;margin-top:14px"></audio>
      <p style="font-size:13px;margin-top:14px">Bản demo: bản thu chỉ phát lại trên máy bạn, chưa được gửi đi đâu.</p>
      <div class="m-acts"><button class="btn btn-g" data-close>Để sau</button></div>`, c => {
      let rec, stream, chunks = [], t0, raf, ana;
      const btn = $('#recBtn', c), bars = $$('#recMeter i', c);
      btn.addEventListener('click', async () => {
        if (rec && rec.state === 'recording') { rec.stop(); return; }
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (err) { toast('Không mở được micro – hãy cho phép trình duyệt dùng micro.'); return; }
        const ac = new (window.AudioContext || window.webkitAudioContext)(); ana = ac.createAnalyser(); ana.fftSize = 64; ac.createMediaStreamSource(stream).connect(ana);
        const buf = new Uint8Array(ana.frequencyBinCount);
        rec = new MediaRecorder(stream); chunks = []; rec.ondataavailable = e => chunks.push(e.data);
        rec.onstop = () => { cancelAnimationFrame(raf); stream.getTracks().forEach(t => t.stop()); ac.close(); const o = $('#recOut', c); o.src = URL.createObjectURL(new Blob(chunks)); o.hidden = false; btn.innerHTML = ICON.mic.replace('<svg', '<svg width="20" height="20" fill="none" stroke="#3d1f08" stroke-width="1.8" stroke-linecap="round"'); toast('Cảm ơn bạn! Nghe lại bản thu bên dưới.'); };
        rec.start(); t0 = Date.now(); btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="3" fill="#3d1f08"/></svg>';
        const f = () => { ana.getByteFrequencyData(buf); bars.forEach((b, i) => { const v = buf[i % buf.length] / 255; b.style.height = 20 + v * 80 + '%'; b.classList.toggle('on', v > .25); }); const s = Math.floor((Date.now() - t0) / 1000); $('#recT', c).textContent = '0:' + String(s).padStart(2, '0'); if (s >= 15) rec.stop(); else raf = requestAnimationFrame(f); }; f();
      });
      $('#modal').addEventListener('closed', () => { try { rec && rec.state === 'recording' && rec.stop(); } catch (e) {} }, { once: true });
    });
  }
  function openJoin() {
    modal(`<p class="eyebrow">Người lắng nghe</p><h3 id="modalTitle">Năm nhất của bạn từng khó khăn?</h3><p>Hãy là giọng nói mà bạn từng cần đến. Người lắng nghe là sinh viên năm 2–4, được giới thiệu qua hội đồng hương hoặc câu lạc bộ, phỏng vấn và hoàn thành khoá đào tạo của ULISTEN trước khi nhận ca.</p>
      <ul style="color:var(--ink-2);font-size:14.5px;line-height:1.9;padding-left:18px;margin:8px 0 0"><li>Tối đa 2 ca mỗi tuần, có giám sát và họp nhóm hằng tuần</li><li>Chứng nhận đào tạo và giờ tình nguyện</li><li>Không bao giờ phải xử lý một mình</li></ul>
      <div class="m-acts"><button class="btn btn-a" id="joinGo">Mình muốn tham gia</button></div>`, c => $('#joinGo', c).addEventListener('click', () => sb ? openAuth('up') : toast('Tụi mình sẽ mở đơn đăng ký sớm – cảm ơn bạn!')));
  }
  document.addEventListener('ul:toast', e => toast(e.detail));

  /* ---------- tài khoản (Supabase). Chưa cấu hình trong data.js thì ẩn, web chạy như bản demo ---------- */
  const sb = LIVE ? supabase.createClient(SUPABASE.url, SUPABASE.anonKey) : null;
  const ROLE = { student: 'Sinh viên', listener: 'Người lắng nghe', supervisor: 'Giảng viên giám sát', admin: 'Quản trị viên' };
  let me = null; // { user, profile: { role, nickname, status }, request: yêu cầu làm listener/supervisor gần nhất }
  const active = () => !me || me.profile?.status === 'active';
  const staff = () => me && !me.anon; // tài khoản nội bộ (người lắng nghe, giảng viên, admin) đã đăng nhập
  function renderAcct() { const b = $('#acct'); b.hidden = !sb; b.textContent = staff() ? (me.profile?.nickname || 'Tài khoản') : 'Đăng nhập'; }

  // Tải người lắng nghe, khung giờ 7 ngày tới, giờ đã kín và điểm đánh giá, rồi vẽ lại bản đồ
  async function loadLive() {
    const from = new Date(vnMidnight(0)), to = new Date(+from + DAYS * 864e5), range = q => q.gte('starts_at', from.toISOString()).lt('starts_at', to.toISOString());
    const [ls, av, busy, sc, hr] = await Promise.all([
      sb.from('listeners').select('*').eq('active', true),
      range(sb.from('availability').select('listener_id, starts_at')),
      range(sb.from('busy_slots').select('listener_id, starts_at')),
      sb.from('listener_scores').select('listener_id, score, votes'),
      sb.from('shift_hours').select('open_min, close_min').maybeSingle()]);
    if (hr.data) { applyHours(hr.data.open_min, hr.data.close_min); updateStatus(); } // chưa chạy lại schema.sql: giữ giờ mặc định
    const err = [ls, av, busy, sc].find(r => r.error);
    if (err) { toast('Chưa tải được lịch người lắng nghe. Kiểm tra mạng rồi tải lại trang.'); console.error(err.error); }
    const key = r => r.listener_id + '|' + new Date(r.starts_at).getTime(), scores = {};
    (sc.data || []).forEach(s => scores[s.listener_id] = s);
    live = { open: new Set((av.data || []).map(key)), taken: new Set((busy.data || []).map(key)) };
    L.splice(0, L.length, ...(ls.data || []).filter(l => PROV[l.province]).map(l => ({
      id: l.id, name: l.display_name, g: l.gender, year: l.year, prov: l.province, town: l.town || '', topics: l.topics || [], hobbies: l.hobbies || [], intro: l.intro || '',
      score: scores[l.id]?.score, votes: scores[l.id]?.votes || 0 })));
    activeProvs.splice(0, activeProvs.length, ...new Set(L.map(l => l.prov)));
    map.active = new Set(activeProvs); map.drawMarkers(); renderVoices();
  }
  const liveReady = sb ? loadLive().catch(e => { console.error(e); toast('Chưa tải được lịch người lắng nghe.'); }) : Promise.resolve();

  // Lịch hẹn trên máy luôn khớp với cơ sở dữ liệu: lấy lịch sắp tới của người đang đăng nhập
  async function syncBooking() {
    const before = JSON.stringify(store.get('booking'));
    if (!me) store.del('booking'); else {
      // in_call: người lắng nghe đã gọi trước, sinh viên vẫn phải vào được
      const { data, error } = await sb.from('bookings').select('id, call_code, listener_id, nickname, starts_at, minutes')
        .eq('student_id', me.user.id).in('status', ['booked', 'in_call']).gte('starts_at', new Date(Date.now() - 20 * 60000).toISOString())
        .order('starts_at').limit(1).maybeSingle();
      if (error) return; // giữ bản trên máy nếu mất mạng
      if (!data) { const b = store.get('booking'); if (!(b?.made && Date.now() - b.made < 20000)) store.del('booking'); } else {
        const at = new Date(data.starts_at);
        store.set('booking', { id: data.id, code: data.call_code, lid: data.listener_id, prov: L.find(x => x.id === data.listener_id)?.prov, slot: SLOTS.indexOf(hm(+at)), at: +at, nick: data.nickname, minutes: data.minutes });
      }
    }
    // chỉ phòng chờ hiển thị lịch hẹn; vẽ lại trang khác sẽ đóng hộp thoại đang mở (ví dụ báo cáo sau cuộc gọi)
    if (JSON.stringify(store.get('booking')) !== before) { renderCta(); if (route().view === 'wait') onRoute(); }
  }
  async function loadMe(session) {
    const was = me?.profile?.status;
    if (session) {
      const [p, q] = await Promise.all([
        sb.from('profiles').select('role, nickname, status').eq('id', session.user.id).maybeSingle(),
        sb.from('role_requests').select('requested_role, status, reason, created_at').eq('user_id', session.user.id).order('created_at', { ascending: false }).limit(1).maybeSingle()]);
      // tài khoản đã bị admin xoá nhưng trình duyệt còn phiên đăng nhập cũ
      if (!p.error && !p.data) { toast('Tài khoản này không còn tồn tại. Đã đăng xuất.'); await sb.auth.signOut(); return; }
      me = { user: session.user, profile: p.data, request: q.data, anon: !!session.user.is_anonymous };
    } else me = null;
    renderAcct(); seenBk = null; renderCta();
    if (me && !active() && was !== me.profile?.status) toast(me.profile?.status === 'pending' ? `Yêu cầu làm ${ROLE[me.request?.requested_role]?.toLowerCase() || 'người lắng nghe'} đang chờ admin duyệt.` : 'Yêu cầu của bạn không được duyệt. Bấm vào tên tài khoản để xem lý do.');
    const v = route().view;
    if (v === 'book') refreshBook(); // đổi tài khoản trong cùng tab: khung giờ có thể đã đổi
    if (v === 'listen') renderPortal();
    if (v === 'sup') { seenAlerts = null; renderSup(); }
    if (v === 'admin') { seenReq = null; renderAdmin(); }
    await liveReady; await syncBooking();
  }
  // gọi Supabase ngay trong callback có thể treo, nên đẩy ra sau
  // PASSWORD_RECOVERY: mở hộp đặt mật khẩu mới sau lần vẽ trang đầu (lần vẽ đó đóng mọi hộp thoại đang mở)
  if (sb) sb.auth.onAuthStateChange((ev, s) => setTimeout(() => { loadMe(s); if (ev === 'PASSWORD_RECOVERY') liveReady.then(() => setTimeout(openNewPassword, 300)); }, 0));
  renderAcct();
  $('#acct').addEventListener('click', () => staff() ? openAccount() : openAuth('in'));
  $('#ctaTop').addEventListener('click', e => { if (me && !active()) { e.preventDefault(); openAccount(); } }); // "Chờ duyệt" → xem trạng thái
  function openAuth(mode) {
    const up = mode === 'up', provOpts = [...D.provs].sort((a, b) => a.n.localeCompare(b.n, 'vi')).map(p => `<option value="${p.k}">${esc(p.n)}</option>`).join('');
    modal(`<p class="eyebrow">${up ? 'Gửi đơn tham gia' : 'Dành cho nội bộ'}</p><h3 id="modalTitle">${up ? 'Đăng ký làm người lắng nghe hoặc giảng viên giám sát' : 'Đăng nhập'}</h3>
      ${up ? '' : '<p>Chỉ dành cho người lắng nghe, giảng viên giám sát và quản trị viên, bằng tài khoản đã được cấp. Sinh viên không cần tài khoản: chỉ cần đặt lịch và nhập biệt danh.</p>'}
      <form id="authF" novalidate>
        ${up ? `<div class="field"><p class="lb" id="aTypeL">Bạn muốn tham gia với vai trò</p><div class="chips" id="aType" role="radiogroup" aria-labelledby="aTypeL">
            <button type="button" class="chip on" role="radio" aria-checked="true" data-v="listener">Người lắng nghe</button><button type="button" class="chip" role="radio" aria-checked="false" data-v="supervisor">Giảng viên giám sát</button></div>
            <small id="aTypeHint">Sau khi xác nhận email, đơn của bạn được gửi tới admin. Tài khoản dùng được khi admin duyệt.</small></div>
          <div class="field"><label for="aNick">Tên gọi</label><input id="aNick" maxlength="20" required autocomplete="nickname" placeholder="Ví dụ: Lan"><small id="aNickHint">Tên hiện ở góc trên của trang khi bạn đăng nhập.</small></div>
          <div id="aListener">
            <div class="field"><label for="lName">Biệt danh hiển thị với sinh viên</label><input id="lName" maxlength="40" placeholder="Ví dụ: Hà My"><small>Không dùng họ tên thật hay số điện thoại.</small></div>
            <div class="field"><div class="two"><div><label for="lGender">Giới tính</label><select id="lGender"><option value="">Chọn…</option><option value="f">Nữ</option><option value="m">Nam</option></select></div>
              <div><label for="lYear">Sinh viên năm</label><select id="lYear"><option value="">Chọn…</option>${[1, 2, 3, 4, 5, 6].map(n => `<option>${n}</option>`).join('')}</select></div></div></div>
            <div class="field"><div class="two"><div><label for="lProv">Quê (tỉnh, thành)</label><select id="lProv"><option value="">Chọn…</option>${provOpts}</select></div>
              <div><label for="lTown">Huyện, thị xã (không bắt buộc)</label><input id="lTown" maxlength="60"></div></div></div>
            <div class="field"><p class="lb">Chủ đề bạn sẵn lòng nghe</p><div class="chips" id="lTopics" role="group" aria-label="Chủ đề">${TOPICS.map(t => `<button type="button" class="chip" role="checkbox" aria-checked="false" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
            <div class="field"><label for="lHob">Vài sở thích (cách nhau bằng dấu phẩy)</label><input id="lHob" maxlength="150" placeholder="Ví dụ: Nghe nhạc ballad, đi dạo chiều, đọc truyện"></div>
            <div class="field"><label for="lIntro">Một câu tự giới thiệu với sinh viên</label><textarea id="lIntro" maxlength="200" placeholder="Ví dụ: Năm nhất mình cũng từng khóc vì nhớ nhà."></textarea></div>
          </div>
          <div id="aSupervisor" hidden>
            <div class="field"><label for="sName">Họ và tên</label><input id="sName" maxlength="60" autocomplete="name"></div>
            <div class="field"><label for="sOrg">Đơn vị, vai trò</label><input id="sOrg" maxlength="100" placeholder="Ví dụ: Phòng Công tác sinh viên"></div>
            <div class="field"><label for="sNote">Ghi chú cho admin (không bắt buộc)</label><textarea id="sNote" maxlength="300"></textarea></div>
          </div>` : ''}
        <div class="field"><label for="aMail">Email</label><input id="aMail" type="email" required autocomplete="email"></div>
        <div class="field"><label for="aPass">Mật khẩu</label><input id="aPass" type="password" required minlength="8" autocomplete="${up ? 'new-password' : 'current-password'}">${up ? '<small>Ít nhất 8 ký tự.</small>' : '<small><button type="button" class="lnk" id="aForgot">Quên mật khẩu?</button></small>'}</div>
        <p id="aMsg" role="alert" style="font-size:13.5px;min-height:1em"></p>
        <div class="m-acts"><button type="button" class="btn btn-g" id="aSwitch">${up ? 'Đã có tài khoản' : 'Gửi đơn tham gia'}</button><button class="btn btn-a" id="aGo">${up ? 'Gửi đơn' : 'Đăng nhập'}</button></div>
      </form>`, c => {
      $('#aSwitch', c).addEventListener('click', () => openAuth(up ? 'in' : 'up'));
      $('#aForgot', c)?.addEventListener('click', () => openForgot($('#aMail', c).value.trim()));
      const type = () => up ? picked($('#aType', c))[0] : null;
      if (up) {
        chipPick($('#aType', c), false); chipPick($('#lTopics', c), true);
        $('#aType', c).addEventListener('click', () => {
          const t = type(); $('#aListener', c).hidden = t !== 'listener'; $('#aSupervisor', c).hidden = t !== 'supervisor';
        });
      }
      $('#authF', c).addEventListener('submit', async e => {
        e.preventDefault();
        const msg = $('#aMsg', c), go = $('#aGo', c), email = $('#aMail', c).value.trim(), password = $('#aPass', c).value, nick = up ? $('#aNick', c).value.trim() : '', t = type(), v = id => $('#' + id, c).value.trim();
        if (up && !nick) { msg.textContent = 'Hãy nhập tên gọi.'; return; }
        let application = null;
        if (t === 'listener') {
          application = { display_name: v('lName'), gender: v('lGender'), year: v('lYear'), province: v('lProv'), town: v('lTown'), topics: picked($('#lTopics', c)), hobbies: v('lHob').split(',').map(x => x.trim()).filter(Boolean).slice(0, 5), intro: v('lIntro') };
          const miss = [!application.display_name && 'biệt danh', !application.gender && 'giới tính', !application.year && 'năm học', !application.province && 'quê', !application.intro && 'giới thiệu'].filter(Boolean);
          if (miss.length) { msg.textContent = 'Hãy điền ' + miss.join(', ') + '.'; return; }
        } else if (t === 'supervisor') {
          application = { full_name: v('sName'), org: v('sOrg'), note: v('sNote') };
          if (!application.full_name || !application.org) { msg.textContent = 'Hãy điền họ tên và đơn vị.'; return; }
        }
        if (!/^\S+@\S+\.\S+$/.test(email)) { msg.textContent = 'Email chưa đúng.'; return; }
        if (password.length < 8) { msg.textContent = 'Mật khẩu cần ít nhất 8 ký tự.'; return; }
        go.disabled = true; msg.textContent = '';
        try {
          const meta = { nickname: nick, ...(application ? { requested_role: t, application } : {}) };
          const { data, error } = up ? await sb.auth.signUp({ email, password, options: { data: meta } }) : await sb.auth.signInWithPassword({ email, password });
          if (error) throw error;
          const wait = application ? ' Sau đó yêu cầu làm ' + ROLE[t].toLowerCase() + ' sẽ chờ admin duyệt.' : '';
          if (up && !data.session) { msg.textContent = 'Đã gửi email xác nhận. Mở email rồi quay lại đăng nhập nhé.' + wait; return; }
          closeModal(); toast(up ? 'Đã tạo tài khoản.' + wait : 'Đã đăng nhập.');
        } catch (err) {
          msg.textContent = /invalid login/i.test(err.message) ? 'Email hoặc mật khẩu chưa đúng.' : /already registered/i.test(err.message) ? 'Email này đã có tài khoản – hãy đăng nhập.' : /fetch|network/i.test(err.message) ? 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.' : 'Có lỗi: ' + err.message;
        } finally { go.disabled = false; }
      });
    });
  }
  // Quên mật khẩu: Supabase gửi email có link quay về trang này; mở link thì hiện hộp đặt mật khẩu mới (sự kiện PASSWORD_RECOVERY)
  function openForgot(prefill = '') {
    modal(`<p class="eyebrow">Tài khoản ULISTEN</p><h3 id="modalTitle">Quên mật khẩu</h3><p>Nhập email đã đăng ký. ULISTEN sẽ gửi link để bạn đặt mật khẩu mới.</p>
      <form id="fgF" novalidate><div class="field"><label for="fgMail">Email</label><input id="fgMail" type="email" required autocomplete="email" value="${esc(prefill)}"></div>
      <p id="fgMsg" role="alert" style="font-size:13.5px;min-height:1em"></p>
      <div class="m-acts"><button type="button" class="btn btn-g" id="fgBack">Quay lại đăng nhập</button><button class="btn btn-a" id="fgGo">Gửi link</button></div></form>`, c => {
      $('#fgBack', c).addEventListener('click', () => openAuth('in'));
      $('#fgF', c).addEventListener('submit', async e => {
        e.preventDefault(); const email = $('#fgMail', c).value.trim(), msg = $('#fgMsg', c), go = $('#fgGo', c);
        if (!/^\S+@\S+\.\S+$/.test(email)) { msg.textContent = 'Email chưa đúng.'; return; }
        go.disabled = true; msg.textContent = '';
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
        go.disabled = false;
        if (error) { console.error(error); msg.textContent = /rate|limit|seconds/i.test(error.message) ? 'Bạn vừa gửi yêu cầu. Đợi một lát rồi thử lại.' : 'Chưa gửi được: ' + error.message; return; }
        // không nói email có tồn tại hay không, để người ngoài không dò được ai đã đăng ký
        msg.textContent = 'Nếu email này đã đăng ký, bạn sẽ nhận được link đặt lại mật khẩu trong vài phút. Xem cả thư mục Spam.';
        go.remove();
      });
    });
  }
  function openNewPassword() {
    modal(`<p class="eyebrow">Tài khoản ULISTEN</p><h3 id="modalTitle">Đặt mật khẩu mới</h3>
      <form id="npF" novalidate><div class="field"><label for="npPass">Mật khẩu mới</label><input id="npPass" type="password" required minlength="8" autocomplete="new-password"><small>Ít nhất 8 ký tự.</small></div>
      <div class="field"><label for="npPass2">Nhập lại mật khẩu mới</label><input id="npPass2" type="password" required minlength="8" autocomplete="new-password"></div>
      <p id="npMsg" role="alert" style="font-size:13.5px;min-height:1em"></p>
      <div class="m-acts"><button class="btn btn-a" id="npGo">Lưu mật khẩu</button></div></form>`, c => $('#npF', c).addEventListener('submit', async e => {
      e.preventDefault(); const a = $('#npPass', c).value, b = $('#npPass2', c).value, msg = $('#npMsg', c), go = $('#npGo', c);
      if (a.length < 8) { msg.textContent = 'Mật khẩu cần ít nhất 8 ký tự.'; return; }
      if (a !== b) { msg.textContent = 'Hai mật khẩu chưa giống nhau.'; return; }
      go.disabled = true;
      const { error } = await sb.auth.updateUser({ password: a });
      go.disabled = false;
      if (error) { console.error(error); msg.textContent = /different|same/i.test(error.message) ? 'Mật khẩu mới phải khác mật khẩu cũ.' : 'Chưa lưu được: ' + error.message; return; }
      closeModal(); toast('Đã đổi mật khẩu. Bạn đang đăng nhập.');
    }));
  }
  function openAccount() {
    const r = me.request, s = me.profile?.status, link = { listener: ['#/truc', 'Lịch trực'], supervisor: ['#/giam-sat', 'Giám sát'], admin: ['#/admin', 'Quản trị'] }[me.profile?.role];
    const state = s === 'pending' ? `<div class="empty-note" style="margin-top:12px">Yêu cầu làm <b>${esc(ROLE[r?.requested_role]?.toLowerCase() || 'người lắng nghe')}</b> đang chờ admin duyệt. Trong lúc chờ, tài khoản chưa đặt hẹn hay nhận cuộc gọi được.</div>`
      : s === 'rejected' ? `<div class="empty-note" style="margin-top:12px">Yêu cầu làm ${esc(ROLE[r?.requested_role]?.toLowerCase() || 'người lắng nghe')} không được duyệt${r?.reason ? ': ' + esc(r.reason) : '.'} Hãy liên hệ nhóm ULISTEN nếu cần.</div>` : '';
    modal(`<p class="eyebrow">${esc(ROLE[me.profile?.role] || 'Tài khoản')}</p><h3 id="modalTitle">${esc(me.profile?.nickname || 'Tài khoản của bạn')}</h3><p>${esc(me.user.email)}</p>${state}
      <div class="m-acts">${link && s === 'active' ? `<a class="btn btn-g" href="${link[0]}">${link[1]}</a>` : '<button class="btn btn-g" data-close>Đóng</button>'}<button class="btn btn-a" id="aOut">Đăng xuất</button></div>`,
      c => $('#aOut', c).addEventListener('click', async () => { await sb.auth.signOut(); closeModal(); toast('Đã đăng xuất.'); }));
  }
  // bấm lại link bản đồ khi địa chỉ đã là #/ban-do thì không có sự kiện đổi trang, nên tự cuộn
  document.addEventListener('click', e => { const m = e.target.closest('a[href="#/ban-do"]'); if (m && location.hash === '#/ban-do') { e.preventDefault(); document.getElementById('mapBox').scrollIntoView({ behavior: 'smooth' }); } });
  document.addEventListener('click', e => { const s = e.target.closest('[data-scroll]'); if (!s) return; e.preventDefault(); const go = () => document.getElementById(s.dataset.scroll).scrollIntoView({ behavior: 'smooth' }); if (route().view !== 'home' || map.level !== 'country') { nav('#/'); setTimeout(go, 350); } else go(); });

  /* ==========================================================================
     BOOKING
     ========================================================================== */
  const B = { prov: null, scope: 'prov', g: '', topics: new Set(), day: 0, pick: null, step: 1, who: null };
  // Đặt hẹn theo 3 bước, mỗi màn một câu hỏi: 1 giọng (bộ lọc, ghép nhanh) → 2 người → 3 giờ
  function renderBook(k, params) {
    const p = PROV[k]; B.prov = k;
    B.scope = params.scope || (listenersIn(k).length ? 'prov' : 'region'); B.pick = null; B.who = null; B.step = 1;
    B.day = params.d != null && +params.d >= 0 && +params.d < DAYS ? +params.d : todayOver() ? 1 : 0;
    if (params.l) { const l = L.find(x => x.id === params.l); if (l) {
      if (l.prov !== k) B.scope = PROV[l.prov].r === p.r ? 'region' : 'any';
      B.who = l.id; B.step = 3;
      // không chỉ định giờ → mở ngay ngày rảnh sớm nhất của người này
      if (params.s == null) { const f = earliestAny([l]); if (f) { B.day = f.day; B.pick = { id: l.id, i: f.i }; } }
      else if (slotsOf(l, B.day)[+params.s] === 'f') B.pick = { id: l.id, i: +params.s }; } }
    if (params.step === '2' && B.step === 1) B.step = 2; // "Hẹn giờ khác" từ hàng chờ
    $('#bkStep1').textContent = 'Quê · ' + p.n;
    $('#fTopic').innerHTML = TOPICS.map(t => `<button class="chip" role="checkbox" aria-checked="${B.topics.has(t)}" data-t="${esc(t)}">${esc(t)}</button>`).join('');
    $$('#fGender .chip').forEach(c => c.classList.toggle('on', c.dataset.g === B.g));
    drawBook(); refreshBook();
  }
  // Khung giờ trên trang có thể đã cũ (người lắng nghe vừa đóng/mở giờ, người khác vừa đặt, hoặc đổi tài khoản
  // mà không tải lại trang): tải lại từ máy chủ, bỏ chọn giờ không còn trống, vẽ lại.
  let bookTimer = null;
  async function refreshBook() {
    if (!sb) return;
    await loadLive();
    if (route().view !== 'book') return;
    if (B.pick) { const l = L.find(x => x.id === B.pick.id); if (!l || slotsOf(l, B.day)[B.pick.i] !== 'f') B.pick = null; }
    drawBook();
  }
  function pool(scope) {
    const p = PROV[B.prov];
    return L.filter(l => scope === 'prov' ? l.prov === B.prov : scope === 'region' ? PROV[l.prov].r === p.r : true);
  }
  const freeOf = (l, d) => slotsOf(l, d).reduce((a, s, i) => s === 'f' ? a.concat(i) : a, []);
  const whoHtml = l => `<span class="grow"><span class="nm">${esc(l.name)}</span><span class="home">Quê ${esc(PROV[l.prov].n)} · ${R[PROV[l.prov].r].name}</span>${l.hobbies?.length ? `<span class="tags" aria-label="Sở thích">${l.hobbies.map(h => `<span class="tag">${esc(h)}</span>`).join('')}</span>` : ''}${l.intro ? `<span class="intro">“${esc(l.intro)}”</span>` : ''}</span>`;
  function drawBook(focus) {
    const p = PROV[B.prov], day = dayName(B.day);
    let list = pool(B.scope).filter(l => !B.g || l.g === B.g);
    const hit = l => l.topics.filter(t => B.topics.has(t)).length;
    list.sort((a, b) => hit(b) - hit(a) || (a.prov === B.prov ? -1 : 0) - (b.prov === B.prov ? -1 : 0));
    if (B.step === 3 && !L.some(x => x.id === B.who)) { B.step = 2; B.pick = null; }
    $('#book').dataset.wz = B.step;
    $$('#book .stepper li').forEach(li => { const s = +li.dataset.s; li.className = s < B.step ? 'is-done' : s === B.step ? 'on' : ''; li.toggleAttribute('aria-current', s === B.step); $('.n', li).textContent = s < B.step ? '✓' : s; });
    $('#fDay').innerHTML = Array.from({ length: DAYS }, (_, d) => `<button class="chip${d === B.day ? ' on' : ''}" data-d="${d}" aria-pressed="${d === B.day}">${cap(dayName(d))}${d === 0 && todayOver() ? ' (đã hết giờ)' : ''}</button>`).join('');
    if (B.step === 1) {
      const opts = [['prov', `Cùng tỉnh · ${p.n}`], ['region', `Cùng miền · ${R[p.r].name}`], ['any', 'Giọng nào cũng được']];
      $('#fScope').innerHTML = opts.map(([v, t]) => `<button class="opt" role="radio" aria-checked="${B.scope === v}" data-scope="${v}"><span class="rd"></span>${esc(t)}<span class="ct">${pool(v).length} người</span></button>`).join('');
      const e = earliestAny(list);
      $('#quick').innerHTML = e ? `${ICON.bolt}<div class="grow"><b>Ghép nhanh: người phù hợp rảnh sớm nhất</b><small>${esc(e.l.name)} · giọng ${esc(PROV[e.l.prov].n)} · ${SLOTS[e.i]} ${dayName(e.day)}</small></div><button class="btn btn-g btn-s" data-pick="${e.l.id}" data-i="${e.i}" data-day="${e.day}">Chọn luôn</button>` : `${ICON.bolt}<div class="grow"><b>Chưa có khung giờ trống phù hợp</b><small>Thử mở rộng phạm vi giọng hoặc bỏ bớt bộ lọc.</small></div>`;
      $('#talkNow').innerHTML = inShiftNow() && sb ? `<div class="grow"><b>Đang trong ca trực</b><small>Muốn nói chuyện ngay bây giờ? Mình tìm người lắng nghe rảnh trong 30 phút tới.</small></div><button type="button" class="btn btn-a btn-s" id="bkNow">Nói chuyện ngay</button>` : '';
      $('#talkNow').hidden = !$('#talkNow').innerHTML;
      $('#bkQ').textContent = 'Bạn muốn nghe giọng thế nào?';
      $('#bkSub').textContent = 'Chọn kiểu giọng và người bạn thấy dễ mở lòng – hoặc ghép nhanh với người rảnh sớm nhất.';
    } else if (B.step === 2) {
      $('#bkQ').textContent = `Ai sẽ lắng nghe bạn ${day}?`;
      $('#bkSub').textContent = list.length ? `${list.length} người hợp với lựa chọn của bạn. Chọn một người để xem giờ còn trống.` : 'Chưa có ai khớp lựa chọn của bạn.';
      const cards = list.map(l => { const fr = freeOf(l, B.day);
        return `<button class="lc card" data-who="${l.id}"${fr.length ? '' : ' aria-disabled="true"'}>${whoHtml(l)}<span class="lc-free">${fr.length ? `<b>${fr.length} giờ trống</b><small>sớm nhất ${SLOTS[fr[0]]}</small>` : `<small>Hết giờ trống ${day}</small>`}</span></button>`; }).join('');
      const wider = B.scope === 'prov' ? pool('region').length - pool('prov').length : B.scope === 'region' ? pool('any').length - pool('region').length : 0;
      const more = wider > 0 ? `<div class="more"><span>${wider} người khác ${B.scope === 'prov' ? 'ở ' + R[p.r].name : 'ở các miền khác'}</span><button data-scope="${B.scope === 'prov' ? 'region' : 'any'}">Mở rộng để xem thêm →</button></div>` : '';
      $('#grid').innerHTML = list.length ? `<div class="lcs">${cards}</div>${more}` : `<div class="none">Không có ai khớp bộ lọc. <button class="chip" data-scope="any" style="margin-left:8px">Xem tất cả người lắng nghe</button></div>`;
    } else {
      const l = L.find(x => x.id === B.who), sl = slotsOf(l, B.day);
      $('#bkQ').textContent = 'Mấy giờ thì tiện cho bạn?';
      $('#bkSub').textContent = 'Mỗi cuộc gọi 15, 20 hoặc 30 phút – bạn chọn khi xác nhận.';
      const cells = sl.map((s, i) => { const sel = B.pick && B.pick.id === l.id && B.pick.i === i;
        const lt = loc(+slotAt(B.day, i), true); // ở nước ngoài: kèm giờ địa phương
        if (s === 'f') return `<button class="cell ${sel ? 's' : 'f'}" data-pick="${l.id}" data-i="${i}" aria-pressed="${sel}" aria-label="${esc(l.name)} lúc ${SLOTS[i]}${lt ? ', ' + lt + ' giờ nơi bạn ở' : ''}">${sel ? '✓ ' : ''}${SLOTS[i]}${lt ? `<small>${lt} nơi bạn ở</small>` : ''}</button>`;
        const why = s === 'b' ? 'đã kín' : s === 'p' ? 'đã qua' : 'không trực';
        return `<div class="cell ${s === 'b' ? 'b' : 'o'}${s === 'p' ? ' past' : ''}" aria-label="${SLOTS[i]} ${why}">${SLOTS[i]}<small>${why}</small></div>`; }).join('');
      $('#grid').innerHTML = `<div class="who-pick card">${whoHtml(l)}<button class="lnk" data-step="2">Đổi người</button></div><div class="slots">${cells}</div>${sl.includes('f') ? '' : `<p class="none">${esc(l.name)} không còn giờ trống ${day}. Chọn ngày khác ở trên hoặc <button class="lnk" data-step="2">chọn người khác</button>.</p>`}`;
    }
    drawBar();
    if (focus) { scrollTo({ top: 0 }); $('#bkQ').focus({ preventScroll: true }); }
  }
  function drawBar() {
    const bar = $('#bkBar'); if (!B.pick || B.step !== 3) { bar.hidden = true; return; }
    const l = L.find(x => x.id === B.pick.id);
    bar.innerHTML = `<div class="grow"><b>${esc(l.name)} · giọng ${esc(PROV[l.prov].n)} · ${SLOTS[B.pick.i]} ${dayName(B.day)}${loc(+slotAt(B.day, B.pick.i)) ? ' (' + loc(+slotAt(B.day, B.pick.i)) + ')' : ''}</b><small>Gọi ngay trên web. Đến giờ, trang sẽ báo để bạn bấm “Vào cuộc gọi” – không cần số điện thoại.</small></div><button class="btn btn-a" id="bkGo">Tiếp tục</button>`;
    bar.hidden = false;
  }
  $('#book').addEventListener('click', e => {
    const t0 = e.target;
    if (t0.closest('#bkBar')) return; // nút Tiếp tục có xử lý riêng bên dưới
    const s = t0.closest('[data-scope]'); if (s) { B.scope = s.dataset.scope; drawBook(); return; }
    const g = t0.closest('[data-g]'); if (g) { B.g = g.dataset.g; $$('#fGender .chip').forEach(c => c.classList.toggle('on', c === g)); drawBook(); return; }
    const t = t0.closest('[data-t]'); if (t) { const v = t.dataset.t; B.topics.has(v) ? B.topics.delete(v) : B.topics.add(v); t.setAttribute('aria-checked', B.topics.has(v)); drawBook(); return; }
    const d = t0.closest('[data-d]'); if (d) { B.day = +d.dataset.d; B.pick = null; drawBook(); return; }
    const w = t0.closest('[data-who]'); if (w) { if (w.getAttribute('aria-disabled') === 'true') return; B.who = w.dataset.who; B.pick = null; B.step = 3; drawBook(true); return; }
    const c = t0.closest('[data-pick]'); if (c) { const jump = B.step !== 3; if (c.dataset.day != null) B.day = +c.dataset.day; B.who = c.dataset.pick; B.pick = { id: c.dataset.pick, i: +c.dataset.i }; B.step = 3; drawBook(jump); return; }
    const st = t0.closest('[data-step]'); if (st) { B.step = +st.dataset.step; B.pick = null; drawBook(true); return; }
    if (t0.closest('#bkNext')) { B.step = 2; drawBook(true); return; }
    // Nói chuyện ngay: có người rảnh trong 30 phút tới thì giữ chỗ luôn, không thì vào hàng chờ
    if (t0.closest('#bkNow')) { const e = freeSoon(pool(B.scope).filter(l => !B.g || l.g === B.g)) || freeSoon(L); if (e) { B.day = 0; B.who = e.l.id; B.pick = { id: e.l.id, i: e.i }; B.step = 3; drawBook(true); } else nav('#/hang-cho?p=' + B.prov); return; }
    if (t0.closest('#bkBack')) { if (B.step > 1) { B.step--; B.pick = null; drawBook(true); } else nav(`#/ban-do/${PROV[B.prov].r}/${B.prov}`); }
  });
  $('#bkBar').addEventListener('click', async e => {
    const go = e.target.closest('#bkGo'); if (!go) return;
    // kiểm tra lại với máy chủ ngay trước khi xác nhận: giờ đã chọn còn mở và còn trống không
    if (sb) {
      const was = B.pick; go.disabled = true; await refreshBook();
      if (B.pick !== was) { toast('Giờ bạn chọn vừa được người lắng nghe đóng hoặc đã có người đặt. Hãy chọn giờ khác.'); return; }
    }
    confirmBook();
  });
  function confirmBook() {
    // Sinh viên không cần tài khoản: chỉ nhập biệt danh; email không bắt buộc
    if (staff() && !active()) { openAccount(); return; } // tài khoản nội bộ đang chờ duyệt hoặc bị từ chối
    const l = L.find(x => x.id === B.pick.id), nick = (staff() ? me.profile?.nickname : null) || store.get('nick') || '';
    let minutes = 20;
    modal(`<p class="eyebrow">Xác nhận hẹn</p><h3 id="modalTitle">${esc(l.name)} · ${SLOTS[B.pick.i]} ${dayName(B.day)}</h3>
      <div class="field"><label for="nick">Biệt danh ẩn danh của bạn</label><input type="text" id="nick" maxlength="20" value="${esc(nick)}" placeholder="Ví dụ: Mây" autocomplete="off"><small>Người lắng nghe gọi bạn bằng tên này. Không cần tên thật, không cần tài khoản.</small></div>
      <div class="field"><label for="bkMail">Email (không bắt buộc)</label><input type="email" id="bkMail" maxlength="254" autocomplete="email" placeholder="ban@vidu.com"><small>Chỉ dùng để nhắc lịch và để giảng viên giám sát liên hệ nếu có Cảnh báo đỏ.</small><small id="bkMailMsg" role="alert" style="color:var(--red)"></small></div>
      <div class="field"><p class="lb" id="durL" style="font-size:14px;margin:0 0 8px;color:var(--ink-2)">Thời lượng</p><div class="chips" id="dur" role="radiogroup" aria-labelledby="durL">${[15, 20, 30].map(m => `<button type="button" class="chip${m === minutes ? ' on' : ''}" role="radio" aria-checked="${m === minutes}" data-m="${m}">${m} phút</button>`).join('')}</div></div>
      <label class="check"><input type="checkbox" id="c1"><span>Mình hiểu đây là cuộc trò chuyện <b>lắng nghe</b>, không thay thế tư vấn hay điều trị tâm lý.</span></label>
      <label class="check"><input type="checkbox" id="c2"><span>Mình biết cuộc gọi được giữ kín và không ghi âm. Nếu có dấu hiệu nguy hiểm tới tính mạng, giảng viên giám sát có thể kích hoạt hỗ trợ khẩn cấp.</span></label>
      <p id="bkMsg" role="alert" style="font-size:13.5px;margin-top:10px"></p>
      <div class="m-acts"><button class="btn btn-g" data-close>Quay lại</button><button class="btn btn-a" id="okBook" disabled>Xác nhận hẹn</button></div>`, c => {
      const mailOk = () => { const v = $('#bkMail', c).value.trim(); return !v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v); };
      // lỗi email báo ngay dưới ô email; #bkMsg giữ lỗi khi đặt hẹn (không bị xoá khi kiểm tra lại các ô)
      const ok = $('#okBook', c), upd = () => { ok.disabled = !($('#nick', c).value.trim() && $('#c1', c).checked && $('#c2', c).checked && mailOk()); $('#bkMailMsg', c).textContent = mailOk() ? '' : 'Email chưa đúng – hoặc để trống.'; };
      // gắn vào ô của hộp này, không gắn vào khung hộp thoại dùng chung (sẽ chạy cả ở các hộp thoại sau)
      $$('input', c).forEach(i => { i.addEventListener('input', upd); i.addEventListener('change', upd); }); upd();
      $('#dur', c).addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; minutes = +b.dataset.m; $$('#dur .chip', c).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); });
      ok.addEventListener('click', async () => {
        const nk = $('#nick', c).value.trim(); store.set('nick', nk);
        // giữ giờ đã chọn ngay lúc bấm: tạo phiên ẩn danh làm trang tải lại lịch và bỏ chọn giờ (vì giờ đó vừa thành "kín")
        const pick = { ...B.pick }, d = slotAt(B.day, pick.i), old = store.get('booking');
        let id = null, code;
        if (sb) {
          ok.disabled = true; $('#bkMsg', c).textContent = '';
          // chưa có phiên: tạo phiên ẩn danh (không email, không mật khẩu) để giữ lịch hẹn trên trình duyệt này
          let uid = me?.user.id;
          if (!uid) {
            const a = await sb.auth.signInAnonymously({ options: { data: { nickname: nk } } });
            if (a.error) { console.error(a.error); $('#bkMsg', c).textContent = /anonymous/i.test(a.error.message) ? 'Máy chủ chưa bật đặt lịch ẩn danh (Supabase → Authentication → Anonymous sign-ins).' : 'Chưa đặt được hẹn. Kiểm tra mạng rồi thử lại.'; upd(); return; }
            uid = a.data.user.id;
          }
          const { data, error } = await sb.from('bookings').insert({ student_id: uid, listener_id: l.id, nickname: nk, starts_at: d.toISOString(), minutes }).select('id, call_code').single();
          if (error) {
            const taken = error.code === '23505', closed = error.code === '42501'; // 42501: quyền truy cập chặn vì giờ không còn mở
            $('#bkMsg', c).textContent = taken ? 'Giờ này vừa có người đặt. Hãy chọn giờ khác nhé.' : closed ? 'Người lắng nghe vừa đóng giờ này. Hãy chọn giờ khác nhé.' : 'Chưa đặt được hẹn. Kiểm tra mạng rồi thử lại.';
            console.error(error); upd();
            if (taken) { live.taken.add(l.id + '|' + d.getTime()); B.pick = null; drawBook(); }
            if (closed) { B.pick = null; refreshBook(); }
            return;
          }
          id = data.id; code = data.call_code;
          live.taken.add(l.id + '|' + d.getTime());
          const mail = $('#bkMail', c).value.trim();
          // Đổi giờ mà không nhập lại email: giữ email đã để lại ở lịch cũ cho lịch mới
          let keep = mail;
          if (!keep && old?.id) { const r = await sb.from('booking_contacts').select('email').eq('booking_id', old.id).maybeSingle(); keep = r.data?.email || ''; }
          if (keep) { const r = await sb.from('booking_contacts').insert({ booking_id: id, email: keep }); if (r.error) { console.error(r.error); toast('Đã đặt hẹn, nhưng chưa lưu được email.'); } }
          // Đổi giờ: lịch mới đã giữ chỗ xong mới huỷ lịch cũ
          if (old?.id) { const r = await sb.from('bookings').update({ status: 'cancelled' }).eq('id', old.id); if (r.error) toast('Chưa huỷ được lịch cũ – hãy huỷ lại trong phòng chờ.'); else live.taken.delete(old.lid + '|' + old.at); }
        } else code = 'UL-' + String(d.getDate()).padStart(2, '0') + String(d.getMonth() + 1).padStart(2, '0') + '-' + Math.floor(1000 + Math.random() * 9000);
        store.set('booking', { id, lid: l.id, prov: l.prov, slot: pick.i, at: d.getTime(), nick: nk, minutes, code, made: Date.now() });
        closeModal(); nav('#/phong-cho');
      });
    });
  }

  /* ==========================================================================
     WAITING ROOM
     ========================================================================== */
  let waitTimer, micStream, micRaf;
  function stopMic() { cancelAnimationFrame(micRaf); if (micStream) { micStream.getTracks().forEach(t => t.stop()); micStream = null; } }
  const MOODS = [['Nặng lòng hơn', -2], ['Hơi nặng', -1], ['Như cũ', 0], ['Nhẹ hơn', 1], ['Nhẹ lòng nhiều', 2]];
  function renderWait() {
    const bk = store.get('booking'), root = $('#waitRoot');
    if (!bk) { root.innerHTML = `<div style="grid-column:1/-1;text-align:center"><h1>Bạn chưa có lịch hẹn nào</h1><p class="sub">Chọn quê của bạn để bắt đầu.</p><a class="btn btn-a" href="#/ban-do">Mở bản đồ tiếng quê</a></div>`; return; }
    // người lắng nghe có thể đã tạm nghỉ (không còn trong danh sách) – vẫn hiện lịch hẹn
    const l = L.find(x => x.id === bk.lid) || { id: bk.lid, name: 'Người lắng nghe' }, st = { notif: typeof Notification !== 'undefined' && Notification.permission === 'granted', mic: false };
    root.innerHTML = `<div class="lamp"><svg viewBox="-200 -200 400 400" aria-hidden="true"><defs><linearGradient id="arc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe2a6"/><stop offset="1" stop-color="#e48a45"/></linearGradient></defs><circle r="190" fill="none" style="stroke:var(--ink-3)" stroke-opacity=".12"/><circle r="160" fill="none" style="stroke:var(--ink-3)" stroke-opacity=".16" stroke-width="5"/><circle id="arcP" r="160" fill="none" stroke="url(#arc)" stroke-width="5" stroke-linecap="round" stroke-dasharray="1005" stroke-dashoffset="1005" transform="rotate(-90)" style="transition:stroke-dashoffset 1s linear"/></svg><div class="face"><div class="t">${hm(bk.at)}</div><div class="s" id="cd">…</div></div></div>
      <div><p class="eyebrow">Phòng chờ · ${dayName(dayOf(bk.at))}${loc(bk.at) ? ' · ' + loc(bk.at) : ''} · ${bk.minutes || 20} phút</p><h1>${esc(l.name)} sẽ trò chuyện với ${esc(bk.nick)} lúc ${hm(bk.at)}.</h1>
        <p class="sub">Đến giờ, nút “Vào cuộc gọi” sẽ sáng lên. Không cần nghĩ trước sẽ nói gì – “em mệt quá” cũng là một câu mở đầu rất ổn.</p>
        <div class="checklist">
          <div class="ck${st.notif ? ' ok' : ''}" id="ckN"><span class="n">${st.notif ? '✓' : '1'}</span><div class="grow"><b>Bật thông báo</b><small>Để trang nhắc bạn lúc ${hm(bk.at)}, kể cả khi đang ở tab khác.</small></div>${st.notif ? '' : '<button class="btn btn-g btn-s" id="btnN">Bật</button>'}</div>
          <div class="ck" id="ckM"><span class="n">2</span><div class="grow"><b>Kiểm tra micro</b><small id="micMsg">Nói thử một câu, vạch xanh sẽ nhảy theo giọng bạn.</small></div><div class="meter" id="micMeter" hidden>${'<i></i>'.repeat(12)}</div><button class="btn btn-g btn-s" id="btnM">Kiểm tra</button></div>
          <div class="ck"><span class="n">3</span><div class="grow"><b>Tìm một góc yên tĩnh</b><small>Đeo tai nghe nếu có, rót một cốc nước ấm.</small></div></div>
        </div>
        <div class="wait-acts"><button class="btn btn-a" id="btnJoin" disabled>Vào cuộc gọi</button>${sb ? '' : '<button class="btn btn-g btn-s" id="btnDemo">Vào sớm (bản demo)</button>'}<a class="lnk" href="#/hen/${bk.prov}?l=${bk.lid}">Đổi giờ</a><button class="lnk" id="btnCancel">Huỷ hẹn</button></div>
        <p style="font-size:13px;color:var(--ink-3);margin-top:18px">Mã hẹn ${esc(bk.code)} · Bạn có thể huỷ bất cứ lúc nào, không cần giải thích.</p></div>`;
    const tick = () => {
      const ms = bk.at - Date.now(), join = $('#btnJoin'); if (!join) return;
      const m = Math.ceil(ms / 60000); let label;
      if (ms <= 0 && ms > -20 * 60000) label = 'đến giờ rồi'; else if (ms <= -20 * 60000) label = 'đã qua giờ hẹn'; else if (m < 60) label = 'còn ' + m + ' phút'; else label = 'còn ' + Math.floor(m / 60) + ' giờ ' + (m % 60) + ' phút';
      // mở trước 10 phút, khớp với lúc người lắng nghe được bấm gọi (canStart); đóng khi hết thời lượng
      $('#cd').textContent = label; join.disabled = !(ms < 10 * 60000 && ms > -(bk.minutes || 20) * 60000);
      const frac = Math.max(0, Math.min(1, 1 - ms / (60 * 60000))); $('#arcP').style.strokeDashoffset = 1005 * (1 - frac);
      if (ms < 5 * 60000 && ms > 4 * 60000 && st.notif && !bk.notified) { bk.notified = true; store.set('booking', bk); try { new Notification('ULISTEN', { body: `${l.name} sẵn sàng lúc ${hm(bk.at)}. Vào cuộc gọi nhé.`, icon: 'favicon.svg' }); } catch (e) {} }
    };
    tick(); clearInterval(waitTimer); waitTimer = setInterval(tick, 15000);
    $('#btnN') && $('#btnN').addEventListener('click', async () => { if (typeof Notification === 'undefined') { toast('Trình duyệt này chưa hỗ trợ thông báo.'); return; } const r = await Notification.requestPermission(); if (r === 'granted') { $('#ckN').classList.add('ok'); $('#ckN .n').textContent = '✓'; $('#btnN').remove(); toast('Đã bật thông báo.'); } else toast('Bạn có thể bật lại thông báo trong cài đặt trình duyệt.'); });
    $('#btnM').addEventListener('click', async () => {
      try { stopMic(); micStream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { $('#micMsg').textContent = 'Chưa dùng được micro. Hãy bấm biểu tượng ổ khoá trên thanh địa chỉ và cho phép micro.'; return; }
      const ac = new (window.AudioContext || window.webkitAudioContext)(), an = ac.createAnalyser(); an.fftSize = 256; ac.createMediaStreamSource(micStream).connect(an);
      const buf = new Uint8Array(an.fftSize), bars = $$('#micMeter i'); $('#micMeter').hidden = false; $('#btnM').hidden = true; let heard = 0;
      const f = () => { an.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += (v - 128) ** 2; const lv = Math.min(1, Math.sqrt(s / buf.length) / 30); bars.forEach((b, i) => { const on = i / bars.length < lv; b.classList.toggle('on', on); b.style.height = (30 + (on ? 70 * (1 - i / bars.length * .5) : 0)) + '%'; }); if (lv > .25) heard++; if (heard > 12 && !$('#ckM').classList.contains('ok')) { $('#ckM').classList.add('ok'); $('#ckM .n').textContent = '✓'; $('#micMsg').textContent = 'Micro hoạt động tốt.'; } micRaf = requestAnimationFrame(f); }; f();
    });
    // Trước khi gọi: cuộc gọi chưa bắt đầu chỉ mở khi có giảng viên giám sát trực, rồi bắt buộc đọc giới hạn bảo mật
    const enter = async () => {
      if (sb && bk.id) {
        const [st, sh] = await Promise.all([sb.from('bookings').select('status').eq('id', bk.id).maybeSingle(), sb.rpc('shift_state')]);
        if (st.data?.status === 'booked' && !sh.error && sh.data !== 'on') {
          modal(`<p class="eyebrow">Chưa mở cuộc gọi</p><h3 id="modalTitle">Ca trực đang chờ giảng viên giám sát.</h3><p>Mỗi cuộc gọi đều cần một giảng viên giám sát trong ca để bạn được hỗ trợ kịp nếu cần. Lúc này chưa có ai vào ca, nên cuộc gọi chưa mở được. Bạn thử lại sau ít phút nhé.</p>
            <p class="sos-num">Nếu bạn đang gặp nguy hiểm, đừng chờ · <b>${esc(sosLine())}</b></p><div class="m-acts"><button class="btn btn-a" data-close>Mình sẽ thử lại</button></div>`);
          return;
        }
      }
      modal(`<p class="eyebrow">Trước khi vào cuộc gọi</p><h3 id="modalTitle">Giới hạn bảo mật</h3>
        <ul class="privacy"><li><b>Cuộc gọi không ghi âm</b> và không bật camera.</li><li><b>Mọi điều bạn chia sẻ được giữ kín.</b> Người lắng nghe không hỏi họ tên thật hay số điện thoại của bạn.</li><li>Chỉ khi <b>tính mạng gặp nguy hiểm</b>, giảng viên giám sát mới can thiệp hoặc liên hệ để bảo đảm an toàn cho bạn.</li></ul>
        <label class="check"><input type="checkbox" id="pvOk"><span>Mình đã đọc và hiểu những điều trên.</span></label>
        <div class="field"><p class="lb" id="mbL">Lúc này bạn thấy thế nào? <span>(không bắt buộc, ẩn danh)</span></p><div class="chips" id="mb" role="radiogroup" aria-labelledby="mbL">${MOODS.map(([t, v]) => `<button type="button" class="chip" role="radio" aria-checked="false" data-v="${v}">${t}</button>`).join('')}</div></div>
        <div class="m-acts"><button class="btn btn-g" data-close>Quay lại</button><button class="btn btn-a" id="pvGo" disabled>Vào cuộc gọi</button></div>`, c => {
        chipPick($('#mb', c), false);
        $('#pvOk', c).addEventListener('change', e => $('#pvGo', c).disabled = !e.target.checked);
        // cảm xúc trước cuộc gọi: gửi kèm đánh giá sau cuộc gọi để so trước và sau
        $('#pvGo', c).addEventListener('click', () => { const v = picked($('#mb', c))[0]; v != null ? store.set('moodBefore', { bid: bk.id, v: +v }) : store.del('moodBefore'); closeModal(); stopMic(); nav('#/goi'); });
      });
    };
    $('#btnJoin').addEventListener('click', enter); $('#btnDemo')?.addEventListener('click', enter);
    $('#btnCancel').addEventListener('click', () => modal(`<h3 id="modalTitle">Huỷ hẹn với ${esc(l.name)}?</h3><p>Huỷ cũng không sao đâu. Khi nào cần, ULISTEN vẫn ở đây mỗi tối.</p><div class="m-acts"><button class="btn btn-g" data-close>Giữ lịch hẹn</button><button class="btn btn-a" id="okCancel">Huỷ hẹn</button></div>`, c => $('#okCancel', c).addEventListener('click', async e => {
      if (sb && bk.id) {
        const btn = e.currentTarget; btn.disabled = true;
        const { error } = await sb.from('bookings').update({ status: 'cancelled' }).eq('id', bk.id);
        if (error) { btn.disabled = false; toast('Chưa huỷ được. Kiểm tra mạng rồi thử lại.'); return; }
        live.taken.delete(bk.lid + '|' + bk.at);
      }
      store.del('booking'); closeModal(); toast('Đã huỷ hẹn.'); nav('#/'); })));
  }

  /* ==========================================================================
     CALL – có Supabase: âm thanh thật giữa hai trình duyệt (WebRTC). Bản demo: phía bên kia được mô phỏng.
     ========================================================================== */
  const C = { t0: 0, timer: null, wait: null, raf: null, stream: null, ac: null, muted: false, id: 0, ch: null, peers: new Map(), vol: .8 };
  // C.id++ invalidates a start() still waiting on mic permission, so a late stream is closed instead of left open
  function endCallMedia() {
    C.id++; clearTimeout(C.wait); clearInterval(C.timer); cancelAnimationFrame(C.raf);
    if (C.stream) C.stream.getTracks().forEach(t => t.stop()); C.stream = null; if (C.ac) { C.ac.close(); C.ac = null; }
    C.peers.forEach(x => { if (x.pc) x.pc.close(); if (x.audio) { x.audio.pause(); x.audio.srcObject = null; } }); C.peers = new Map();
    if (C.ch) { sb.removeChannel(C.ch); C.ch = null; } C.send = C.bye = null;
  }

  // Tín hiệu qua kênh Supabase Realtime riêng tư 'call:<id lịch hẹn>' (quyền trong supabase/realtime.sql).
  // Mỗi cặp người trong cuộc gọi (sinh viên, người lắng nghe, giảng viên giám sát nếu vào) có một kết nối riêng.
  // Người vào sau chào 'hello'; trong mỗi cặp, bên có mã nhỏ hơn gửi offer (bên kia nhắc bằng 'hi') để hai bên không gọi chồng nhau.
  async function startRtc(o, ui) {
    // kênh riêng tư cần token đăng nhập; mở thẳng link cuộc gọi có thể chạy trước khi supabase-js tự gắn token
    const id = C.id, { data: { session } } = await sb.auth.getSession(); if (id !== C.id) return;
    if (session) await sb.realtime.setAuth(session.access_token);
    // Máy chủ TURN (Cloudflare, tài khoản tạm qua hàm turn-credentials) cho mạng chặn kết nối thẳng.
    // Không lấy được thì dùng STUN như cũ: cuộc gọi không bao giờ tệ hơn khi chưa có TURN.
    const stun = window.ICE_SERVERS || [{ urls: 'stun:stun.l.google.com:19302' }];
    let ice = stun;
    try { const { data, error } = await sb.functions.invoke('turn-credentials'); if (!error && data?.iceServers?.length) ice = data.iceServers.concat(stun); else if (error) console.warn('turn', error); } catch (e) { console.warn('turn', e); }
    if (id !== C.id) return;
    const self = (session?.user.id || 'x') + ':' + Math.random().toString(36).slice(2, 8); // mỗi tab một mã
    const ch = sb.channel('call:' + o.bookingId, { config: { private: true, broadcast: { self: false } } }), peers = C.peers;
    const send = (event, payload = {}) => ch.send({ type: 'broadcast', event, payload: { ...payload, from: self, role: o.role, name: o.selfName } });
    const forMe = p => !p.to || p.to === self;
    const peer = p => { let x = peers.get(p.from); if (!x) peers.set(p.from, x = { role: p.role, name: p.name, queued: [], seq: 0 }); return x; };
    const flush = async x => { for (const c of x.queued.splice(0)) await x.pc.addIceCandidate(c).catch(() => {}); };
    function newPc(pid, x) {
      if (x.pc) x.pc.close();
      const pc = x.pc = new RTCPeerConnection({ iceServers: ice });
      if (C.stream) C.stream.getTracks().forEach(t => pc.addTrack(t, C.stream)); else pc.addTransceiver('audio', { direction: 'recvonly' });
      pc.onicecandidate = e => { if (e.candidate) send('ice', { to: pid, c: e.candidate.toJSON() }); };
      pc.ontrack = e => {
        if (!x.audio) { x.audio = new Audio(); x.audio.autoplay = true; }
        x.audio.volume = C.vol; x.audio.srcObject = e.streams[0] || new MediaStream([e.track]); x.audio.play().catch(() => {}); ui.remote(x, x.audio.srcObject);
      };
      pc.onconnectionstatechange = () => {
        if (id !== C.id || x.pc !== pc) return; const s = pc.connectionState;
        if (s === 'connected') ui.connected(x);
        else if (s === 'disconnected') ui.status('Kết nối chập chờn…');
        else if (s === 'failed') { ui.status('Mất kết nối – đang thử nối lại…'); self < pid ? offer(pid, x) : send('hi', { to: pid }); }
      };
      return pc;
    }
    async function offer(pid, x) {
      x.queued = []; const pc = newPc(pid, x), seq = ++x.seq;
      await pc.setLocalDescription(await pc.createOffer()); send('offer', { to: pid, seq, sdp: pc.localDescription.toJSON() });
    }
    ch.on('broadcast', { event: 'hello' }, ({ payload: p }) => { const x = peer(p); self < p.from ? offer(p.from, x) : send('hi', { to: p.from }); })
      .on('broadcast', { event: 'hi' }, ({ payload: p }) => { if (!forMe(p)) return; const x = peer(p); if (self < p.from && (!x.pc || ['failed', 'closed'].includes(x.pc.connectionState))) offer(p.from, x); })
      .on('broadcast', { event: 'offer' }, async ({ payload: p }) => {
        if (!forMe(p)) return; const x = peer(p), pc = newPc(p.from, x);
        try { await pc.setRemoteDescription(p.sdp); await flush(x); await pc.setLocalDescription(await pc.createAnswer()); send('answer', { to: p.from, seq: p.seq, sdp: pc.localDescription.toJSON() }); }
        catch (e) { console.error(e); }
      })
      .on('broadcast', { event: 'answer' }, async ({ payload: p }) => {
        const x = peers.get(p.from); if (!forMe(p) || !x?.pc || p.seq !== x.seq || x.pc.signalingState !== 'have-local-offer') return;
        try { await x.pc.setRemoteDescription(p.sdp); await flush(x); } catch (e) { console.error(e); }
      })
      .on('broadcast', { event: 'ice' }, ({ payload: p }) => { if (!forMe(p)) return; const x = peer(p); if (x.pc && x.pc.remoteDescription) x.pc.addIceCandidate(p.c).catch(() => {}); else x.queued.push(p.c); })
      .on('broadcast', { event: 'bye' }, ({ payload: p }) => {
        const x = peers.get(p.from); if (!x || id !== C.id) return;
        if (x.pc) x.pc.close(); if (x.audio) { x.audio.pause(); x.audio.srcObject = null; } peers.delete(p.from); ui.left(x, !!p.quick);
      })
      .on('broadcast', { event: 'takeover' }, () => { if (id === C.id && ui.takeover) ui.takeover(); })
      .subscribe(s => {
        if (id !== C.id) return;
        if (s === 'SUBSCRIBED') send('hello');
        else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') ui.status('Chưa nối được kênh cuộc gọi. Tải lại trang để thử lại.');
      });
    C.ch = ch; C.send = send; C.bye = () => send('bye');
  }
  // Màn hình cuộc gọi dùng chung cho sinh viên và người lắng nghe.
  // o: { name, initial, meta, minutes, note (HTML), help: { title, sub, on }, endText, onEnd(dur) }
  function drawCall(o) {
    const root = $('#callRoot'); C.muted = false; C.t0 = 0;
    root.innerHTML = `<div class="badges"><span class="chip">Không ghi âm</span><span class="chip" id="net"><span class="live" style="background:var(--ok);box-shadow:0 0 0 4px rgba(var(--ok-rgb),.18)"></span>Kết nối tốt</span></div>
      <div class="ava" aria-hidden="true"><div class="r r1"></div><div class="r r2"></div><div class="r r3"></div><div class="core">${esc(o.initial)}</div></div>
      <div class="nm">${esc(o.name)}</div><div class="meta">${esc(o.meta)}</div>
      <div class="clock" id="clk" aria-live="off">00:00</div><div class="speaking" id="spk" aria-live="polite">Đang kết nối…</div>
      <aside class="side-note card">${o.note}</aside>
      ${o.help ? `<button class="help-btn" id="help">${ICON.hand}<span><b style="font-weight:400">${esc(o.help.title)}</b><small>${esc(o.help.sub)}</small></span></button>` : ''}
      <div class="ctrl"><button class="cb" id="cMute" aria-pressed="false"><span class="o">${ICON.mic}</span><span class="lb2">Tắt tiếng</span></button><button class="cb" id="cVol" aria-expanded="false"><span class="o">${ICON.vol}</span>Âm lượng</button><button class="cb end" id="cEnd"><span class="o">${ICON.end}Kết thúc</span></button><div class="vol" id="volBox" hidden><input type="range" min="0" max="100" value="80" aria-label="Âm lượng"></div></div>`;
    const rings = $$('.ava .r', root), spk = $('#spk');
    const start = async () => {
      let an = null, buf; const id = C.id;
      try { const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); if (id !== C.id) { s.getTracks().forEach(t => t.stop()); return; } C.stream = s; C.ac = new (window.AudioContext || window.webkitAudioContext)(); an = C.ac.createAnalyser(); an.fftSize = 256; C.ac.createMediaStreamSource(C.stream).connect(an); buf = new Uint8Array(an.fftSize); }
      catch (e) { if (id !== C.id) return; toast('Chưa dùng được micro – bạn vẫn có thể nghe. Hãy cho phép micro để nói.'); }
      const level = (a, b) => { a.getByteTimeDomainData(b); let s = 0; for (const v of b) s += (v - 128) ** 2; return Math.min(1, Math.sqrt(s / b.length) / 25); };
      const rtc = !!(sb && o.bookingId); let quiet = 0, status = '', talker = o.name;
      const beginClock = () => {
        if (C.t0) return; C.t0 = Date.now(); status = '';
        C.timer = setInterval(() => { const s = Math.floor((Date.now() - C.t0) / 1000); $('#clk').textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); if (s === ((o.minutes || 20) - 5) * 60) toast(o.fiveMin); }, 500);
      };
      const f = () => {
        const lv = an && !C.muted ? level(an, buf) : 0; let other = 0;
        if (rtc) C.peers.forEach(x => { if (x.an) { const v = level(x.an, x.buf); if (v > other) { other = v; talker = x.role === 'supervisor' ? 'Giảng viên giám sát' : x.name; } } });
        else if (C.t0) { const t = performance.now() / 1000; if (lv < .12) { quiet++; if (quiet > 90) other = Math.max(0, Math.sin(t * 2.1) * .5 + Math.sin(t * 5.3) * .25 + .2) * .5; } else quiet = 0; }
        rings.forEach((r, i) => r.style.setProperty('--s', 1 + Math.max(lv, other) * (0.06 + i * 0.03)));
        spk.textContent = status || (!C.t0 ? spk.textContent : lv >= .12 ? 'Bạn đang nói…' : other > .1 ? `${talker} đang nói…` : `${o.name} đang nghe bạn`);
        C.raf = requestAnimationFrame(f);
      };
      if (!rtc) { C.wait = setTimeout(beginClock, 1600); f(); return; }
      const net = t => { const n = $('#net'); if (n) n.lastChild.textContent = t; };
      status = `Đang chờ ${o.name} vào cuộc gọi…`; net('Đang kết nối'); f();
      const finish = (msg, quick) => { const dur = C.t0 ? Math.floor((Date.now() - C.t0) / 1000) : 0; endCallMedia(); closeModal(); toast(msg); o.onEnd(dur, quick); };
      startRtc(o, {
        status: t => { status = t; net('Đang kết nối'); },
        connected: x => {
          status = ''; net('Kết nối tốt'); beginClock();
          if (x.role === 'supervisor' && o.role !== 'supervisor' && !x.told) { x.told = true; toast('Giảng viên giám sát ca trực đã tham gia cuộc gọi.'); }
        },
        remote: (x, s) => { if (!C.ac) C.ac = new (window.AudioContext || window.webkitAudioContext)(); C.ac.resume().catch(() => {}); x.an = C.ac.createAnalyser(); x.an.fftSize = 256; x.buf = new Uint8Array(x.an.fftSize); C.ac.createMediaStreamSource(s).connect(x.an); },
        // Sinh viên rời → cuộc gọi kết thúc với mọi người. Người khác rời → sinh viên ở lại nếu còn người (ví dụ giảng viên giám sát đã tiếp quản).
        // quick: sinh viên bấm "Thoát nhanh"
        left: (x, quick) => {
          const who = x.role === 'supervisor' ? 'Giảng viên giám sát' : x.name;
          if (quick && x.role === 'student') finish('Người dùng đã rời nhanh.', true);
          else if (o.role === 'student' ? !C.peers.size : x.role === 'student') finish(`${who} đã kết thúc cuộc gọi.`);
          else toast(`${who} đã rời cuộc gọi.`);
        },
        takeover: o.onTakeover,
      });
    };
    start();
    $('#cMute').addEventListener('click', e => { C.muted = !C.muted; const b = e.currentTarget; b.setAttribute('aria-pressed', C.muted); b.querySelector('.o').innerHTML = C.muted ? ICON.micoff : ICON.mic; b.querySelector('.lb2').textContent = C.muted ? 'Bật tiếng' : 'Tắt tiếng'; if (C.stream) C.stream.getAudioTracks().forEach(t => t.enabled = !C.muted); toast(C.muted ? 'Đã tắt micro' : 'Đã bật micro'); });
    $('#cVol').addEventListener('click', e => { const v = $('#volBox'); v.hidden = !v.hidden; e.currentTarget.setAttribute('aria-expanded', !v.hidden); });
    $('#volBox input').addEventListener('input', e => { C.vol = e.target.value / 100; C.peers.forEach(x => { if (x.audio) x.audio.volume = C.vol; }); });
    $('#cEnd').addEventListener('click', () => modal(`<h3 id="modalTitle">Kết thúc cuộc trò chuyện?</h3><p>${o.endText}</p><div class="m-acts"><button class="btn btn-g" data-close>Nói tiếp</button><button class="btn btn-a" id="okEnd" style="background:var(--end);color:#fff;box-shadow:none">Kết thúc</button></div>`, c => $('#okEnd', c).addEventListener('click', async () => {
      const dur = C.t0 ? Math.floor((Date.now() - C.t0) / 1000) : 0;
      if (C.ch && C.bye) await Promise.race([C.bye(), new Promise(r => setTimeout(r, 1500))]).catch(() => {}); // báo bên kia trước khi rời kênh
      endCallMedia(); closeModal(); o.onEnd(dur); })));
    if (o.help) $('#help').addEventListener('click', o.help.on);
  }
  function renderCall(bid, as) {
    if (bid) { as === 'sup' ? renderSupCall(bid) : renderListenerCall(bid); return; }
    const bk = store.get('booking'); if (!bk) { nav('#/phong-cho'); return; }
    const l = L.find(x => x.id === bk.lid); if (!l) { nav('#/phong-cho'); return; }
    drawCall({ name: l.name, initial: l.name.split(' ').pop()[0], meta: `giọng ${PROV[l.prov].n} · năm ${l.year}`, minutes: bk.minutes, bookingId: bk.id, role: 'student', selfName: bk.nick,
      fiveMin: 'Còn khoảng 5 phút. Bạn có thể hẹn lần sau ở màn hình tiếp theo.',
      note: `<div class="row">${ICON.shield}<div><b style="font-weight:400">Ca trực có giám sát</b><div style="font-size:13px;color:var(--ink-3)" id="duty">${sb ? 'Đang kiểm tra ca trực…' : 'Giảng viên giám sát đang sẵn sàng'}</div></div></div><hr><p>Bạn có thể dừng bất cứ lúc nào. Không cần giải thích.</p><p>Cuộc gọi chỉ có giọng nói – không bật camera.</p>`,
      endText: `Bạn có thể hẹn lại ${esc(l.name)} bất cứ tối nào.`,
      onEnd: dur => { callHelp = null; const mb = store.get('moodBefore'); store.set('lastCall', { lid: l.id, prov: bk.prov, dur, bid: bk.id, moodBefore: mb?.bid === bk.id ? mb.v : null }); store.del('moodBefore'); store.del('booking'); nav('#/xong'); },
      help: null });
    // Nút "Mình cần giúp ngay" cố định ở góc màn hình mở hộp này trong lúc gọi
    callHelp = () => modal(`<p class="eyebrow" style="color:var(--red)">Cần giúp ngay</p><h3 id="modalTitle">Bạn không phải ở một mình với chuyện này.</h3>
      ${abroad() ? '' : '<a class="btn btn-a" href="tel:115" style="width:100%;margin-top:6px;background:var(--end);color:#fff;box-shadow:none">Gọi cấp cứu 115</a>'}
      <p class="sos-num">Số khẩn cấp · <b>${esc(sosLine())}</b></p>
      ${abroad() ? '' : NGAYMAI}
      <button class="btn btn-g" id="sup" style="width:100%;margin-top:10px">Nối với giảng viên giám sát ca trực</button>
      <div id="supMsg"></div>
      <p style="font-size:13.5px;margin-top:16px">Nếu bạn hoặc ai đó đang gặp nguy hiểm tới tính mạng, hãy gọi 115 hoặc đến cơ sở y tế gần nhất ngay.</p>
      <div class="m-acts"><button class="btn btn-g" data-close>Quay lại cuộc trò chuyện</button></div>`, c => $('#sup', c).addEventListener('click', async e => {
        const btn = e.currentTarget; btn.disabled = true;
        const ok = `<div class="sup"><span class="live" style="background:var(--ok);box-shadow:0 0 0 4px rgba(var(--ok-rgb),.2)"></span>`;
        if (!sb || !bk.id) { $('#supMsg', c).innerHTML = ok + 'Đã báo giảng viên giám sát ca trực. Họ đang tham gia cuộc gọi (bản demo).</div>'; return; }
        const { error } = await sb.from('safety_alerts').insert({ booking_id: bk.id, raised_by: me.user.id, risk: 'Sinh viên bấm "Mình cần giúp ngay" trong cuộc gọi' });
        if (error) { console.error(error); btn.disabled = false; $('#supMsg', c).innerHTML = '<p style="margin-top:10px;color:var(--red)">Chưa gửi được. Hãy gọi 115 nếu bạn đang gặp nguy hiểm.</p>'; return; }
        const duty = (await sb.rpc('supervisor_on_duty')).data;
        $('#supMsg', c).innerHTML = duty ? ok + 'Đã báo giảng viên giám sát ca trực. Họ sẽ vào cuộc gọi ngay.</div>' : '<p style="margin-top:10px;color:var(--red)">Đã gửi yêu cầu, nhưng lúc này chưa có giảng viên giám sát trong ca trực. Nếu bạn đang gặp nguy hiểm, hãy gọi số khẩn cấp ngay.</p>';
      }));
    if (sb) sb.rpc('supervisor_on_duty').then(({ data }) => { const d = $('#duty'); if (d) d.textContent = data ? 'Giảng viên giám sát đang trong ca trực' : 'Hiện chưa có giảng viên giám sát trong ca'; });
  }

  /* ---------- after call ---------- */
  function renderDone() {
    const lc = store.get('lastCall') || {}, l = L.find(x => x.id === lc.lid) || { id: lc.lid, name: 'người lắng nghe', prov: lc.prov };
    const opts = MOODS;
    const stars = (id, label) => `<div class="rate"><p class="lb" id="${id}L">${label}</p><div class="chips" id="${id}" role="radiogroup" aria-labelledby="${id}L">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="chip" role="radio" aria-checked="false" data-v="${n}" aria-label="${n} trên 5">${'★'.repeat(n)}</button>`).join('')}</div></div>`;
    const canSave = !!(sb && me && lc.bid);
    const uc = window.UCARE;
    $('#doneRoot').innerHTML = `<p class="eyebrow">Bước 4 · Kết nối</p><h1>Sau cuộc trò chuyện với ${esc(l.name)}, bạn thấy thế nào?</h1>
      <p class="lb" style="margin-top:22px">Cảm xúc của bạn lúc này · ẩn danh</p>
      <div class="scale" role="radiogroup" aria-label="Cảm xúc của bạn lúc này, ẩn danh">${opts.map(([t, v]) => `<button role="radio" aria-checked="false" aria-pressed="false" data-v="${v}"><b>${v > 0 ? '+' + v : v < 0 ? '−' + -v : v}</b>${t}</button>`).join('')}</div>
      ${stars('rExp', 'Trải nghiệm cuộc gọi')}${stars('rLis', 'Bạn thấy ' + esc(l.name) + ' lắng nghe thế nào?')}
      <div class="field" style="max-width:520px;margin:18px auto 0;text-align:left"><label for="rCmt">Điều bạn muốn nhắn ULISTEN (không bắt buộc)</label><textarea id="rCmt" maxlength="1000"></textarea></div>
      <label class="check"><input type="checkbox" id="ucare"><span>Mình muốn được giới thiệu tới <b>chuyên gia đối tác</b> để trò chuyện sâu hơn với chuyên gia.</span></label>
      <p style="font-size:13px;color:var(--ink-3)">${canSave ? 'Người lắng nghe không xem được câu trả lời của bạn, chỉ thấy điểm trung bình. Câu trả lời dùng để cải thiện dịch vụ.' : 'Câu trả lời ẩn danh, chỉ dùng để cải thiện dịch vụ.'}</p>
      <p id="rMsg" role="status" style="font-size:14px;min-height:1em"></p>
      <div class="m-acts" style="justify-content:center;max-width:520px;margin:12px auto 0"><button class="btn btn-a" id="rGo">Gửi đánh giá</button><a class="btn btn-g" href="${l.prov ? `#/hen/${l.prov}?l=${l.id}` : '#/ban-do'}">Đặt lịch mới</a><a class="btn btn-g" href="#/">Về trang chủ</a></div>
      ${uc ? `<div class="card ucare"><p class="eyebrow">Hỗ trợ chuyên sâu của Trường</p><h3>${esc(uc.name)}</h3><p>${esc(uc.desc)}</p>${(uc.contacts || []).length ? `<ul>${uc.contacts.map(x => `<li>${esc(x.label)}: ${x.href ? `<a href="${esc(x.href)}">${esc(x.value)}</a>` : esc(x.value)}</li>`).join('')}</ul>` : ''}</div>` : ''}`;
    const root = $('#doneRoot'), pick1 = id => +(picked($('#' + id, root))[0] || 0) || null;
    $$('.scale button', root).forEach(b => b.addEventListener('click', () => $$('.scale button', root).forEach(x => { x.setAttribute('aria-pressed', x === b); x.setAttribute('aria-checked', x === b); })));
    ['rExp', 'rLis'].forEach(id => chipPick($('#' + id, root), false));
    $('#rGo', root).addEventListener('click', async e => {
      const mood = $('.scale [aria-pressed="true"]', root), row = { experience: pick1('rExp'), listener_score: pick1('rLis'), mood: mood ? +mood.dataset.v : null, wants_referral: $('#ucare', root).checked, comment: $('#rCmt', root).value.trim() || null };
      if (row.experience == null && row.listener_score == null && row.mood == null && !row.wants_referral && !row.comment) { $('#rMsg', root).textContent = 'Chọn ít nhất một câu trả lời nhé.'; return; }
      const btn = e.currentTarget; btn.disabled = true;
      if (canSave) {
        let { error } = await sb.from('ratings').insert({ booking_id: lc.bid, student_id: me.user.id, ...row, ...(lc.moodBefore != null ? { mood_before: lc.moodBefore } : {}) });
        // cơ sở dữ liệu chưa có cột mood_before (chưa chạy lại schema.sql): vẫn lưu phần còn lại
        if (error?.code === 'PGRST204' && lc.moodBefore != null) ({ error } = await sb.from('ratings').insert({ booking_id: lc.bid, student_id: me.user.id, ...row }));
        if (error && error.code !== '23505') { console.error(error); btn.disabled = false; $('#rMsg', root).textContent = 'Chưa gửi được. Kiểm tra mạng rồi thử lại.'; return; }
        if (error) { $('#rMsg', root).textContent = 'Bạn đã đánh giá cuộc gọi này rồi. Cảm ơn bạn!'; btn.remove(); return; }
      }
      btn.remove(); store.del('lastCall');
      $('#rMsg', root).textContent = row.wants_referral ? 'Cảm ơn bạn! Chuyên gia đối tác sẽ liên hệ qua ULISTEN trong giờ hành chính.' : 'Cảm ơn bạn đã chia sẻ.';
    });
  }

  /* ==========================================================================
     LISTENER PORTAL – lịch trực, mở khung giờ, gọi theo Call ID, cảnh báo an toàn, báo cáo
     ========================================================================== */
  const callEnd = b => +new Date(b.starts_at) + b.minutes * 60000;
  const canStart = b => Date.now() >= +new Date(b.starts_at) - 10 * 60000 && Date.now() < callEnd(b); // mở trước 10 phút
  const chipPick = (box, multi) => box.addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    if (multi) b.classList.toggle('on'); else $$('.chip', box).forEach(x => x.classList.toggle('on', x === b));
    $$('.chip', box).forEach(x => x.setAttribute('aria-checked', x.classList.contains('on')));
  });
  const picked = box => $$('.chip.on', box).map(b => b.dataset.v);
  let portalTimer = null, portalSig = null, seenBk = null, pendingReport = null;

  async function renderPortal(force = true) {
    const root = $('#lpRoot');
    if (!sb) { root.innerHTML = `<h1>Trang người lắng nghe</h1><p class="sub">Cần kết nối Supabase (xem supabase/SETUP-SUPABASE.md).</p>`; return; }
    await liveReady;
    if (!staff()) { if (force) { root.innerHTML = `<h1>Trang người lắng nghe</h1><p class="sub">Đăng nhập bằng tài khoản người lắng nghe để xem lịch trực.</p><div class="row2"><button class="btn btn-a" id="lpIn">Đăng nhập</button></div>`; $('#lpIn').addEventListener('click', () => openAuth('in')); } return; }
    if (me.profile?.role !== 'listener') { root.innerHTML = `<h1>Trang người lắng nghe</h1><p class="sub">Tài khoản của bạn là ${esc(ROLE[me.profile?.role] || 'sinh viên')}. Trang này chỉ dành cho người lắng nghe đã được ULISTEN duyệt.</p>`; return; }
    const uid = me.user.id, from = new Date(vnMidnight(0)), to = new Date(+from + DAYS * 864e5);
    const [pf, bk, av, rp, sh] = await Promise.all([
      sb.from('listeners').select('*').eq('id', uid).maybeSingle(),
      sb.from('bookings').select('id, call_code, nickname, starts_at, minutes, status').eq('listener_id', uid).in('status', ['booked', 'in_call'])
        .gte('starts_at', new Date(Date.now() - 7 * 864e5).toISOString()).order('starts_at'),
      sb.from('availability').select('starts_at').eq('listener_id', uid).gte('starts_at', from.toISOString()).lt('starts_at', to.toISOString()),
      sb.from('listener_reports').select('booking_id').eq('listener_id', uid),
      sb.rpc('shift_state'), loadLive().catch(() => {})]);
    if (route().view !== 'listen') return;
    const err = [pf, bk, av, rp].find(r => r.error);
    if (err) { console.error(err.error); if (force) root.innerHTML = `<h1>Trang người lắng nghe</h1><p class="sub">Chưa tải được lịch trực. Kiểm tra mạng rồi tải lại trang.</p>`; return; }
    // vai trò listener nhưng chưa có hồ sơ (bảng listeners) thì không mở khung giờ được – báo rõ thay vì báo lỗi mạng
    if (!pf.data) { root.innerHTML = `<h1>Trang người lắng nghe</h1><p class="sub">Tài khoản của bạn đã được duyệt là người lắng nghe nhưng chưa có hồ sơ (tên, tỉnh, giới thiệu), nên chưa mở được khung giờ. Nhờ quản trị viên chạy supabase/add-listener.sql với email của bạn.</p>`; return; }
    const reported = new Set(rp.data.map(r => r.booking_id)), now = Date.now();
    const upcoming = bk.data.filter(b => b.status === 'booked' && callEnd(b) > now);
    const toReport = bk.data.filter(b => !reported.has(b.id) && (b.status === 'in_call' || callEnd(b) <= now));
    // Báo ca gọi mới (trang kiểm tra lại mỗi 30 giây khi đang mở)
    const ids = upcoming.map(b => b.id);
    if (seenBk) { const fresh = upcoming.filter(b => !seenBk.has(b.id)); if (fresh.length) { const b = fresh[0], msg = `Ca gọi mới: ${b.nickname} · ${hm(+new Date(b.starts_at))} ${dayName(dayOf(+new Date(b.starts_at)))}`; toast(msg); try { if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('ULISTEN', { body: msg, icon: 'favicon.svg' }); } catch (e) {} } }
    seenBk = new Set(ids);
    // Ca trực tối nay: giảng viên giám sát có đang trực không, ai đang trực cùng mình
    const duty = sh.error ? 'on' : sh.data, mates = L.filter(l => l.id !== uid).map(l => ({ l, open: SLOTS.map((s, i) => slotsOf(l, 0)[i] !== '-' ? s : null).filter(Boolean) })).filter(x => x.open.length);
    const curI = SLOTS.findIndex((_, i) => { const t = +slotAt(0, i); return t <= now && now < t + 30 * 60000; });
    const sig = JSON.stringify([bk.data.map(b => b.id + b.status + canStart(b)), [...reported], av.data.length, duty, mates.map(x => x.l.id + x.open.join()), curI]);
    if (!force && sig === portalSig) return; portalSig = sig;
    const open = new Set(av.data.map(a => +new Date(a.starts_at))), bookedAt = new Set(bk.data.map(b => +new Date(b.starts_at)));
    const callRow = (b, act) => { const at = +new Date(b.starts_at); return `<div class="li"><span class="av ${avCls(b.id)}">${esc(b.nickname[0])}</span><div class="grow"><div class="nm">${esc(b.nickname)}</div><div class="mt">${cap(dayName(dayOf(at)))} · ${hm(at)} · ${b.minutes} phút · Call ID ${esc(b.call_code)}</div></div>${act}</div>`; };
    root.innerHTML = `<p class="eyebrow">Người lắng nghe</p><h1>Xin chào, ${esc(pf.data?.display_name || me.profile.nickname || '')}</h1>
      <p class="sub">Đến giờ, bạn chủ động gọi cho sinh viên bằng Call ID. Nút gọi mở trước giờ hẹn 10 phút.</p>
      <div class="card shift-card" aria-live="polite"><b>Ca trực tối nay</b>
        <div class="shift-row"><span class="dot ${duty === 'on' ? 'on' : duty === 'closing' ? 'warn' : 'off'}"></span><div>Giảng viên giám sát: <b>${duty === 'on' ? 'đang trực' : duty === 'closing' ? 'đang đóng ca' : 'chưa có ai trong ca'}</b>${duty === 'on' ? '' : '<small>Chưa mở được cuộc gọi mới. Cuộc gọi đang diễn ra vẫn tiếp tục.</small>'}</div></div>
        <div class="shift-row"><span class="dot ${mates.length ? 'on' : 'off'}"></span><div>Trực cùng bạn: ${mates.length ? mates.map(x => `<b>${esc(x.l.name)}</b> <span class="mt">(${curI >= 0 && slotsOf(x.l, 0)[curI] !== '-' ? 'đang trong giờ trực' : x.open[0] + '–' + x.open[x.open.length - 1]})</span>`).join(', ') : 'tối nay chưa có ai khác mở giờ'}</div></div>
      </div>
      <div class="card sup-al" style="border-color:var(--line);margin-top:18px"><div class="row2" style="margin:0;justify-content:space-between"><b>Hồ sơ của bạn</b><button class="btn btn-g btn-s" id="lpEdit">Sửa hồ sơ</button></div>
        <dl class="kv" style="margin-top:8px"><dt>Tên hiển thị</dt><dd>${esc(pf.data.display_name)}</dd><dt>Quê</dt><dd>${esc([pf.data.town, PROV[pf.data.province]?.n].filter(Boolean).join(', '))}</dd><dt>Chủ đề</dt><dd>${esc((pf.data.topics || []).join(', ') || '—')}</dd><dt>Sở thích</dt><dd>${esc((pf.data.hobbies || []).join(', ') || '—')}</dd><dt>Giới thiệu</dt><dd>${esc(pf.data.intro || '—')}</dd></dl></div>
      ${toReport.length ? `<h2>Cần báo cáo</h2><div class="lst">${toReport.map(b => callRow(b, `<button class="btn btn-a btn-s" data-report="${b.id}">Báo cáo</button>`)).join('')}</div>` : ''}
      <h2>Ca gọi sắp tới</h2>
      ${upcoming.length ? `<div class="lst">${upcoming.map(b => callRow(b, canStart(b) ? (duty === 'on' ? `<a class="btn btn-a btn-s" href="#/truc/goi/${b.id}">Gọi ngay</a>` : '<span class="chip">Chờ giảng viên vào ca</span>') : `<span class="chip">Mở lúc ${hm(+new Date(b.starts_at) - 10 * 60000)}</span>`)).join('')}</div>` : `<div class="empty-note">Chưa có ca gọi nào. Mở thêm khung giờ bên dưới để sinh viên đặt hẹn.</div>`}
      <form class="row2" id="lpCode"><input id="lpCodeIn" placeholder="UL-XXXXXXXX" maxlength="12" autocomplete="off" aria-label="Nhập Call ID"><button class="btn btn-g btn-s">Gọi theo Call ID</button><span id="lpCodeMsg" role="alert" style="font-size:13.5px;color:var(--ink-3)"></span></form>
      <h2>Khung giờ nhận cuộc gọi</h2><p class="sub">Bấm để mở hoặc đóng một khung giờ. Giờ đã có người đặt không đóng được. Đang mở ${[...open].filter(t => t > now && !bookedAt.has(t)).length} khung giờ trống.</p>
      <div class="grid" role="grid" aria-label="Khung giờ nhận cuộc gọi 7 ngày tới" style="--n:${SLOTS.length}"><div class="gr head" role="row"><div class="gh" role="columnheader">Ngày</div>${SLOTS.map(s => `<div class="gh" role="columnheader">${s}</div>`).join('')}</div>
      ${Array.from({ length: DAYS }, (_, d) => `<div class="gr" role="row"><div class="who" role="rowheader"><div class="nm">${cap(dayName(d))}</div></div>${SLOTS.map((s, i) => { const t = slotAt(d, i).getTime();
        if (bookedAt.has(t)) return `<div class="cell b" role="gridcell" aria-label="${s} đã có người đặt"><span class="slot-m">${s}&nbsp;</span>kín</div>`;
        if (t <= now) return `<div class="cell o past" role="gridcell">đã qua</div>`;
        const on = open.has(t); return `<button class="cell ${on ? 's' : 'f off'}" role="gridcell" data-slot="${t}" aria-pressed="${on}" aria-label="${s} ${dayName(d)}: ${on ? 'đang mở' : 'đang đóng'}">${on ? '✓ ' : ''}${s}</button>`; }).join('')}</div>`).join('')}</div>`;
    $('#lpEdit').addEventListener('click', () => openListenerProfile(uid, pf.data));
    root.querySelectorAll('[data-report]').forEach(btn => btn.addEventListener('click', () => openReport(bk.data.find(b => b.id === btn.dataset.report), null, false)));
    $('#lpCode').addEventListener('submit', e => {
      e.preventDefault(); const code = $('#lpCodeIn').value.trim().toUpperCase(), b = upcoming.find(x => x.call_code === code) || bk.data.find(x => x.call_code === code && x.status === 'in_call');
      $('#lpCodeMsg').textContent = !code ? 'Nhập Call ID.' : !b ? 'Không có Call ID này trong lịch của bạn.' : !canStart(b) ? `Chưa tới giờ – mở lúc ${hm(+new Date(b.starts_at) - 10 * 60000)}.` : '';
      if (b && canStart(b)) nav('#/truc/goi/' + b.id);
    });
    root.querySelector('.grid').addEventListener('click', async e => {
      const c = e.target.closest('[data-slot]'); if (!c || c.disabled) return;
      const t = +c.dataset.slot, iso = new Date(t).toISOString(), on = c.getAttribute('aria-pressed') === 'true'; c.disabled = true;
      const { error } = on ? await sb.from('availability').delete().eq('listener_id', uid).eq('starts_at', iso) : await sb.from('availability').insert({ listener_id: uid, starts_at: iso });
      if (error) { console.error(error); toast('Chưa lưu được. Kiểm tra mạng rồi thử lại.'); c.disabled = false; return; }
      live && live.open[on ? 'delete' : 'add'](uid + '|' + t);
      renderPortal();
    });
    if (pendingReport) { const p = pendingReport; pendingReport = null; openReport(bk.data.find(b => b.id === p.id) || p.b, p.dur, p.alerted, p.quick); }
  }

  async function renderListenerCall(bid) {
    const root = $('#callRoot'); root.innerHTML = `<div class="nm" style="margin-top:30vh">Đang mở cuộc gọi…</div>`;
    await liveReady;
    const { data: b, error } = me ? await sb.from('bookings').select('id, call_code, nickname, starts_at, minutes, status, listener_id').eq('id', bid).maybeSingle() : { data: null };
    if (route().bid !== bid) return;
    if (error || !b || b.listener_id !== me?.user.id || !['booked', 'in_call'].includes(b.status)) { toast('Không mở được cuộc gọi này.'); nav('#/truc'); return; }
    // Chỉ mở cuộc gọi mới khi có giảng viên giám sát đang trực (cơ sở dữ liệu cũng chặn)
    if (b.status === 'booked') {
      const r = await sb.from('bookings').update({ status: 'in_call' }).eq('id', b.id).select('id');
      if (r.error || !r.data?.length) { console.error(r.error); toast('Chưa có giảng viên giám sát trong ca trực nên chưa mở được cuộc gọi mới.'); nav('#/truc'); return; }
    }
    let alerted = false;
    drawCall({ name: b.nickname, initial: b.nickname[0], meta: `Call ID ${b.call_code} · ${b.minutes} phút`, minutes: b.minutes, bookingId: b.id, role: 'listener', selfName: L.find(x => x.id === me.user.id)?.name || me.profile?.nickname || 'Người lắng nghe',
      onTakeover: () => modal(`<p class="eyebrow">Giảng viên giám sát tiếp quản</p><h3 id="modalTitle">Giảng viên giám sát sẽ trò chuyện tiếp với ${esc(b.nickname)}.</h3><p>Bạn đã làm đúng khi báo cảnh báo. Hãy rời cuộc gọi và điền báo cáo; bạn ấy vẫn ở lại cùng giảng viên giám sát.</p>
        <div class="m-acts"><button class="btn btn-a" id="tkLeave">Rời cuộc gọi</button></div>`, c => $('#tkLeave', c).addEventListener('click', async () => {
          const dur = C.t0 ? Math.floor((Date.now() - C.t0) / 1000) : 0;
          if (C.bye) await Promise.race([C.bye(), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
          endCallMedia(); closeModal(); pendingReport = { id: b.id, b, dur, alerted: true }; nav('#/truc'); })),
      fiveMin: 'Còn khoảng 5 phút – hãy nhẹ nhàng báo bạn ấy và khép lại cuộc trò chuyện.',
      note: `<div class="row">${ICON.shield}<div><b style="font-weight:400">Bạn không xử lý một mình</b><div style="font-size:13px;color:var(--ink-3)">Thấy dấu hiệu đáng lo, bấm Cảnh báo an toàn</div></div></div><hr><p>Lắng nghe, không phán xét, không vội khuyên.</p><p>Không hẹn liên lạc riêng ngoài nền tảng.</p>`,
      endText: 'Sau khi kết thúc, bạn điền báo cáo ngắn về cuộc gọi.',
      onEnd: (dur, quick) => { pendingReport = { id: b.id, b, dur, alerted, quick }; nav('#/truc'); },
      help: { title: 'Cảnh báo an toàn', sub: 'Báo ngay giảng viên giám sát ca trực', on: () => openAlert(b, () => alerted = true) } });
  }

  function openAlert(b, onSent) {
    const kinds = ['Có ý định tự hại hoặc tự tử', 'Đang gặp nguy hiểm từ người khác', 'Khủng hoảng cảm xúc nặng', 'Khác'];
    modal(`<p class="eyebrow" style="color:var(--red)">Cảnh báo an toàn</p><h3 id="modalTitle">Báo giảng viên giám sát ca trực</h3>
      <p>Cuộc gọi vẫn tiếp tục. Giảng viên giám sát nhận Call ID ${esc(b.call_code)}, thời gian cuộc gọi và điều bạn ghi dưới đây.</p>
      <div class="chips" id="rk" role="group" aria-label="Loại nguy cơ" style="margin-top:12px">${kinds.map(k => `<button type="button" class="chip" role="checkbox" aria-checked="false" data-v="${esc(k)}">${esc(k)}</button>`).join('')}</div>
      <div class="field"><label for="rkTxt">Bạn nhận thấy điều gì?</label><textarea id="rkTxt" maxlength="800" placeholder="Ví dụ: bạn ấy nói không muốn sống nữa"></textarea></div>
      <p id="rkMsg" role="alert" style="font-size:13.5px"></p>
      <div class="m-acts"><button class="btn btn-g" data-close>Quay lại cuộc gọi</button><button class="btn btn-a" id="rkGo" style="background:var(--end);color:#fff;box-shadow:none">Gửi cảnh báo</button></div>`, c => {
      chipPick($('#rk', c), true);
      $('#rkGo', c).addEventListener('click', async e => {
        const txt = $('#rkTxt', c).value.trim(), risk = [picked($('#rk', c)).join('; '), txt].filter(Boolean).join(' – ');
        if (!risk) { $('#rkMsg', c).textContent = 'Chọn loại nguy cơ hoặc ghi vài chữ.'; return; }
        const btn = e.currentTarget; btn.disabled = true;
        const { error } = await sb.from('safety_alerts').insert({ booking_id: b.id, raised_by: me.user.id, risk: risk.slice(0, 1000) });
        if (error) { console.error(error); btn.disabled = false; $('#rkMsg', c).textContent = 'Chưa gửi được. Thử lại, hoặc gọi trực tiếp giảng viên giám sát.'; return; }
        onSent();
        const duty = (await sb.rpc('supervisor_on_duty')).data;
        $('#rk', c).hidden = true; $('.field', c).hidden = true; btn.remove();
        $('#rkMsg', c).innerHTML = `<div class="sup"><span class="live" style="background:var(--ok);box-shadow:0 0 0 4px rgba(var(--ok-rgb),.2)"></span>Đã gửi cảnh báo tới giảng viên giám sát.</div>${duty ? '' : '<p style="margin-top:10px;color:var(--red)">Hiện chưa có giảng viên giám sát trong ca trực. Nếu có nguy hiểm tức thời, hãy hướng dẫn bạn ấy gọi 115.</p>'}`;
      });
    });
  }

  // Người lắng nghe tự sửa giới thiệu, chủ đề, huyện/thị xã. Tên, giới tính, năm học, quê do admin duyệt nên không sửa ở đây.
  function openListenerProfile(uid, p) {
    const has = new Set(p.topics || []);
    modal(`<p class="eyebrow">Người lắng nghe</p><h3 id="modalTitle">Sửa hồ sơ</h3>
      <p style="font-size:13.5px">Tên hiển thị, giới tính, năm học và quê đã được admin duyệt; muốn đổi, hãy nhờ admin.</p>
      <div class="field"><label for="peTown">Huyện, thị xã (không bắt buộc)</label><input id="peTown" maxlength="60" value="${esc(p.town || '')}"></div>
      <div class="field"><p class="lb">Chủ đề bạn sẵn lòng nghe</p><div class="chips" id="peTopics" role="group" aria-label="Chủ đề">${TOPICS.map(t => `<button type="button" class="chip${has.has(t) ? ' on' : ''}" role="checkbox" aria-checked="${has.has(t)}" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
      <div class="field"><label for="peHob">Vài sở thích (cách nhau bằng dấu phẩy)</label><input id="peHob" maxlength="150" value="${esc((p.hobbies || []).join(', '))}"></div>
      <div class="field"><label for="peIntro">Một câu tự giới thiệu với sinh viên</label><textarea id="peIntro" maxlength="200">${esc(p.intro || '')}</textarea><small><span id="peCount"></span>/200 ký tự</small></div>
      <p id="peMsg" role="alert" style="font-size:13.5px"></p>
      <div class="m-acts"><button class="btn btn-g" data-close>Huỷ</button><button class="btn btn-a" id="peGo">Lưu hồ sơ</button></div>`, c => {
      chipPick($('#peTopics', c), true);
      const intro = $('#peIntro', c), count = () => $('#peCount', c).textContent = intro.value.length; intro.addEventListener('input', count); count();
      $('#peGo', c).addEventListener('click', async e => {
        const row = { town: $('#peTown', c).value.trim() || null, topics: picked($('#peTopics', c)), hobbies: $('#peHob', c).value.split(',').map(x => x.trim()).filter(Boolean).slice(0, 5), intro: intro.value.trim() };
        if (!row.intro) { $('#peMsg', c).textContent = 'Hãy viết vài chữ giới thiệu để sinh viên biết bạn.'; return; }
        const btn = e.currentTarget; btn.disabled = true;
        const { data, error } = await sb.from('listeners').update(row).eq('id', uid).select('id');
        if (error || !data?.length) { console.error(error); btn.disabled = false; $('#peMsg', c).textContent = 'Chưa lưu được. Kiểm tra mạng rồi thử lại.'; return; }
        closeModal(); toast('Đã lưu hồ sơ.'); await loadLive(); renderPortal();
      });
    });
  }

  function openReport(b, dur, alerted, quick) {
    if (!b) return;
    modal(`<p class="eyebrow">Báo cáo sau cuộc gọi · ${esc(b.call_code)}</p><h3 id="modalTitle">Cuộc gọi với ${esc(b.nickname)}</h3>
      ${quick ? '<div class="empty-note" style="margin-top:8px"><b>Người dùng đã rời nhanh</b> (bấm “Thoát nhanh”). Có thể bạn ấy đang ở nơi không an toàn để nói chuyện. Hãy ghi chú cho giảng viên giám sát nếu thấy cần.</div>' : ''}
      <div class="field"><p class="lb">Cuộc gọi</p><div class="chips" id="rpDone" role="radiogroup"><button type="button" class="chip on" role="radio" aria-checked="true" data-v="1">Đã diễn ra</button><button type="button" class="chip" role="radio" aria-checked="false" data-v="0">Bạn ấy không vào</button></div></div>
      <div class="field" id="rpMinF"><label for="rpMin">Thời lượng (phút)</label><input id="rpMin" type="number" min="0" max="180" value="${dur != null ? Math.max(1, Math.round(dur / 60)) : b.minutes}"></div>
      <label class="check"><input type="checkbox" id="rpAlert"${alerted ? ' checked' : ''}><span>Có cảnh báo an toàn trong cuộc gọi</span></label>
      <div class="field"><p class="lb">Chủ đề chính</p><div class="chips" id="rpTopics" role="group" aria-label="Chủ đề chính">${TOPICS.map(t => `<button type="button" class="chip" role="checkbox" aria-checked="false" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
      <div class="field"><p class="lb">Mức lo ngại sau cuộc gọi</p><div class="chips" id="rpConcern" role="radiogroup">${['Thấp', 'Trung bình', 'Cao'].map((t, i) => `<button type="button" class="chip${i ? '' : ' on'}" role="radio" aria-checked="${!i}" data-v="${t}">${t}</button>`).join('')}</div></div>
      <div class="field"><label for="rpNote">Ghi chú cho giảng viên giám sát (không bắt buộc)</label><textarea id="rpNote" maxlength="1000"></textarea></div>
      <p id="rpMsg" role="alert" style="font-size:13.5px"></p>
      <div class="m-acts"><button class="btn btn-g" data-close>Để sau</button><button class="btn btn-a" id="rpGo">Gửi báo cáo</button></div>`, c => {
      ['#rpDone', '#rpConcern'].forEach(s => chipPick($(s, c), false)); chipPick($('#rpTopics', c), true);
      $('#rpDone', c).addEventListener('click', () => $('#rpMinF', c).hidden = picked($('#rpDone', c))[0] === '0');
      $('#rpGo', c).addEventListener('click', async e => {
        const done = picked($('#rpDone', c))[0] === '1', min = Math.round(+$('#rpMin', c).value);
        if (done && !(min >= 0 && min <= 180)) { $('#rpMsg', c).textContent = 'Thời lượng từ 0 đến 180 phút.'; return; }
        const btn = e.currentTarget; btn.disabled = true;
        const { error } = await sb.from('listener_reports').insert({ booking_id: b.id, listener_id: me.user.id, completed: done, minutes: done ? min : 0, had_alert: $('#rpAlert', c).checked,
          survey: { topics: picked($('#rpTopics', c)), concern: picked($('#rpConcern', c))[0], note: $('#rpNote', c).value.trim() } });
        if (error && error.code !== '23505') { console.error(error); btn.disabled = false; $('#rpMsg', c).textContent = 'Chưa gửi được. Kiểm tra mạng rồi thử lại.'; return; }
        const r = await sb.from('bookings').update({ status: done ? 'completed' : 'no_show' }).eq('id', b.id); if (r.error) console.error(r.error);
        closeModal(); toast(error ? 'Cuộc gọi này đã có báo cáo.' : 'Đã gửi báo cáo. Cảm ơn bạn!'); renderPortal();
      });
    });
  }

  /* ==========================================================================
     SUPERVISOR – ca trực, cảnh báo an toàn, cuộc gọi đang diễn ra, vào và tiếp quản cuộc gọi
     ========================================================================== */
  let supTimer = null, supSig = null, seenAlerts = null;
  const shortId = s => String(s || '').slice(0, 8);
  const when = ms => `${hm(ms)} ${dayName(dayOf(ms))}`; // giờ cuộc gọi (luôn buổi tối)
  const at = ms => { const d = dayOf(ms), x = vnd(ms); return `${hm(ms)} ${d === 0 ? 'hôm nay' : d === -1 ? 'hôm qua' : x.getUTCDate() + '/' + (x.getUTCMonth() + 1)}`; }; // giờ báo, giờ xử lý

  async function renderSup(force = true) {
    const root = $('#supRoot');
    if (!sb) { root.innerHTML = `<h1>Giám sát ca trực</h1><p class="sub">Cần kết nối Supabase (xem supabase/SETUP-SUPABASE.md).</p>`; return; }
    await liveReady;
    if (!staff()) { if (force) { root.innerHTML = `<h1>Giám sát ca trực</h1><p class="sub">Đăng nhập bằng tài khoản giảng viên giám sát.</p><div class="row2"><button class="btn btn-a" id="supIn">Đăng nhập</button></div>`; $('#supIn').addEventListener('click', () => openAuth('in')); } return; }
    if (!['supervisor', 'admin'].includes(me.profile?.role)) { root.innerHTML = `<h1>Giám sát ca trực</h1><p class="sub">Trang này chỉ dành cho giảng viên giám sát và admin. Tài khoản của bạn là ${esc(ROLE[me.profile?.role] || 'sinh viên')}.</p>`; return; }
    const now = Date.now(), iso = ms => new Date(ms).toISOString();
    const [al, act, sh, ls] = await Promise.all([
      sb.from('safety_alerts_full').select('*').order('created_at', { ascending: false }).limit(60),
      sb.from('bookings').select('id, call_code, nickname, starts_at, minutes, status, listener_id, student_id').in('status', ['booked', 'in_call'])
        .gte('starts_at', iso(now - 2 * 36e5)).lte('starts_at', iso(now + 3 * 36e5)).order('starts_at'),
      sb.from('supervisor_shifts').select('*').gt('ends_at', iso(now)).order('starts_at'),
      sb.from('listeners').select('id, display_name')]);
    if (route().view !== 'sup') return;
    const err = [al, act, sh, ls].find(r => r.error);
    if (err) { console.error(err.error); if (force) root.innerHTML = `<h1>Giám sát ca trực</h1><p class="sub">Chưa tải được dữ liệu. Kiểm tra mạng rồi tải lại trang.</p>`; return; }
    // lịch hẹn của các cảnh báo (tên gọi, trạng thái) – có thể đã kết thúc nên tải riêng
    const ids = [...new Set(al.data.map(a => a.booking_id))];
    const [bk, ct, pf] = await Promise.all([
      ids.length ? sb.from('bookings').select('id, nickname, status, minutes').in('id', ids) : { data: [] },
      ids.length ? sb.from('booking_contacts').select('booking_id, email').in('booking_id', ids) : { data: [] },
      sb.from('profiles').select('id, nickname').in('id', [...new Set(sh.data.map(s => s.supervisor_id))].concat(me.user.id))]);
    if (route().view !== 'sup') return;
    const MAIL = Object.fromEntries((ct.data || []).map(x => [x.booking_id, x.email])); // email sinh viên tự để lại (nếu có)
    const BK = Object.fromEntries((bk.data || []).map(b => [b.id, b])), LN = Object.fromEntries(ls.data.map(l => [l.id, l.display_name])), PN = Object.fromEntries((pf.data || []).map(p => [p.id, p.nickname || 'Giảng viên giám sát']));
    const open = al.data.filter(a => !a.resolved_at), done = al.data.filter(a => a.resolved_at).slice(0, 10);
    const onDuty = sh.data.filter(s => +new Date(s.starts_at) <= now), mine = onDuty.find(s => s.supervisor_id === me.user.id);
    // Ca đang đóng: thử đóng hẳn mỗi lần tải lại (đóng được khi không còn cuộc gọi đang diễn ra)
    if (mine?.closing) { const r = await sb.rpc('end_my_shift'); if (!r.error && r.data === 'ended') { toast('Các cuộc gọi đã kết thúc. Đã đóng ca.'); renderSup(); return; } }
    const inProgress = act.data.filter(b => b.status === 'in_call').length;
    // cảnh báo mới → báo ngay (trang tự tải lại mỗi 10 giây)
    if (seenAlerts) { const fresh = open.filter(a => !seenAlerts.has(a.id)); if (fresh.length) { const a = fresh[0], msg = `Cảnh báo an toàn · ${a.call_code}: ${a.risk.slice(0, 80)}`; toast(msg); try { if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('ULISTEN – cảnh báo an toàn', { body: msg, icon: 'favicon.svg', requireInteraction: true }); } catch (e) {} } }
    seenAlerts = new Set(open.map(a => a.id));
    const sig = JSON.stringify([al.data.map(a => a.id + !!a.resolved_at), act.data.map(b => b.id + b.status), sh.data.map(s => s.id + s.ends_at)]);
    if (!force && sig === supSig) return; supSig = sig;
    const joinable = b => b && ['booked', 'in_call'].includes(b.status);
    const who = (a, b) => a.raised_by === a.listener_id ? 'Người lắng nghe' : a.raised_by === a.student_id ? 'Sinh viên' : 'Giảng viên giám sát';
    const alertCard = a => { const b = BK[a.booking_id];
      return `<div class="card sup-al${a.resolved_at ? ' done' : ''}"><div class="row2" style="margin:0;justify-content:space-between"><b>${esc(a.call_code)} · ${who(a, b)} báo lúc ${at(+new Date(a.created_at))}</b>${a.resolved_at ? `<span class="chip">Đã xử lý ${at(+new Date(a.resolved_at))}</span>` : `<span class="chip on"><span class="live" style="background:var(--red)"></span>Chờ xử lý</span>`}</div>
        <p class="risk">${esc(a.risk)}</p>
        <dl class="kv"><dt>Call ID</dt><dd>${esc(a.call_code)}</dd><dt>Người lắng nghe</dt><dd>${esc(LN[a.listener_id] || '—')} · ID ${shortId(a.listener_id)}</dd><dt>Sinh viên</dt><dd>${esc(b?.nickname || '—')} · ID ${shortId(a.student_id)}</dd>${MAIL[a.booking_id] ? `<dt>Email liên hệ</dt><dd><a href="mailto:${esc(MAIL[a.booking_id])}">${esc(MAIL[a.booking_id])}</a></dd>` : ''}<dt>Giờ cuộc gọi</dt><dd>${when(+new Date(a.call_starts_at))}${b ? ` · ${b.minutes} phút · ${{ booked: 'chưa bắt đầu', in_call: 'đang gọi', completed: 'đã kết thúc', no_show: 'sinh viên không vào', cancelled: 'đã huỷ' }[b.status]}` : ''}</dd>${a.notes ? `<dt>Ghi chú xử lý</dt><dd>${esc(a.notes)}</dd>` : ''}</dl>
        ${a.resolved_at ? '' : `<div class="row2">${joinable(b) ? `<a class="btn btn-a btn-s" href="#/giam-sat/goi/${a.booking_id}">Vào cuộc gọi</a>` : ''}<button class="btn btn-g btn-s" data-resolve="${a.id}">Đánh dấu đã xử lý</button></div>`}</div>`; };
    root.innerHTML = `<p class="eyebrow">${me.profile.role === 'admin' ? 'Admin trực thay · <a href="#/admin">về trang Quản trị</a>' : 'Giảng viên giám sát'}</p><h1>Giám sát ca trực</h1>
      <div class="row2">${mine?.closing ? `<span class="chip"><span class="live" style="background:var(--amb)"></span>Đang đóng ca · không nhận cuộc gọi mới · chờ ${inProgress || 'các'} cuộc gọi đang diễn ra kết thúc</span>`
        : mine ? `<span class="chip on"><span class="live"></span>Bạn đang trực tới ${hm(+new Date(mine.ends_at))}</span><button class="btn btn-g btn-s" id="shEnd">Kết thúc ca</button>`
        : `<span class="chip">Bạn chưa vào ca</span><button class="btn btn-a btn-s" id="shStart">Vào ca 4 giờ</button>`}
        ${typeof Notification !== 'undefined' && Notification.permission !== 'granted' ? '<button class="btn btn-g btn-s" id="supNotif">Bật thông báo cảnh báo</button>' : ''}</div>
      <p class="sub">${onDuty.length ? 'Đang trực: ' + onDuty.map(s => esc(PN[s.supervisor_id] || 'Giảng viên giám sát') + (s.closing ? ' (đang đóng ca)' : ' (tới ' + hm(+new Date(s.ends_at)) + ')')).join(', ') : 'Chưa có giảng viên giám sát nào trong ca. Người lắng nghe và sinh viên sẽ được báo là chưa có người trực.'}</p>
      <h2>Cảnh báo chờ xử lý${open.length ? ` (${open.length})` : ''}</h2>
      ${open.length ? open.map(alertCard).join('') : '<div class="empty-note">Không có cảnh báo nào đang chờ.</div>'}
      <h2>Cuộc gọi đang diễn ra và sắp tới</h2>
      ${act.data.length ? `<div class="lst">${act.data.map(b => { const at = +new Date(b.starts_at); return `<div class="li"><span class="av ${avCls(b.id)}">${esc(b.nickname[0])}</span><div class="grow"><div class="nm">${esc(b.nickname)} · ${esc(LN[b.listener_id] || 'Người lắng nghe')}</div><div class="mt">${cap(when(at))} · ${b.minutes} phút · ${esc(b.call_code)} · ${b.status === 'in_call' ? 'đang gọi' : 'chưa bắt đầu'}</div></div>${b.status === 'in_call' ? `<a class="btn btn-g btn-s" href="#/giam-sat/goi/${b.id}">Vào nghe</a>` : ''}</div>`; }).join('')}</div>` : '<div class="empty-note">Không có cuộc gọi nào trong khoảng 2 giờ trước đến 3 giờ tới.</div>'}
      ${done.length ? `<h2>Đã xử lý gần đây</h2>${done.map(alertCard).join('')}` : ''}`;
    $('#shStart')?.addEventListener('click', async e => { e.currentTarget.disabled = true; const r = await sb.from('supervisor_shifts').insert({ supervisor_id: me.user.id, starts_at: iso(Date.now()), ends_at: iso(Date.now() + 4 * 36e5) }); if (r.error) { console.error(r.error); toast('Chưa vào ca được. Thử lại nhé.'); } renderSup(); });
    // Kết thúc ca: còn cuộc gọi đang diễn ra mà không ai trực thay thì ca chuyển sang "đang đóng" (ngừng mở cuộc gọi mới) và đóng hẳn khi các cuộc gọi kết thúc
    $('#shEnd')?.addEventListener('click', async e => {
      e.currentTarget.disabled = true; const r = await sb.rpc('end_my_shift');
      if (r.error) { console.error(r.error); toast('Chưa kết thúc ca được. Thử lại nhé.'); }
      else if (r.data === 'closing') toast('Còn cuộc gọi đang diễn ra và không có ai trực thay: đã ngừng mở cuộc gọi mới, ca sẽ đóng khi các cuộc gọi kết thúc.');
      else toast('Đã kết thúc ca.');
      renderSup();
    });
    $('#supNotif')?.addEventListener('click', async () => { const r = await Notification.requestPermission(); toast(r === 'granted' ? 'Đã bật thông báo cảnh báo.' : 'Bạn có thể bật lại trong cài đặt trình duyệt.'); renderSup(); });
    root.querySelectorAll('[data-resolve]').forEach(btn => btn.addEventListener('click', () => openResolve(al.data.find(a => a.id == btn.dataset.resolve))));
  }

  function openResolve(a) {
    modal(`<p class="eyebrow">Xử lý cảnh báo · ${esc(a.call_code)}</p><h3 id="modalTitle">Đánh dấu đã xử lý</h3><p class="risk">${esc(a.risk)}</p>
      <div class="field"><label for="rsNote">Đã làm gì? (bắt buộc)</label><textarea id="rsNote" maxlength="1000" placeholder="Ví dụ: đã vào cuộc gọi, đánh giá nguy cơ thấp, hẹn chuyên gia đối tác"></textarea></div>
      <p id="rsMsg" role="alert" style="font-size:13.5px"></p>
      <div class="m-acts"><button class="btn btn-g" data-close>Để sau</button><button class="btn btn-a" id="rsGo">Lưu</button></div>`, c => $('#rsGo', c).addEventListener('click', async e => {
      const notes = $('#rsNote', c).value.trim(); if (!notes) { $('#rsMsg', c).textContent = 'Ghi ngắn gọn việc đã làm.'; return; }
      const btn = e.currentTarget; btn.disabled = true;
      const { error } = await sb.from('safety_alerts').update({ resolved_at: new Date().toISOString(), resolved_by: me.user.id, notes }).eq('id', a.id);
      if (error) { console.error(error); btn.disabled = false; $('#rsMsg', c).textContent = 'Chưa lưu được. Thử lại nhé.'; return; }
      closeModal(); toast('Đã lưu.'); renderSup();
    }));
  }

  async function renderSupCall(bid) {
    const root = $('#callRoot'); root.innerHTML = `<div class="nm" style="margin-top:30vh">Đang vào cuộc gọi…</div>`;
    await liveReady;
    const { data: b, error } = ['supervisor', 'admin'].includes(me?.profile?.role) ? await sb.from('bookings').select('id, call_code, nickname, starts_at, minutes, status, listener_id').eq('id', bid).maybeSingle() : { data: null };
    if (route().bid !== bid) return;
    if (error || !b || !['booked', 'in_call'].includes(b.status)) { toast('Cuộc gọi này đã kết thúc hoặc không mở được.'); nav('#/giam-sat'); return; }
    const lname = L.find(x => x.id === b.listener_id)?.name || 'người lắng nghe';
    drawCall({ name: b.nickname, initial: b.nickname[0], meta: `Call ID ${b.call_code} · cùng ${lname}`, minutes: b.minutes, bookingId: b.id, role: 'supervisor', selfName: 'Giảng viên giám sát',
      fiveMin: 'Cuộc hẹn còn khoảng 5 phút – bạn có thể tiếp tục nếu cần.',
      note: `<div class="row">${ICON.shield}<div><b style="font-weight:400">Bạn đang giám sát</b><div style="font-size:13px;color:var(--ink-3)">Hai bên được báo khi bạn vào</div></div></div><hr><p>Đánh giá mức nguy cơ. Nguy hiểm tức thời: hướng dẫn gọi 115.</p><p>"Tiếp quản" mời người lắng nghe rời đi, bạn ở lại với sinh viên.</p>`,
      endText: 'Bạn rời cuộc gọi; sinh viên và người lắng nghe vẫn tiếp tục.',
      onEnd: () => nav('#/giam-sat'),
      help: { title: 'Tiếp quản cuộc gọi', sub: `Mời ${lname} rời đi, bạn ở lại`, on: () => { if (!C.send) return; C.send('takeover'); toast(`Đã mời ${lname} rời cuộc gọi.`); } } });
  }

  /* ==========================================================================
     ADMIN – duyệt yêu cầu làm người lắng nghe / giảng viên giám sát, quản lý vai trò tài khoản
     ========================================================================== */
  let adminTimer = null, adminSig = null, seenReq = null;
  const GENDER = { f: 'Nữ', m: 'Nam' }, STATUS = { active: 'đang dùng', pending: 'chờ duyệt', rejected: 'bị từ chối' };

  const hourOpts = (from, to, sel) => Array.from({ length: (to - from) / 30 + 1 }, (_, i) => from + i * 30).map(m => `<option value="${m}"${m === sel ? ' selected' : ''}>${hhmm(m)}</option>`).join('');
  async function renderAdmin(force = true) {
    const root = $('#adminRoot');
    if (!sb) { root.innerHTML = `<h1>Quản trị</h1><p class="sub">Cần kết nối Supabase (xem supabase/SETUP-SUPABASE.md).</p>`; return; }
    await liveReady;
    if (!staff()) { if (force) { root.innerHTML = `<h1>Quản trị</h1><p class="sub">Đăng nhập bằng tài khoản admin.</p><div class="row2"><button class="btn btn-a" id="adIn">Đăng nhập</button></div>`; $('#adIn').addEventListener('click', () => openAuth('in')); } return; }
    if (me.profile?.role !== 'admin') { root.innerHTML = `<h1>Quản trị</h1><p class="sub">Trang này chỉ dành cho admin. Tài khoản của bạn là ${esc(ROLE[me.profile?.role] || 'sinh viên')}.</p>`; return; }
    const [rq, us, hr] = await Promise.all([
      sb.from('role_requests').select('id, user_id, email, requested_role, details, status, reason, created_at, decided_at').order('created_at', { ascending: false }).limit(100),
      sb.rpc('admin_users'),
      sb.from('shift_hours').select('open_min, close_min').maybeSingle()]);
    if (hr.data) applyHours(hr.data.open_min, hr.data.close_min); // luôn hiện giờ đang lưu trong cơ sở dữ liệu
    if (route().view !== 'admin') return;
    const err = [rq, us].find(r => r.error);
    if (err) { console.error(err.error); if (force) root.innerHTML = `<h1>Quản trị</h1><p class="sub">Chưa tải được dữ liệu. Kiểm tra mạng rồi tải lại trang.</p>`; return; }
    const pending = rq.data.filter(r => r.status === 'pending'), done = rq.data.filter(r => r.status !== 'pending').slice(0, 10);
    const nick = Object.fromEntries(us.data.map(u => [u.id, u.nickname]));
    if (seenReq) { const fresh = pending.filter(r => !seenReq.has(r.id)); if (fresh.length) toast(`Yêu cầu mới: ${fresh[0].email} xin làm ${ROLE[fresh[0].requested_role].toLowerCase()}`); }
    seenReq = new Set(pending.map(r => r.id));
    const sig = JSON.stringify([rq.data.map(r => r.id + r.status), us.data.map(u => u.id + u.role + u.status), HOURS]);
    if (!force && sig === adminSig) return; adminSig = sig;
    const kv = pairs => `<dl class="kv">${pairs.filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
    const details = r => { const d = r.details || {}; return r.requested_role === 'listener'
      ? kv([['Tên hiển thị', d.display_name], ['Giới tính', GENDER[d.gender]], ['Năm học', d.year && 'Năm ' + d.year], ['Quê', PROV[d.province]?.n], ['Huyện, thị xã', d.town], ['Chủ đề', (d.topics || []).join(', ')], ['Giới thiệu', d.intro]])
      : kv([['Họ và tên', d.full_name], ['Đơn vị, vai trò', d.org], ['Ghi chú', d.note]]); };
    const reqCard = r => `<div class="card sup-al${r.status === 'pending' ? '' : ' done'}" style="${r.status === 'pending' ? 'border-color:var(--amb-line)' : ''}">
        <div class="row2" style="margin:0;justify-content:space-between"><b>${esc(r.email || '')} · xin làm ${ROLE[r.requested_role].toLowerCase()}</b><span class="chip${r.status === 'pending' ? ' on' : ''}">${r.status === 'pending' ? 'Chờ duyệt' : r.status === 'approved' ? 'Đã duyệt' : 'Đã từ chối'} · ${at(+new Date(r.decided_at || r.created_at))}</span></div>
        ${kv([['Tên gọi', nick[r.user_id]], ['Gửi lúc', at(+new Date(r.created_at))]])}${details(r)}${r.reason ? kv([['Lý do', r.reason]]) : ''}
        ${r.status === 'pending' ? `<div class="row2"><button class="btn btn-a btn-s" data-approve="${r.id}">Duyệt</button><button class="btn btn-g btn-s" data-reject="${r.id}">Từ chối</button></div>` : ''}</div>`;
    root.innerHTML = `<p class="eyebrow">Quản trị viên</p><h1>Quản trị</h1><div class="row2"><a class="btn btn-g btn-s" href="#/giam-sat">Mở trang Giám sát (vào ca, cảnh báo an toàn)</a></div>
      <p class="sub">Duyệt người lắng nghe và giảng viên giám sát mới, đổi vai trò tài khoản. Trang tự tải lại mỗi 30 giây.</p>
      <h2>Giờ trực</h2>
      <div class="card" style="padding:18px"><p class="sub" style="margin:0 0 12px">Áp dụng cho mọi ngày, giờ Việt Nam, chia thành các khung 30 phút. Đổi giờ thì người lắng nghe phải mở lại lịch cho các khung mới; lịch hẹn đã đặt vẫn giữ nguyên. Người đang mở trang thấy giờ mới sau khi tải lại.</p>
        <div class="row2" style="margin:0;align-items:center"><label>Mở <select id="adOpen">${hourOpts(0, 1410, HOURS.open)}</select></label><label>Đóng <select id="adClose">${hourOpts(30, 1440, HOURS.close)}</select></label><button class="btn btn-a btn-s" id="adHours">Lưu giờ trực</button></div><div id="adHoursMsg" class="sub" style="margin:8px 0 0"></div></div>
      <h2>Yêu cầu chờ duyệt${pending.length ? ` (${pending.length})` : ''}</h2>
      ${pending.length ? pending.map(reqCard).join('') : '<div class="empty-note">Không có yêu cầu nào đang chờ.</div>'}
      <h2>Tài khoản (${us.data.length})</h2>
      <div class="lst">${us.data.map(u => `<div class="li"><span class="av ${avCls(u.id)}">${esc((u.nickname || u.email || '?')[0])}</span><div class="grow"><div class="nm">${esc(u.nickname || '—')} · ${esc(u.email)}</div><div class="mt">${esc(ROLE[u.role] || u.role)} · ${STATUS[u.status] || u.status} · tạo ${at(+new Date(u.created_at))}${u.last_sign_in_at ? ' · đăng nhập ' + at(+new Date(u.last_sign_in_at)) : ''}</div></div>
        ${/@ulisten\.invalid$/.test(u.email) ? '<span class="chip" title="Người lắng nghe mẫu tạo bằng seed-demo.sql, không đăng nhập được. Đổi vai trò sẽ ẩn hồ sơ và xoá khung giờ của họ.">Tài khoản mẫu</span>' : ''}${u.id === me.user.id ? '<span class="chip">Bạn</span>' : `<select class="ad-role" data-user="${u.id}" aria-label="Vai trò của ${esc(u.nickname || u.email)}">${Object.entries(ROLE).map(([k, v]) => `<option value="${k}"${k === u.role ? ' selected' : ''}>${v}</option>`).join('')}</select><button class="btn btn-g btn-s ad-del" data-del="${u.id}" aria-label="Xoá tài khoản ${esc(u.nickname || u.email)}">Xoá</button>`}</div>`).join('')}</div>
      ${done.length ? `<h2>Đã xử lý gần đây</h2>${done.map(reqCard).join('')}` : ''}`;
    $('#adHours').addEventListener('click', async e => {
      const open = +$('#adOpen').value, close = +$('#adClose').value, msg = $('#adHoursMsg');
      if (open >= close) { msg.textContent = 'Giờ mở phải trước giờ đóng.'; return; }
      e.currentTarget.disabled = true;
      const { data, error } = await sb.from('shift_hours').update({ open_min: open, close_min: close }).eq('id', true).select('open_min, close_min');
      e.currentTarget.disabled = false;
      if (error || !data?.length) { console.error(error); msg.textContent = error?.code === '42P01' || error?.code === 'PGRST205' ? 'Chưa có bảng giờ trực: chạy lại schema.sql trong Supabase.' : 'Chưa lưu được. Thử lại nhé.'; return; }
      applyHours(data[0].open_min, data[0].close_min); updateStatus(); renderAdmin();
      toast(`Đã đổi giờ trực thành ${shiftText()}. Nhắc người lắng nghe mở lịch cho các khung mới.`);
    });
    root.querySelectorAll('[data-approve]').forEach(b => b.addEventListener('click', async () => {
      const r = pending.find(x => x.id == b.dataset.approve); b.disabled = true;
      const { error } = await sb.rpc('decide_request', { req_id: r.id, approve: true });
      if (error) { console.error(error); b.disabled = false; toast('Chưa duyệt được: ' + error.message); return; }
      toast(`Đã duyệt ${r.email} làm ${ROLE[r.requested_role].toLowerCase()}.`); renderAdmin();
    }));
    root.querySelectorAll('[data-reject]').forEach(b => b.addEventListener('click', () => {
      const r = pending.find(x => x.id == b.dataset.reject);
      modal(`<p class="eyebrow">Từ chối yêu cầu</p><h3 id="modalTitle">${esc(r.email)} xin làm ${ROLE[r.requested_role].toLowerCase()}</h3>
        <div class="field"><label for="rjWhy">Lý do (người xin sẽ thấy)</label><textarea id="rjWhy" maxlength="500" placeholder="Ví dụ: Bạn cần hoàn thành khoá đào tạo trước"></textarea></div>
        <p id="rjMsg" role="alert" style="font-size:13.5px"></p>
        <div class="m-acts"><button class="btn btn-g" data-close>Để sau</button><button class="btn btn-a" id="rjGo">Từ chối</button></div>`, c => $('#rjGo', c).addEventListener('click', async e => {
        const why = $('#rjWhy', c).value.trim(); if (!why) { $('#rjMsg', c).textContent = 'Ghi lý do để người xin biết.'; return; }
        const btn = e.currentTarget; btn.disabled = true;
        const { error } = await sb.rpc('decide_request', { req_id: r.id, approve: false, why });
        if (error) { console.error(error); btn.disabled = false; $('#rjMsg', c).textContent = 'Chưa lưu được: ' + error.message; return; }
        closeModal(); toast('Đã từ chối yêu cầu.'); renderAdmin();
      }));
    }));
    root.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
      const u = us.data.find(x => x.id === b.dataset.del), name = esc(u.nickname || u.email);
      modal(`<p class="eyebrow" style="color:var(--red)">Xoá tài khoản</p><h3 id="modalTitle">Xoá hẳn ${name}?</h3>
        <p>${esc(ROLE[u.role] || u.role)} · ${esc(u.email)}</p>
        <div class="empty-note" style="margin-top:10px">Không khôi phục được. Xoá cả ${u.role === 'listener' ? 'hồ sơ người lắng nghe, khung giờ, <b>mọi lịch hẹn người này nhận</b> (kèm cảnh báo, đánh giá, báo cáo)' : u.role === 'supervisor' ? 'ca trực (cảnh báo họ đã xử lý vẫn được giữ)' : 'lịch hẹn, đánh giá của người này'} và yêu cầu duyệt nếu có.<br>Chỉ muốn tạm khoá? Hãy đổi vai trò thay vì xoá.</div>
        <div class="field"><label for="delMail">Gõ lại email để xác nhận</label><input id="delMail" type="email" autocomplete="off" spellcheck="false"></div>
        <p id="delMsg" role="alert" style="font-size:13.5px"></p>
        <div class="m-acts"><button class="btn btn-g" data-close>Huỷ</button><button class="btn btn-a" id="delGo" disabled style="background:var(--end);color:#fff;box-shadow:none">Xoá tài khoản</button></div>`, c => {
        const go = $('#delGo', c), inp = $('#delMail', c);
        inp.addEventListener('input', () => go.disabled = inp.value.trim().toLowerCase() !== String(u.email).toLowerCase());
        go.addEventListener('click', async () => {
          go.disabled = true;
          const { error } = await sb.rpc('admin_delete_user', { target: u.id });
          if (error) { console.error(error); go.disabled = false; $('#delMsg', c).textContent = 'Chưa xoá được: ' + error.message; return; }
          closeModal(); toast(`Đã xoá tài khoản ${u.nickname || u.email}.`); renderAdmin();
        });
      });
    }));
    root.querySelectorAll('.ad-role').forEach(s => s.addEventListener('change', async () => {
      const u = us.data.find(x => x.id === s.dataset.user), to = s.value;
      if (!confirm(`Đổi ${u.nickname || u.email} từ ${ROLE[u.role]} thành ${ROLE[to]}?`)) { s.value = u.role; return; }
      s.disabled = true;
      const { error } = await sb.rpc('admin_set_role', { target: u.id, new_role: to });
      if (error) { console.error(error); s.disabled = false; s.value = u.role; toast(error.message); return; }
      toast(`Đã đổi ${u.nickname || u.email} thành ${ROLE[to].toLowerCase()}.`); renderAdmin();
    }));
  }

  /* ==========================================================================
     MỌI MÀN HÌNH – "Mình cần giúp ngay", "Thoát nhanh", "Mình đang ở nước ngoài", trợ lý tự động, hàng chờ
     ========================================================================== */
  // ---------- ở nước ngoài: giờ trực theo giờ địa phương, số khẩn cấp bản địa ----------
  function abroad() { return ABROAD.find(a => a.c === store.get('abroad')) || null; }
  function ymd(ms, tz) { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms); }
  // Giờ địa phương của một thời điểm (rỗng khi đang ở Việt Nam); khác ngày với Việt Nam thì ghi kèm
  function loc(ms, short, a = abroad()) {
    if (!a) return '';
    const t = new Intl.DateTimeFormat('vi-VN', { timeZone: a.tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);
    const dd = Math.round((Date.parse(ymd(ms, a.tz)) - Date.parse(ymd(ms, 'Asia/Ho_Chi_Minh'))) / 864e5);
    return t + (dd > 0 ? ' hôm sau' : dd < 0 ? ' hôm trước' : '') + (short ? '' : ' giờ nơi bạn ở');
  }
  const NGAYMAI = `<div class="empty-note" style="margin-top:10px;text-align:left"><b style="font-weight:400">Cần một người lắng nghe ngay?</b><br>Đường dây nóng Ngày Mai · <a href="tel:0963061414">096 306 1414</a><br><span style="font-size:13px;color:var(--ink-3)">13:00–20:30, thứ Tư – Chủ nhật · miễn phí, tiếng Việt và tiếng Anh</span></div>`;
  function sosLine() { const a = abroad(); return a ? `${a.n}: ${a.sos}` : 'Việt Nam: 115 (cấp cứu) · 113 (công an)'; }
  function shiftWindow(a) { const o = vnMidnight(0) + HOURS.open * 6e4; return `${loc(o, true, a)} – ${loc(o + (HOURS.close - HOURS.open) * 6e4, true, a)}`; }
  function renderAbroad() {
    const a = abroad(), info = $('#abroadInfo'), btn = $('#abroadBtn');
    btn.classList.toggle('on', !!a); btn.lastChild.textContent = a ? 'Đang ở ' + a.n : 'Mình đang ở nước ngoài';
    info.hidden = !a;
    if (a) info.innerHTML = `Ca trực ${shiftText()} giờ Việt Nam là <b>${shiftWindow(a)}</b> giờ ${esc(a.n)}. Số khẩn cấp ở đó: <b>${esc(a.sos)}</b>. <button type="button" class="lnk" id="abroadChange">Đổi</button>`;
    updateStatus();
  }
  function openAbroad() {
    const cur = store.get('abroad') || '';
    modal(`<p class="eyebrow">Du học, làm việc ở nước ngoài</p><h3 id="modalTitle">Bạn đang ở nước nào?</h3><p>ULISTEN trực ${shiftText()} giờ Việt Nam. Chọn nước để xem giờ trực và giờ hẹn theo giờ nơi bạn ở, kèm số khẩn cấp bản địa.</p>
      <div class="field"><label for="abSel">Quốc gia</label><select id="abSel"><option value="">Mình đang ở Việt Nam</option>${ABROAD.map(a => `<option value="${a.c}"${a.c === cur ? ' selected' : ''}>${esc(a.n)}</option>`).join('')}</select></div>
      <p id="abPrev" style="font-size:14px;min-height:1.6em"></p>
      <div class="m-acts"><button class="btn btn-g" data-close>Huỷ</button><button class="btn btn-a" id="abGo">Lưu</button></div>`, c => {
      const sel = $('#abSel', c), prev = () => { const a = ABROAD.find(x => x.c === sel.value); $('#abPrev', c).textContent = a ? `Giờ trực ở ${a.n}: ${shiftWindow(a)}. Khẩn cấp: ${a.sos}.` : ''; };
      sel.addEventListener('change', prev); prev();
      $('#abGo', c).addEventListener('click', () => {
        sel.value ? store.set('abroad', sel.value) : store.del('abroad'); closeModal(); renderAbroad();
        if (route().view === 'book') drawBook();
        toast(sel.value ? 'Giờ hẹn sẽ hiện kèm giờ nơi bạn ở.' : 'Đã dùng giờ Việt Nam.');
      });
    });
  }
  $('#abroadBtn').addEventListener('click', openAbroad);
  $('#abroadInfo').addEventListener('click', e => { if (e.target.closest('#abroadChange')) openAbroad(); });
  renderAbroad();

  // ---------- "Mình cần giúp ngay" ----------
  let callHelp = null; // trong cuộc gọi: hộp nối giảng viên giám sát của chính cuộc gọi đó
  function openHelp() {
    if (callHelp) { callHelp(); return; }
    const bk = store.get('booking'), canAlert = !!(sb && me && bk?.id), a = abroad();
    modal(`<p class="eyebrow" style="color:var(--red)">Cần giúp ngay</p><h3 id="modalTitle">Bạn không phải ở một mình với chuyện này.</h3>
      <p>Nếu bạn hoặc ai đó đang gặp nguy hiểm tới tính mạng, hãy gọi số khẩn cấp hoặc đến cơ sở y tế gần nhất ngay.</p>
      ${a ? '' : '<a class="btn btn-a" href="tel:115" style="width:100%;margin-top:6px;background:var(--end);color:#fff;box-shadow:none">Gọi cấp cứu 115</a>'}
      <p class="sos-num">Số khẩn cấp · <b>${esc(sosLine())}</b></p>
      ${a ? '' : NGAYMAI}
      ${canAlert ? `<button class="btn btn-g" id="hpAlert" style="width:100%;margin-top:6px">Báo giảng viên giám sát ca trực</button><div id="hpMsg"></div>`
        : `<div class="empty-note" style="margin-top:10px">${inShiftNow() ? 'Bây giờ đang trong ca trực. Bạn có thể nói chuyện ngay với một người lắng nghe – không cần tài khoản.' : `Ca trực mở ${shiftText()} giờ Việt Nam. Bạn có thể đặt lịch trước, không cần tài khoản.`}</div>`}
      <div class="m-acts"><button class="btn btn-g" data-close>Đóng</button>${canAlert ? '' : '<a class="btn btn-a" href="#/ban-do" data-close>Tìm người lắng nghe</a>'}</div>`, c => {
      $('#hpAlert', c)?.addEventListener('click', async e => {
        const btn = e.currentTarget; btn.disabled = true;
        const { error } = await sb.from('safety_alerts').insert({ booking_id: bk.id, raised_by: me.user.id, risk: 'Sinh viên bấm "Mình cần giúp ngay" (ngoài cuộc gọi)' });
        if (error) { console.error(error); btn.disabled = false; $('#hpMsg', c).innerHTML = '<p style="margin-top:10px;color:var(--red)">Chưa gửi được. Nếu bạn đang gặp nguy hiểm, hãy gọi số khẩn cấp ngay.</p>'; return; }
        const st = (await sb.rpc('shift_state')).data;
        $('#hpMsg', c).innerHTML = st === 'on' ? '<div class="sup"><span class="live"></span>Đã báo giảng viên giám sát ca trực. Họ sẽ liên hệ với bạn qua lịch hẹn này.</div>'
          : '<p style="margin-top:10px;color:var(--red)">Đã gửi, nhưng lúc này chưa có giảng viên giám sát trong ca. Nếu bạn đang gặp nguy hiểm, hãy gọi số khẩn cấp ngay.</p>';
      });
    });
  }
  $('#fabHelp').addEventListener('click', openHelp);

  // ---------- "Thoát nhanh" (nút hoặc bấm Shift 3 lần liền) ----------
  // Xoá dữ liệu của ULISTEN trên trình duyệt (lịch hẹn trên máy, biệt danh, phiên đăng nhập) rồi thay trang bằng một trang trung tính.
  // location.replace: bấm Quay lại không trở về ULISTEN. Đang trong cuộc gọi thì báo bên kia trước khi ngắt.
  const NEUTRAL_PAGE = 'https://www.google.com/search?q=d%E1%BB%B1+b%C3%A1o+th%E1%BB%9Di+ti%E1%BA%BFt';
  let exiting = false;
  async function quickExit() {
    if (exiting) return; exiting = true;
    try { if (C.send) await Promise.race([C.send('bye', { quick: true }), new Promise(r => setTimeout(r, 400))]); } catch (e) {}
    try { endCallMedia(); } catch (e) {}
    try { Object.keys(localStorage).filter(k => k.startsWith('ulisten:') || k.startsWith('sb-')).forEach(k => localStorage.removeItem(k)); sessionStorage.clear(); } catch (e) {}
    location.replace(NEUTRAL_PAGE);
  }
  const fabShown = () => getComputedStyle($('#fab')).display !== 'none';
  $('#fabExit').addEventListener('click', quickExit);
  let shiftTaps = [];
  addEventListener('keydown', e => {
    if (e.key !== 'Shift') { shiftTaps = []; return; }
    if (e.repeat) return;
    const t = performance.now(); shiftTaps = shiftTaps.filter(x => t - x < 1500).concat(t);
    if (shiftTaps.length >= 3 && fabShown()) quickExit();
  });

  // ---------- trợ lý tự động (chỉ nhắn tin) ----------
  // Ngoài ca trực: chỉ tiếp nhận – giờ mở cửa, đặt lịch vào ca gần nhất, chỉ đường khi cần giúp gấp; không trò chuyện tâm sự.
  // Trong hàng chờ: ở cạnh bạn trong lúc chờ (thở chậm, xem giờ trống), nói rõ mình không thay được người lắng nghe.
  // Tin nhắn tự do do Gemini trả lời qua Edge Function "assistant" (khoá API nằm ở máy chủ). Nút trả lời nhanh và dấu hiệu nguy hiểm
  // được xử lý ngay trên trang, không chờ mạng. Hàm chưa deploy, lỗi hoặc quá tải thì quay về trả lời theo từ khoá.
  let aiOff = false; // máy chủ chưa cấu hình trợ lý: thôi gọi lại trong phiên này
  function openAssistant(mode) {
    const q = mode === 'queue', inShift = inShiftNow();
    modal(`<p class="eyebrow">Trợ lý ULISTEN · tự động</p><h3 id="modalTitle">${q ? 'Trò chuyện tạm trong lúc chờ' : 'Giờ trực và đặt lịch'}</h3>
      <div class="chat" id="chat" aria-live="polite"></div>
      <div class="chips chat-quick" id="chatQuick"></div>
      <form class="chat-in" id="chatF"><input id="chatTxt" maxlength="300" autocomplete="off" placeholder="Nhập tin nhắn…" aria-label="Tin nhắn cho trợ lý"><button class="btn btn-a btn-s">Gửi</button></form>
      <p class="chat-note">Trợ lý là AI tự động (Gemini của Google), không phải người lắng nghe. Tin nhắn bạn gõ được gửi tới Google để soạn câu trả lời; ULISTEN không lưu lại. Đừng gửi họ tên thật, số điện thoại hay địa chỉ.</p>`, c => {
      const box = $('#chat', c), history = [];
      const say = (html, who = 'bot') => { const p = document.createElement('div'); p.className = 'msg ' + who; p.innerHTML = html; box.appendChild(p); box.scrollTop = box.scrollHeight; history.push({ role: who === 'me' ? 'user' : 'model', text: p.textContent }); return p; };
      const quick = list => $('#chatQuick', c).innerHTML = list.map(([k, t]) => `<button type="button" class="chip" data-k="${k}">${t}</button>`).join('');
      const hours = () => `ULISTEN trực mỗi ngày <b>${shiftText()} giờ Việt Nam</b>${abroad() ? ` (<b>${shiftWindow()}</b> giờ nơi bạn ở)` : ''}. Bạn đặt lịch trước tối đa 7 tối, mỗi cuộc gọi 15, 20 hoặc 30 phút, không cần tài khoản.`;
      const book = () => { const e = earliestAny(L); if (!e) return 'Hiện chưa có khung giờ trống nào trong 7 tối tới. Bạn quay lại sau nhé.'; const t = +slotAt(e.day, e.i), lt = loc(t);
        return `Ca gần nhất còn trống: <b>${esc(e.l.name)}</b> (quê ${esc(PROV[e.l.prov].n)}) lúc <b>${SLOTS[e.i]} ${dayName(e.day)}</b>${lt ? ' · ' + lt : ''}.<br><a class="btn btn-a btn-s" href="#/hen/${e.l.prov}?l=${e.l.id}&s=${e.i}&d=${e.day}" data-close style="margin-top:8px">Đặt giờ này</a>`; };
      const help = () => `Nếu bạn đang gặp nguy hiểm tới tính mạng, hãy gọi ngay <b>${esc(sosLine())}</b>. Bạn cũng có thể bấm nút đỏ “Mình cần giúp ngay” ở góc màn hình.`;
      const breathe = () => 'Mình thở cùng nhau nhé: hít vào chậm 4 nhịp, giữ 4 nhịp, thở ra 6 nhịp. Lặp lại vài lần. Không cần làm đúng, chỉ cần chậm lại một chút.';
      const other = () => q ? 'Cảm ơn bạn đã nhắn. Mình là trợ lý tự động nên không trò chuyện sâu được – người lắng nghe sẽ ở đây với bạn sớm thôi. Trong lúc chờ, bạn muốn thở chậm cùng mình hay xem giờ trống gần nhất?'
        : inShift ? 'Mình chỉ giúp xem giờ trực và đặt lịch. Bây giờ đang trong ca trực, bạn có thể nói chuyện với một người lắng nghe thật.'
        : 'Ngoài giờ trực, mình chỉ hỗ trợ giờ mở cửa và đặt lịch vào ca gần nhất. Bạn muốn xem ca gần nhất không?';
      const ANSWER = { hours, book, help, breathe, other };
      // dấu hiệu nguy hiểm luôn được ưu tiên trả lời trước
      const CRISIS = /tu tu|tu sat|tu hai|khong muon song|muon chet|chet di|cat tay|nhay lau|nguy hiem/;
      const intent = t => { const n = norm(t); return CRISIS.test(n) ? 'help' : /gio|mo cua|khi nao|luc nao/.test(n) ? 'hours' : /dat|hen|lich|trong/.test(n) ? 'book' : q && /tho|binh tinh|lo|hoang|so/.test(n) ? 'breathe' : 'other'; };
      if (q) { say('Trong lúc chờ người lắng nghe, mình ở đây với bạn. Mình là trợ lý tự động nên không thay được người lắng nghe, nhưng có thể giúp bạn thở chậm lại, xem giờ trống, hoặc chỉ cách nhờ giúp ngay.'); quick([['breathe', 'Thở chậm cùng mình'], ['book', 'Giờ trống gần nhất'], ['help', 'Mình cần giúp ngay']]); }
      else if (!inShift) { say(`Chào bạn, mình là trợ lý tự động của ULISTEN. Bây giờ là ngoài giờ trực (${shiftText()} giờ Việt Nam), nên mình chỉ giúp bạn xem giờ mở cửa và đặt lịch vào ca gần nhất – mình không trò chuyện tâm sự.`); quick([['hours', 'Giờ mở cửa'], ['book', 'Đặt lịch ca gần nhất'], ['help', 'Mình cần giúp ngay']]); }
      else { say('Bây giờ đang trong giờ trực, bạn có thể nói chuyện với một người lắng nghe thật. Mình giúp bạn xem giờ trống và đặt lịch.'); quick([['book', 'Giờ trống gần nhất'], ['hours', 'Giờ mở cửa'], ['help', 'Mình cần giúp ngay']]); }
      $('#chatQuick', c).addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; say(esc(b.textContent), 'me'); say(ANSWER[b.dataset.k]()); });
      // ca trống gần nhất, gửi kèm để AI gợi ý đúng giờ (chỉ để trả lời, máy chủ không lưu)
      const nextText = () => { const e = earliestAny(L); return e ? `${e.l.name} (quê ${PROV[e.l.prov].n}) lúc ${SLOTS[e.i]} ${dayName(e.day)} giờ Việt Nam${loc(+slotAt(e.day, e.i)) ? ', tức ' + loc(+slotAt(e.day, e.i)) : ''}` : ''; };
      const send = $('#chatF button', c);
      $('#chatF', c).addEventListener('submit', async e => {
        e.preventDefault(); const inp = $('#chatTxt', c), t = inp.value.trim(); if (!t) return; inp.value = ''; say(esc(t), 'me');
        const k = intent(t);
        if (k === 'help' || !sb || aiOff) { say(ANSWER[k]()); return; } // nguy hiểm: trả lời ngay, không chờ AI
        const wait = say('<span class="typing" aria-label="Trợ lý đang soạn">…</span>'); history.pop(); send.disabled = true;
        let reply = null;
        try {
          const { data, error } = await sb.functions.invoke('assistant', { body: { mode: q ? 'queue' : inShift ? 'inshift' : 'intake', history: history.slice(-12), context: { next: nextText(), sos: sosLine(), hours: shiftText() } } });
          if (error) { const st = error.context?.status; if (!st || st === 404 || st === 503) aiOff = true; throw error; } // chưa deploy hoặc chưa cấu hình: thôi gọi tới khi tải lại trang
          reply = data?.reply;
        } catch (err) { console.warn('assistant', err); }
        send.disabled = false; wait.remove();
        if (reply) { say(esc(reply)); if (k === 'book') say(book()); } // muốn đặt lịch: kèm luôn nút đặt ca gần nhất
        else say(ANSWER[k]());
      });
    });
  }
  $('#statusChip').addEventListener('click', () => openAssistant());

  // ---------- hàng chờ: trong ca trực nhưng mọi người lắng nghe đều bận ----------
  // Người lắng nghe có giờ trống bắt đầu trong 30 phút tới (tối nay)
  function freeSoon(list) {
    const now = Date.now();
    for (let i = 0; i < SLOTS.length; i++) { const t = +slotAt(0, i); if (t > now && t - now <= 30 * 60000) for (const l of list) if (slotsOf(l, 0)[i] === 'f') return { l, i, day: 0 }; }
    return null;
  }
  let queueTimer = null, queueSince = 0, queueSeen = null;
  function renderQueue(params) {
    const root = $('#queueRoot'), now = Date.now(), k = PROV[params.p] ? params.p : L[0]?.prov;
    const cur = SLOTS.findIndex((_, i) => { const t = +slotAt(0, i); return t <= now && now < t + 30 * 60000; });
    const busy = cur < 0 ? 0 : L.filter(l => slotsOf(l, 0)[cur] === 'b').length;
    const soon = freeSoon(L), next = earliest(L, 0), waitMin = next ? Math.max(1, Math.round((+slotAt(0, next.i) - now) / 60000)) : null;
    // có người vừa rảnh: báo ngay, kể cả khi bạn đang trò chuyện với trợ lý (thông báo nổi trên hộp chat)
    const sk = soon ? soon.l.id + '|' + soon.i : null;
    if (sk && queueSeen !== null && sk !== queueSeen) { const msg = `${soon.l.name} rảnh lúc ${SLOTS[soon.i]} – giữ chỗ ngay trong Không gian chờ.`; toast(msg); try { if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('ULISTEN', { body: msg, icon: 'favicon.svg' }); } catch (e) {} }
    queueSeen = sk || '';
    // chờ quá 15 phút (dự kiến hoặc đã chờ): gợi ý hẹn giờ khác
    const long = !soon && ((waitMin != null && waitMin > 15) || waitMin == null || now - queueSince > 15 * 60000);
    root.innerHTML = `<p class="eyebrow">Không gian chờ · ${inShiftNow() ? 'đang trong ca trực' : 'ngoài giờ trực'}</p>
      <h1>${soon ? 'Có người lắng nghe sắp rảnh rồi.' : 'Mọi người lắng nghe đang bận một chút.'}</h1>
      <p class="sub">Bạn cứ ở lại trang này. Trang tự kiểm tra lại mỗi 30 giây và báo ngay khi có người rảnh.</p>
      <div class="q-stats"><div class="card"><b>#${busy + 1}</b><span>Số thứ tự của bạn (ước tính)</span></div><div class="card"><b>${waitMin == null ? 'Chưa rõ' : waitMin < 60 ? '~' + waitMin + ' phút' : '~' + Math.floor(waitMin / 60) + ' giờ' + (waitMin % 60 ? ' ' + (waitMin % 60) + ' phút' : '')}</b><span>Thời gian chờ dự kiến${next ? ` · tới ${SLOTS[next.i]}${loc(+slotAt(0, next.i)) ? ' (' + loc(+slotAt(0, next.i)) + ')' : ''}` : ''}</span></div></div>
      ${soon ? `<div class="quick" style="margin-top:18px">${ICON.bolt}<div class="grow"><b>${esc(soon.l.name)} rảnh lúc ${SLOTS[soon.i]}</b><small>Quê ${esc(PROV[soon.l.prov].n)} · giữ chỗ ngay để không lỡ</small></div><a class="btn btn-a btn-s" href="#/hen/${soon.l.prov}?l=${soon.l.id}&s=${soon.i}&d=0">Giữ chỗ</a></div>` : ''}
      ${long ? `<div class="empty-note q-long"><b>Thời gian chờ có thể hơn 15 phút.</b> Để không phải chờ lâu, bạn có thể hẹn một khung giờ khác – vẫn được nói chuyện với người lắng nghe cùng quê.</div>` : ''}
      <div class="q-acts"><button class="btn btn-g" id="qAi">Trò chuyện tạm với Trợ lý AI</button><a class="btn btn-g" href="${k ? `#/hen/${k}?step=2` : '#/ban-do'}">Hẹn giờ khác</a></div>
      <p class="sub" style="margin-top:18px">Nếu bạn đang gặp nguy hiểm, đừng chờ: bấm “Mình cần giúp ngay” hoặc gọi ${esc(sosLine())}.</p>`;
    $('#qAi').addEventListener('click', () => openAssistant('queue'));
  }

  /* ==========================================================================
     ROUTER
     ========================================================================== */
  function route() {
    const h = location.hash.replace(/^#/, '') || '/'; const [path, qs] = h.split('?'); const parts = path.split('/').filter(Boolean);
    const params = Object.fromEntries(new URLSearchParams(qs || ''));
    if (!parts.length) return { view: 'home', params };
    if (parts[0] === 'ban-do') return { view: 'home', map: true, region: parts[1], prov: parts[2], params };
    if (parts[0] === 'hen' && PROV[parts[1]]) return { view: 'book', prov: parts[1], params };
    if (parts[0] === 'phong-cho') return { view: 'wait', params };
    if (parts[0] === 'hang-cho') return { view: 'queue', params };
    if (parts[0] === 'goi') return { view: 'call', params };
    if (parts[0] === 'xong') return { view: 'done', params };
    if (parts[0] === 'truc') return parts[1] === 'goi' && parts[2] ? { view: 'call', bid: parts[2], params } : { view: 'listen', params };
    if (parts[0] === 'admin') return { view: 'admin', params };
    if (parts[0] === 'giam-sat') return parts[1] === 'goi' && parts[2] ? { view: 'call', bid: parts[2], as: 'sup', params } : { view: 'sup', params };
    return { view: 'home', params };
  }
  function nav(h) { if (location.hash === h) onRoute(); else location.hash = h; }
  // Nút đầu trang: người lắng nghe → lịch trực; sinh viên có lịch hẹn → phòng chờ; còn lại → bắt đầu
  function renderCta() {
    const v = route().view, bk = store.get('booking'), cta = $('#ctaTop');
    if (me && !active()) { cta.textContent = me.profile?.status === 'pending' ? 'Chờ duyệt' : 'Không được duyệt'; cta.href = '#/'; }
    else if (me?.profile?.role === 'listener') { cta.textContent = 'Lịch trực'; cta.href = '#/truc'; }
    else if (me?.profile?.role === 'supervisor') { cta.textContent = 'Giám sát'; cta.href = '#/giam-sat'; }
    else if (me?.profile?.role === 'admin') { cta.textContent = 'Quản trị'; cta.href = '#/admin'; }
    else if (bk && v !== 'wait' && v !== 'call') { cta.textContent = 'Lịch hẹn ' + hm(bk.at); cta.href = '#/phong-cho'; }
    else { cta.textContent = 'Bắt đầu'; cta.href = '#/ban-do'; }
  }
  let prevView = null;
  function onRoute() {
    const r = route();
    if (prevView === 'call' && r.view !== 'call') endCallMedia();
    if (prevView === 'wait' && r.view !== 'wait') { stopMic(); clearInterval(waitTimer); }
    if (prevView === 'listen' && r.view !== 'listen') clearInterval(portalTimer);
    if (prevView === 'sup' && r.view !== 'sup') clearInterval(supTimer);
    if (prevView === 'admin' && r.view !== 'admin') clearInterval(adminTimer);
    if (prevView === 'book' && r.view !== 'book') clearInterval(bookTimer);
    if (prevView === 'queue' && r.view !== 'queue') clearInterval(queueTimer);
    if (r.view !== 'call') callHelp = null;
    Player.stop(); closeModal();
    $$('.view').forEach(v => v.hidden = v.dataset.view !== r.view);
    document.body.dataset.view = r.view;
    document.body.classList.toggle('staff-call', r.view === 'call' && !!r.bid); // người lắng nghe, giảng viên trong cuộc gọi: không hiện nút của sinh viên
    // thanh tab dưới trên điện thoại: đánh dấu mục đang mở
    $$('.tabbar a').forEach(t => t.toggleAttribute('aria-current', t.dataset.tab === (r.view === 'wait' ? 'wait' : r.view === 'home' ? (r.map ? 'map' : 'home') : '')));
    $$('.tabbar a[aria-current]').forEach(t => t.setAttribute('aria-current', 'page'));
    $('#foot').hidden = r.view === 'call';
    $('#bkBar').hidden = true;
    if (r.view === 'home') {
      const explore = !!(r.map && (r.region || r.prov));
      hero.classList.toggle('explore', explore);
      document.body.dataset.view = explore ? 'explore' : 'home';
      // #/ban-do (nút Bắt đầu, Chọn quê của mình, tab Tìm giọng quê): kéo tới bản đồ
      if (r.map && !explore) requestAnimationFrame(() => document.getElementById('mapBox').scrollIntoView({ behavior: prevView === 'home' ? 'smooth' : 'auto' }));
      else if (prevView !== 'home' || explore) scrollTo({ top: 0, behavior: prevView === 'home' ? 'smooth' : 'auto' });
      requestAnimationFrame(() => {
        if (r.prov && PROV[r.prov]) { map.go('province', r.prov, { animate: prevView === 'home' }); renderProvPanel(r.prov); }
        else if (r.region && R[r.region]) { map.go('region', r.region, { animate: prevView === 'home' }); renderRegionPanel(r.region); }
        else { map.go('country', null, { animate: prevView === 'home' }); if (r.map && prevView !== 'home') { } }
        tip.hidden = true;
      });
      document.title = r.prov && PROV[r.prov] ? `${PROV[r.prov].n} – ULISTEN` : r.region && R[r.region] ? `${R[r.region].name} – ULISTEN` : 'ULISTEN – Đường dây ấm tiếng quê';
    } else {
      scrollTo({ top: 0 });
      if (r.view === 'book') { renderBook(r.prov, r.params); clearInterval(bookTimer); bookTimer = setInterval(refreshBook, 60000); document.title = 'Hẹn người lắng nghe – ULISTEN'; }
      if (r.view === 'wait') { renderWait(); document.title = 'Phòng chờ – ULISTEN'; }
      if (r.view === 'call') { renderCall(r.bid, r.as); document.title = 'Đang trò chuyện – ULISTEN'; }
      if (r.view === 'admin') { renderAdmin(); clearInterval(adminTimer); adminTimer = setInterval(() => renderAdmin(false), 30000); document.title = 'Quản trị – ULISTEN'; }
      if (r.view === 'sup') { renderSup(); clearInterval(supTimer); supTimer = setInterval(() => renderSup(false), 10000); document.title = 'Giám sát ca trực – ULISTEN'; }
      if (r.view === 'listen') { renderPortal(); clearInterval(portalTimer); portalTimer = setInterval(() => renderPortal(false), 30000); document.title = 'Lịch trực – ULISTEN'; }
      if (r.view === 'done') { renderDone(); document.title = 'Cảm ơn bạn – ULISTEN'; }
      if (r.view === 'queue') { if (prevView !== 'queue') { queueSince = Date.now(); queueSeen = null; } renderQueue(r.params); clearInterval(queueTimer); queueTimer = setInterval(async () => { if (sb) await loadLive().catch(() => {}); if (route().view === 'queue') renderQueue(route().params); }, 30000); document.title = 'Hàng chờ – ULISTEN'; }
    }
    renderCta();
    $('#top').classList.toggle('solid', r.view !== 'home' || scrollY > 30);
    prevView = r.view;
  }
  addEventListener('hashchange', onRoute);
  addEventListener('keydown', e => {
    const typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName);
    if (e.key === '/' && !typing && route().view === 'home') { e.preventDefault(); if (hero.classList.contains('explore')) nav('#/'); setTimeout(() => q.focus(), 60); }
    if (e.key === 'Escape' && !$('#modal').hidden) { closeModal(); return; }
    if (e.key === 'Escape' && route().view === 'home' && !typing) back();
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !typing && map.level === 'province' && route().view === 'home') {
      const sib = D.provs.filter(p => p.r === map.region), i = sib.findIndex(p => p.k === map.prov), n = sib[(i + (e.key === 'ArrowRight' ? 1 : -1) + sib.length) % sib.length];
      nav('#/ban-do/' + n.r + '/' + n.k);
    }
  });
  // Có Supabase: chờ tải xong người lắng nghe rồi mới vẽ trang đầu tiên
  liveReady.finally(onRoute);
})();
