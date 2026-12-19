(function () {
  'use strict';

  // ---------- أدوات ----------
  const $ = (id) => document.getElementById(id);
  const MARKS = /[\u202a-\u202e\u200e\u200f\u2066-\u2069]/g;
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const fmt = (x) => (Number(x) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtQty = (q) => (Number.isInteger(q) ? String(q) : String(r2(q)));
  const unitName = (u) => (u === 'm' ? 'متر' : 'قطعة');
  const unitShort = (u) => (u === 'm' ? 'م' : '');
  const parseNum = (s) => {
    if (s == null) return NaN;
    s = String(s).trim()
      .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
      .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
      .replace(/[٫,،]/g, '.');
    if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return NaN;
    return parseFloat(s);
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function norm(s) {
    return String(s).replace(MARKS, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[\u064b-\u0652\u0640]/g, '')
      .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
      .toLowerCase()
      .replace(/([\u0600-\u06ff])(?=[0-9a-z])/g, '$1 ')
      .replace(/([0-9a-z])(?=[\u0600-\u06ff])/g, '$1 ')
      .replace(/[-_،,()°]+/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  // ---------- البيانات ----------
  const P = (window.PRODUCTS || []).map((x, i) => Object.assign({}, x, { i, k: ' ' + norm(x.t + ' ' + x.b) + ' ' }));
  const byCode = new Map();
  P.forEach((p) => { if (p.c) byCode.set(p.c, p); });
  $('listDate').innerHTML = 'أسعار إيجيك اعتبارا من <bdi dir="ltr">' + esc(window.PRICE_LIST_DATE || '') + '</bdi> · ' + P.length + ' صنف';

  // ---------- الحالة ----------
  const KEY = 'tasaeera.state.v1';
  const CNT = 'tasaeera.counter.v1';
  let state = load();
  function blank() { return { cart: [], discount: 0, paid: null, no: null, at: null }; }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.cart)) return Object.assign(blank(), s); } catch (e) {}
    return blank();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function nextNo() {
    let n = parseInt(localStorage.getItem(CNT) || '0', 10) + 1;
    localStorage.setItem(CNT, String(n));
    return n;
  }

  function lines() {
    const d = state.discount || 0;
    return state.cart.map((c) => {
      const p = P[c.i];
      const total = r2(p.p * c.q);
      const after = d ? r2(total * (1 - d / 100)) : total;
      return { p, q: c.q, total, after };
    }).filter((l) => l.p);
  }
  function totals() {
    const ls = lines();
    const sub = r2(ls.reduce((a, l) => a + l.total, 0));
    const d = state.discount || 0;
    const after = d ? r2(sub * (1 - d / 100)) : sub;
    if (d && ls.length) {
      // توزيع القروش عشان مجموع الأصناف بعد الخصم = الإجمالي بعد الخصم بالظبط
      const exact = ls.map((l) => l.total * (1 - d / 100) * 100);
      const fl = exact.map((x) => Math.floor(x + 1e-6));
      let rest = Math.round(after * 100) - fl.reduce((a, b) => a + b, 0);
      const order = exact.map((x, i) => [x - fl[i], i]).sort((a, b) => b[0] - a[0]);
      for (let k = 0; k < order.length && rest > 0; k++, rest--) fl[order[k][1]]++;
      ls.forEach((l, i) => { l.after = fl[i] / 100; });
    }
    return { ls, sub, after, disc: r2(sub - after), d };
  }

  // نسخة ثابتة من الفاتورة (للإيصال والسجل)
  function currentSnap() {
    const t = totals();
    return {
      no: state.no, at: state.at, paid: state.paid ? Object.assign({}, state.paid) : null,
      d: t.d, sub: t.sub, after: t.after, disc: t.disc,
      ls: t.ls.map((l) => ({ p: { n: l.p.n, u: l.p.u, p: l.p.p, c: l.p.c }, q: l.q, total: l.total, after: l.after })),
    };
  }
  const HKEY = 'tasaeera.history.v1';
  function loadHistory() { try { const h = JSON.parse(localStorage.getItem(HKEY)); return Array.isArray(h) ? h : []; } catch (e) { return []; } }
  function saveHistory(h) {
    try { localStorage.setItem(HKEY, JSON.stringify(h)); return true; }
    catch (e) { toast('مساحة التخزين على الجهاز اتملت، الفاتورة ما اتحفظتش في السجل'); return false; }
  }
  function addToHistory(snap) {
    const h = loadHistory().filter((x) => !(x.no === snap.no && x.at === snap.at));
    h.push(snap); saveHistory(h);
  }

  // ---------- رسائل ----------
  let toastT;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2600);
  }

  // ---------- البحث ----------
  const search = $('search');
  function find(q) {
    const nq = norm(q);
    if (!nq) return [];
    const toks = nq.split(' ');
    const out = [];
    for (const p of P) {
      let score = 0, ok = true;
      for (const t of toks) {
        const at = p.k.indexOf(t);
        if (at < 0 && !(p.c && p.c.startsWith(t))) { ok = false; break; }
        if (at >= 0) {
          const before = p.k[at - 1], after = p.k[at + t.length];
          if (before === ' ') score += 2;
          if (after === ' ') score += 2;
          if (at === 1) score += 3;
        } else score += 1;
      }
      if (ok) out.push({ p, score });
    }
    out.sort((a, b) => b.score - a.score || a.p.t.length - b.p.t.length);
    return out.slice(0, 40).map((o) => o.p);
  }
  function renderResults() {
    const q = search.value;
    const box = $('results');
    if (!q.trim()) { box.innerHTML = ''; return; }
    const res = find(q);
    if (!res.length) { box.innerHTML = '<div class="noRes">مفيش صنف بالاسم ده.</div>'; return; }
    box.innerHTML = res.map((p) =>
      '<button class="res" data-i="' + p.i + '"><div><div class="nm"><span dir="rtl">' + esc(p.n) + '</span></div>' +
      '<div class="meta">' + esc(p.b) + (p.c ? ' · ' + p.c : '') + '</div></div>' +
      '<div class="pr">' + fmt(p.p) + '<div class="meta">لل' + unitName(p.u) + '</div></div></button>'
    ).join('');
  }
  search.addEventListener('input', renderResults);
  search.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const v = search.value.trim().replace(MARKS, '');
    const exact = byCode.get(v);
    if (exact) { pick(exact); return; }
    const res = find(search.value);
    if (res.length === 1) pick(res[0]);
  });
  $('results').addEventListener('click', (e) => {
    const b = e.target.closest('.res'); if (!b) return;
    pick(P[+b.dataset.i]);
  });

  // ---------- اختيار الكمية ----------
  let picked = null;
  const qty = $('qty');
  function pick(p) {
    if (state.paid) { toast('الفاتورة دي اتدفعت. اعمل فاتورة جديدة الأول.'); return; }
    picked = p;
    $('pickName').innerHTML = '<span dir="rtl">' + esc(p.n) + '</span>';
    $('pickPrice').textContent = fmt(p.p) + ' ج.م لل' + unitName(p.u);
    $('pickCode').textContent = p.c ? 'كود ' + p.c : '';
    $('qtyLabel').textContent = p.u === 'm' ? 'الطول' : 'العدد';
    $('qtyUnit').textContent = p.u === 'm' ? 'متر' : 'قطعة';
    qty.value = '1';
    qty.inputMode = p.u === 'm' ? 'decimal' : 'numeric';
    $('picker').classList.remove('hidden');
    $('results').innerHTML = '';
    updatePickTotal();
    qty.focus(); qty.select();
  }
  function pickQty() {
    const v = parseNum(qty.value);
    if (!(v > 0)) return NaN;
    return picked && picked.u === 'pc' ? Math.round(v) || NaN : v;
  }
  function updatePickTotal() {
    const v = pickQty();
    $('pickTotal').textContent = picked && v > 0 ? fmt(r2(picked.p * v)) + ' ج.م' : '—';
  }
  function step(input, unit, dir) {
    let v = parseNum(input.value); if (!(v >= 0)) v = 0;
    v = r2(v + dir); if (v <= 0) v = unit === 'm' ? 0.5 : 1;
    input.value = fmtQty(v);
  }
  qty.addEventListener('input', updatePickTotal);
  qty.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addPicked(); } });
  $('qtyMinus').onclick = () => { step(qty, picked && picked.u, -1); updatePickTotal(); };
  $('qtyPlus').onclick = () => { step(qty, picked && picked.u, 1); updatePickTotal(); };
  $('cancelPick').onclick = closePick;
  $('addBtn').onclick = addPicked;
  function closePick() { picked = null; $('picker').classList.add('hidden'); }
  function addPicked() {
    if (!picked) return;
    const v = pickQty();
    if (!(v > 0)) { toast('اكتب كمية صحيحة'); qty.focus(); return; }
    const ex = state.cart.find((c) => c.i === picked.i);
    if (ex) ex.q = r2(ex.q + v); else state.cart.push({ i: picked.i, q: v });
    save(); closePick();
    search.value = ''; renderResults(); render();
    toast('اتضاف للفاتورة');
    if (window.matchMedia('(min-width:900px)').matches) search.focus();
  }

  // ---------- الفاتورة ----------
  function render() {
    const t = totals();
    const locked = !!state.paid;
    $('cartEmpty').classList.toggle('hidden', t.ls.length > 0);
    const cart = $('cart');
    cart.classList.toggle('locked', locked);
    cart.innerHTML = t.ls.map((l, idx) =>
      '<div class="line" data-idx="' + idx + '">' +
      '<div class="nm"><span dir="rtl">' + esc(l.p.n) + '</span></div>' +
      '<div class="amt">' + (t.d ? '<small>' + fmt(l.total) + '</small>' + fmt(l.after) : fmt(l.total)) + '</div>' +
      '<div class="sub">' + fmtQty(l.q) + ' ' + unitName(l.p.u) + ' × ' + fmt(l.p.p) + '</div>' +
      '<div class="ctrls"><div class="qtyBox"><button class="stepBtn" data-act="minus" aria-label="أقل">−</button>' +
      '<input type="text" inputmode="' + (l.p.u === 'm' ? 'decimal' : 'numeric') + '" value="' + fmtQty(l.q) + '" data-act="q" aria-label="الكمية">' +
      '<button class="stepBtn" data-act="plus" aria-label="أكتر">+</button></div><span class="unit">' + unitName(l.p.u) + '</span>' +
      '<button class="del" data-act="del">حذف</button></div></div>'
    ).join('');
    $('subLabel').textContent = t.d ? 'الإجمالي قبل الخصم' : 'الإجمالي';
    $('subTotal').textContent = fmt(t.sub) + ' ج.م';
    $('rowDisc').classList.toggle('hidden', !t.d);
    $('rowAfter').classList.toggle('hidden', !t.d);
    $('discLabel').textContent = 'الخصم (' + fmtQty(t.d) + '%)';
    $('discAmount').textContent = fmt(t.disc) + ' ج.م';
    $('afterTotal').textContent = fmt(t.after) + ' ج.م';
    $('rowSub').classList.toggle('grand', !t.d);
    $('paidBadge').classList.toggle('hidden', !locked);
    if (locked) $('paidBadge').textContent = state.paid.method === 'cash' ? 'مدفوعة كاش' : 'مدفوعة تحويل / فيزا';
    const empty = t.ls.length === 0;
    $('payBtn').disabled = empty || locked;
    $('discBtn').disabled = empty || locked;
    $('printBtn').disabled = empty;
  }
  $('cart').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || state.paid) return;
    const idx = +b.closest('.line').dataset.idx;
    const c = state.cart[idx]; const p = P[c.i];
    if (b.dataset.act === 'del') state.cart.splice(idx, 1);
    else if (b.dataset.act === 'plus') c.q = r2(c.q + 1);
    else if (b.dataset.act === 'minus') { const v = r2(c.q - 1); c.q = v > 0 ? v : (p.u === 'm' ? 0.5 : 1); }
    else return;
    save(); render();
  });
  $('cart').addEventListener('change', (e) => {
    if (e.target.dataset.act !== 'q' || state.paid) return;
    const idx = +e.target.closest('.line').dataset.idx;
    const c = state.cart[idx]; const p = P[c.i];
    let v = parseNum(e.target.value);
    if (p.u === 'pc') v = Math.round(v);
    if (v > 0) c.q = v; else toast('اكتب كمية صحيحة');
    save(); render();
  });

  // ---------- النوافذ ----------
  function openModal(id) { $(id).classList.remove('hidden'); }
  function closeModal(id) { $(id).classList.add('hidden'); }
  document.querySelectorAll('.modal').forEach((m) => {
    m.addEventListener('click', (e) => { if (e.target === m || e.target.hasAttribute('data-close')) { if (m.id === 'scanModal') stopScan(); closeModal(m.id); } });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    document.querySelectorAll('.modal:not(.hidden)').forEach((m) => { if (m.id === 'scanModal') stopScan(); closeModal(m.id); });
  });

  // ---------- الخصم ----------
  const discInput = $('discInput');
  $('discBtn').onclick = () => {
    discInput.value = state.discount ? fmtQty(state.discount) : '';
    discPreview(); openModal('discModal'); discInput.focus();
  };
  function discPreview() {
    const d = parseNum(discInput.value);
    const sub = totals().sub;
    $('discPreview').textContent = d > 0 && d <= 100
      ? 'الخصم ' + fmt(r2(sub * d / 100)) + ' ج.م، والإجمالي بعده حوالي ' + fmt(r2(sub * (1 - d / 100))) + ' ج.م'
      : (discInput.value.trim() ? 'اكتب نسبة من 0 لـ 100' : '');
  }
  discInput.addEventListener('input', discPreview);
  discInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('discApply').click(); } });
  $('discApply').onclick = () => {
    const d = parseNum(discInput.value);
    if (!(d >= 0 && d <= 100)) { toast('اكتب نسبة من 0 لـ 100'); return; }
    state.discount = r2(d); save(); render(); closeModal('discModal');
  };
  $('discRemove').onclick = () => { state.discount = 0; save(); render(); closeModal('discModal'); };

  // ---------- الدفع ----------
  let method = null;
  const cashInput = $('cashInput');
  $('payBtn').onclick = () => {
    const t = totals();
    $('payDue').textContent = fmt(t.after);
    method = null; cashInput.value = '';
    document.querySelectorAll('.method').forEach((b) => b.classList.remove('on'));
    $('cashBox').classList.add('hidden'); $('transferBox').classList.add('hidden');
    $('changeOut').textContent = ''; $('payConfirm').disabled = true;
    openModal('payModal');
  };
  document.querySelectorAll('.method').forEach((b) => b.addEventListener('click', () => {
    method = b.dataset.method;
    document.querySelectorAll('.method').forEach((x) => x.classList.toggle('on', x === b));
    $('cashBox').classList.toggle('hidden', method !== 'cash');
    $('transferBox').classList.toggle('hidden', method !== 'transfer');
    if (method === 'cash') { cashCheck(); cashInput.focus(); } else $('payConfirm').disabled = false;
  }));
  function cashCheck() {
    const due = totals().after;
    const v = parseNum(cashInput.value);
    const out = $('changeOut');
    if (!(v >= 0)) { out.textContent = ''; out.className = 'change'; $('payConfirm').disabled = true; return; }
    if (r2(v) < due) {
      out.textContent = 'ناقص ' + fmt(r2(due - v)) + ' ج.م'; out.className = 'change bad'; $('payConfirm').disabled = true;
    } else {
      out.textContent = 'الباقي للعميل: ' + fmt(r2(v - due)) + ' ج.م'; out.className = 'change ok'; $('payConfirm').disabled = false;
    }
  }
  cashInput.addEventListener('input', cashCheck);
  cashInput.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !$('payConfirm').disabled) $('payConfirm').click(); });
  $('payConfirm').onclick = async () => {
    const due = totals().after;
    if (method === 'cash') {
      const v = parseNum(cashInput.value);
      if (!(r2(v) >= due)) return;
      state.paid = { method: 'cash', amount: r2(v), change: r2(v - due) };
    } else if (method === 'transfer') {
      state.paid = { method: 'transfer', amount: due, change: 0 };
    } else return;
    if (!state.no) state.no = nextNo();
    state.at = new Date().toISOString();
    save(); render(); closeModal('payModal');
    const snap = currentSnap();
    addToHistory(snap);
    await downloadReceipt(snap);
  };

  $('printBtn').onclick = async () => {
    if (!state.cart.length) return;
    if (!state.no) { state.no = nextNo(); }
    if (!state.at || !state.paid) state.at = new Date().toISOString();
    save();
    await downloadReceipt();
  };
  $('newBtn').onclick = () => {
    if (state.cart.length && !state.paid && !confirm('الفاتورة الحالية لسه ما اتدفعتش. تبدأ فاتورة جديدة؟')) return;
    state = blank(); save(); closePick(); search.value = ''; renderResults(); render(); search.focus();
  };

  // ---------- الإيصال PDF ----------
  const FONT = 'Cairo, Tahoma, sans-serif';
  async function fontsReady() {
    try {
      await Promise.all([
        document.fonts.load('400 30px Cairo', 'تسعيرة 0123'),
        document.fonts.load('700 30px Cairo', 'تسعيرة 0123'),
      ]);
    } catch (e) {}
  }
  // تقسيم الاسم على سطور من غير ما نكسر علامات الاتجاه
  function splitTokens(s) {
    const out = []; let cur = ''; let depth = 0;
    for (const ch of s) {
      if (ch === '\u202a' || ch === '\u202b' || ch === '\u202d' || ch === '\u202e') depth++;
      else if (ch === '\u202c') depth = Math.max(0, depth - 1);
      if (ch === ' ' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur);
    return out.filter((x) => x.length);
  }
  // تقسيم كلمة طويلة عند حدود مقاطع الاتجاه
  function segments(tok) {
    const out = []; let cur = ''; let depth = 0;
    for (const ch of tok) {
      const open = ch === '\u202a' || ch === '\u202b' || ch === '\u202d' || ch === '\u202e';
      if (open && depth === 0 && cur) { out.push(cur); cur = ''; }
      cur += ch;
      if (open) depth++;
      else if (ch === '\u202c') { depth = Math.max(0, depth - 1); if (depth === 0) { out.push(cur); cur = ''; } }
      else if (ch === '-' && depth === 0) { out.push(cur); cur = ''; }
    }
    if (cur) out.push(cur);
    return out;
  }
  function pack(ctx, pieces, width, sep) {
    const res = []; let line = '';
    for (const t of pieces) {
      const test = line ? line + sep + t : t;
      if (!line || ctx.measureText(test).width <= width) line = test;
      else { res.push(line); line = t; }
    }
    if (line) res.push(line);
    return res;
  }
  function wrap(ctx, text, width) {
    if (ctx.measureText(text).width <= width) return [text];
    const out = [];
    for (const ln of pack(ctx, splitTokens(text), width, ' ')) {
      if (ctx.measureText(ln).width <= width) out.push(ln);
      else pack(ctx, segments(ln), width, '').forEach((x) => out.push(x));
    }
    return out;
  }

  function buildReceiptCanvas(snap) {
    const t = snap;
    const d = t.d;
    const W = 1240, M = 60, IW = W - 2 * M;
    const cols = d
      ? [{ k: 'name', h: ['الصنف'], w: 430 }, { k: 'qty', h: ['الكمية'], w: 115 }, { k: 'unit', h: ['سعر', 'الوحدة'], w: 165 }, { k: 'tot', h: ['الإجمالي', 'قبل الخصم'], w: 205 }, { k: 'aft', h: ['الإجمالي', 'بعد الخصم'], w: 205 }]
      : [{ k: 'name', h: ['الصنف'], w: 520 }, { k: 'qty', h: ['الكمية'], w: 160 }, { k: 'unit', h: ['سعر الوحدة'], w: 210 }, { k: 'tot', h: ['الإجمالي'], w: 230 }];
    // مواضع الأعمدة من اليمين للشمال
    let x = W - M; cols.forEach((c) => { c.right = x; c.left = x - c.w; x -= c.w; });

    const meas = document.createElement('canvas').getContext('2d');
    meas.direction = 'rtl';
    meas.font = '600 27px ' + FONT;
    const rows = t.ls.map((l) => {
      const nameLines = wrap(meas, l.p.n, cols[0].w - 16);
      return { l, nameLines, h: Math.max(1, nameLines.length) * 38 + 22 };
    });
    let H = 60 + 70 + 44 + 44 + 30;           // العنوان والبيانات
    H += 90;                                  // رأس الجدول
    H += rows.reduce((a, r) => a + r.h, 0);
    H += 30 + (d ? 3 : 1) * 54;               // الإجماليات
    if (snap.paid) H += 20 + (snap.paid.method === 'cash' ? 3 : 1) * 44;
    H += 90;

    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#000'; ctx.strokeStyle = '#000'; ctx.direction = 'rtl'; ctx.textBaseline = 'middle';

    let y = 60;
    ctx.textAlign = 'center'; ctx.font = '700 56px ' + FONT;
    ctx.fillText('تسعيرة', W / 2, y + 30); y += 70;
    ctx.font = '400 28px ' + FONT;
    const dt = new Date(snap.at || Date.now());
    const dstr = dt.toLocaleDateString('en-GB') + '  ' + dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    ctx.fillText((snap.paid ? 'إيصال رقم ' : 'تسعيرة رقم ') + (snap.no || ''), W / 2, y + 22); y += 44;
    ctx.fillText('التاريخ: ' + dstr, W / 2, y + 22); y += 44 + 30;

    // رأس الجدول
    ctx.fillStyle = '#e9e9e9'; ctx.fillRect(M, y, IW, 90); ctx.fillStyle = '#000';
    ctx.font = '700 26px ' + FONT;
    cols.forEach((c) => {
      const cx = c.k === 'name' ? c.right - 10 : (c.left + c.right) / 2;
      ctx.textAlign = c.k === 'name' ? 'right' : 'center';
      if (c.h.length === 1) ctx.fillText(c.h[0], cx, y + 45);
      else { ctx.fillText(c.h[0], cx, y + 28); ctx.fillText(c.h[1], cx, y + 62); }
    });
    y += 90;
    ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke();

    // الصفوف
    rows.forEach((r) => {
      const l = r.l; const top = y;
      ctx.font = '600 27px ' + FONT; ctx.textAlign = 'right';
      r.nameLines.forEach((ln, i) => ctx.fillText(ln, cols[0].right - 10, top + 30 + i * 38));
      const mid = top + r.h / 2;
      ctx.font = '400 27px ' + FONT; ctx.textAlign = 'center';
      const vals = { qty: fmtQty(l.q) + (l.p.u === 'm' ? ' م' : ''), unit: fmt(l.p.p), tot: fmt(l.total), aft: fmt(l.after) };
      cols.slice(1).forEach((c) => {
        ctx.font = (c.k === 'aft' || (!d && c.k === 'tot') ? '700 27px ' : '400 27px ') + FONT;
        ctx.fillText(vals[c.k], (c.left + c.right) / 2, mid);
      });
      y += r.h;
      ctx.lineWidth = 1; ctx.strokeStyle = '#bbb'; ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke(); ctx.strokeStyle = '#000';
    });

    // الإجماليات
    y += 30;
    ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(M, y - 15); ctx.lineTo(W - M, y - 15); ctx.stroke();
    const tline = (label, val, bold, big) => {
      ctx.font = (bold ? '700 ' : '400 ') + (big ? '34px ' : '30px ') + FONT;
      ctx.textAlign = 'right'; ctx.fillText(label, W - M, y + 27);
      ctx.textAlign = 'left'; ctx.fillText(val, M, y + 27);
      y += 54;
    };
    if (d) {
      tline('الإجمالي قبل الخصم', fmt(t.sub) + ' ج.م', false);
      tline('الخصم (' + fmtQty(d) + '%)', fmt(t.disc) + ' ج.م', false);
      tline('الإجمالي بعد الخصم', fmt(t.after) + ' ج.م', true, true);
    } else {
      tline('الإجمالي', fmt(t.sub) + ' ج.م', true, true);
    }
    if (snap.paid) {
      y += 20;
      const pline = (label, val) => {
        ctx.font = '400 27px ' + FONT;
        ctx.textAlign = 'right'; ctx.fillText(label, W - M, y + 22);
        ctx.textAlign = 'left'; ctx.fillText(val, M, y + 22);
        y += 44;
      };
      if (snap.paid.method === 'cash') {
        pline('طريقة الدفع', 'كاش');
        pline('المدفوع', fmt(snap.paid.amount) + ' ج.م');
        pline('الباقي', fmt(snap.paid.change) + ' ج.م');
      } else pline('طريقة الدفع', 'تحويل / فيزا');
    }
    return cv;
  }

  function bytes(str) { return new TextEncoder().encode(str); }
  async function canvasToPdf(cv) {
    const w = cv.width, h = cv.height;
    let img, filter, cs, bpc = 8;
    if (window.CompressionStream) {
      const px = cv.getContext('2d').getImageData(0, 0, w, h).data;
      const g = new Uint8Array(w * h);
      for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000;
      const st = new Blob([g]).stream().pipeThrough(new CompressionStream('deflate'));
      img = new Uint8Array(await new Response(st).arrayBuffer());
      filter = '/FlateDecode'; cs = '/DeviceGray';
    } else {
      const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.95));
      img = new Uint8Array(await blob.arrayBuffer());
      filter = '/DCTDecode'; cs = '/DeviceRGB';
    }
    const pw = 419.53; // 148mm
    const ph = Math.round((h * pw / w) * 100) / 100;
    const content = 'q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /Im0 Do Q';
    const parts = []; const offs = []; let len = 0;
    const push = (b) => { parts.push(b); len += b.length; };
    push(bytes('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'));
    const obj = (n, head, stream) => {
      offs[n] = len;
      push(bytes(n + ' 0 obj\n' + head + (stream ? '\nstream\n' : '\nendobj\n')));
      if (stream) { push(stream); push(bytes('\nendstream\nendobj\n')); }
    };
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pw + ' ' + ph + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
    obj(4, '<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + h + ' /ColorSpace ' + cs + ' /BitsPerComponent ' + bpc + ' /Filter ' + filter + ' /Length ' + img.length + ' >>', img);
    const cb = bytes(content);
    obj(5, '<< /Length ' + cb.length + ' >>', cb);
    const xref = len;
    let x = 'xref\n0 6\n0000000000 65535 f \n';
    for (let n = 1; n <= 5; n++) x += String(offs[n]).padStart(10, '0') + ' 00000 n \n';
    x += 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    push(bytes(x));
    return new Blob(parts, { type: 'application/pdf' });
  }

  async function downloadReceipt(snap) {
    snap = snap || currentSnap();
    try {
      await fontsReady();
      const cv = buildReceiptCanvas(snap);
      const pdf = await canvasToPdf(cv);
      const dt = new Date(snap.at || Date.now());
      const ds = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
      const name = (snap.paid ? 'receipt-' : 'quote-') + String(snap.no || 0).padStart(4, '0') + '-' + ds + '.pdf';
      const url = URL.createObjectURL(pdf);
      const a = document.createElement('a'); a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast('الإيصال نزل على الجهاز: ' + name);
      window.__lastReceipt = { name, size: pdf.size };
    } catch (e) {
      console.error(e); toast('حصلت مشكلة في عمل الإيصال');
    }
  }

  // ---------- الباركود ----------
  let stream = null, scanTimer = null, zxReader = null;
  $('scanBtn').onclick = startScan;
  $('scanClose').onclick = () => { stopScan(); closeModal('scanModal'); };
  async function startScan() {
    if (state.paid) { toast('الفاتورة دي اتدفعت. اعمل فاتورة جديدة الأول.'); return; }
    openModal('scanModal');
    const msg = $('scanMsg'); msg.textContent = 'بنشغّل الكاميرا…';
    const video = $('video');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      msg.textContent = 'الجهاز ده مش بيسمح بالكاميرا من المتصفح. اكتب الكود في خانة البحث.'; return;
    }
    let detector = null;
    if ('BarcodeDetector' in window) {
      try {
        const fm = await window.BarcodeDetector.getSupportedFormats();
        if (fm && fm.length) detector = new window.BarcodeDetector({ formats: fm });
      } catch (e) { detector = null; }
    }
    try {
      if (detector) {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        video.srcObject = stream; await video.play();
        msg.textContent = '';
        const loop = async () => {
          if (!stream) return;
          try {
            const codes = await detector.detect(video);
            if (codes && codes.length) { onCode(codes[0].rawValue); return; }
          } catch (e) {}
          scanTimer = setTimeout(loop, 180);
        };
        loop();
      } else {
        await loadZxing();
        zxReader = new window.ZXing.BrowserMultiFormatReader();
        msg.textContent = '';
        await zxReader.decodeFromConstraints({ video: { facingMode: { ideal: 'environment' } } }, video, (res) => {
          if (res) onCode(res.getText());
        });
      }
    } catch (e) {
      console.error(e);
      msg.textContent = (e && e.name === 'NotAllowedError')
        ? 'محتاج تسمح للبرنامج يستخدم الكاميرا من إعدادات المتصفح.'
        : 'مش قادر أفتح الكاميرا. اكتب الكود في خانة البحث.';
    }
  }
  function loadZxing() {
    if (window.ZXing) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = 'vendor/zxing.min.js'; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  function stopScan() {
    clearTimeout(scanTimer); scanTimer = null;
    if (zxReader) { try { zxReader.reset(); } catch (e) {} zxReader = null; }
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    const v = $('video'); v.srcObject = null;
  }
  function onCode(raw) {
    const code = String(raw || '').trim();
    stopScan(); closeModal('scanModal');
    if (navigator.vibrate) navigator.vibrate(80);
    let p = byCode.get(code);
    if (!p) { const digits = code.replace(/\D/g, ''); p = byCode.get(digits) || P.find((x) => x.c && digits.endsWith(x.c)); }
    if (p) pick(p);
    else toast('الباركود ' + code + ' مش موجود في القائمة');
  }

  // ---------- السجل ----------
  const DAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
  function dayKey(iso) { const d = new Date(iso); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dayLabel(key) {
    const today = dayKey(new Date().toISOString());
    const y = new Date(); y.setDate(y.getDate() - 1);
    if (key === today) return 'النهارده';
    if (key === dayKey(y.toISOString())) return 'امبارح';
    const [Y, M, D] = key.split('-').map(Number); const d = new Date(Y, M - 1, D);
    return DAYS[d.getDay()] + ' ' + D + '/' + M + '/' + Y;
  }
  const timeOf = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const methodName = (m) => (m === 'cash' ? 'كاش' : 'تحويل / فيزا');
  function renderHistory() {
    const h = loadHistory().slice().sort((a, b) => (b.at || '').localeCompare(a.at || ''));
    const q = norm($('histSearch').value || '');
    const list = q ? h.filter((x) => String(x.no) === q || x.ls.some((l) => norm(l.p.n).includes(q))) : h;
    $('histEmpty').classList.toggle('hidden', list.length > 0);
    $('histEmpty').textContent = h.length ? 'مفيش فواتير بالبحث ده.' : 'لسه مفيش فواتير مدفوعة. أي فاتورة تدفعها هتتحفظ هنا.';
    const groups = new Map();
    list.forEach((x) => { const k = dayKey(x.at); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); });
    let html = '';
    groups.forEach((arr, k) => {
      const sum = r2(arr.reduce((a, x) => a + x.after, 0));
      html += '<div class="hDay"><span>' + dayLabel(k) + ' · ' + arr.length + ' فاتورة</span><b>' + fmt(sum) + ' ج.م</b></div>';
      html += arr.map((x) => '<button class="hItem" data-no="' + x.no + '" data-at="' + esc(x.at) + '">' +
        '<div><div class="hTitle">إيصال رقم ' + x.no + '</div><div class="meta">' + timeOf(x.at) + ' · ' + x.ls.length + ' صنف · ' + methodName(x.paid && x.paid.method) + (x.d ? ' · خصم ' + fmtQty(x.d) + '%' : '') + '</div></div>' +
        '<b class="hAmt">' + fmt(x.after) + ' ج.م</b></button>').join('');
    });
    $('histList').innerHTML = html;
  }
  let openSnap = null;
  $('histList').addEventListener('click', (e) => {
    const b = e.target.closest('.hItem'); if (!b) return;
    openSnap = loadHistory().find((x) => String(x.no) === b.dataset.no && x.at === b.dataset.at);
    if (!openSnap) return;
    const x = openSnap;
    const dt = new Date(x.at);
    let html = '<div class="meta">' + dt.toLocaleDateString('en-GB') + ' ' + timeOf(x.at) + ' · ' + methodName(x.paid && x.paid.method) + '</div>';
    html += x.ls.map((l) => '<div class="hdLine"><div class="nm"><span dir="rtl">' + esc(l.p.n) + '</span><div class="meta">' + fmtQty(l.q) + ' ' + unitName(l.p.u) + ' × ' + fmt(l.p.p) + '</div></div>' +
      '<div class="amt">' + (x.d ? '<small>' + fmt(l.total) + '</small>' + fmt(l.after) : fmt(l.total)) + '</div></div>').join('');
    if (x.d) {
      html += '<div class="tRow"><span>الإجمالي قبل الخصم</span><b>' + fmt(x.sub) + ' ج.م</b></div>';
      html += '<div class="tRow disc"><span>الخصم (' + fmtQty(x.d) + '%)</span><b>' + fmt(x.disc) + ' ج.م</b></div>';
      html += '<div class="tRow grand"><span>الإجمالي بعد الخصم</span><b>' + fmt(x.after) + ' ج.م</b></div>';
    } else html += '<div class="tRow grand"><span>الإجمالي</span><b>' + fmt(x.sub) + ' ج.م</b></div>';
    if (x.paid && x.paid.method === 'cash') html += '<div class="tRow"><span>المدفوع</span><b>' + fmt(x.paid.amount) + ' ج.م</b></div><div class="tRow"><span>الباقي</span><b>' + fmt(x.paid.change) + ' ج.م</b></div>';
    $('hdTitle').textContent = 'إيصال رقم ' + x.no;
    $('hdBody').innerHTML = html;
    openModal('histModal');
  });
  $('hdPdf').onclick = () => { if (openSnap) downloadReceipt(openSnap); };
  $('hdDel').onclick = () => {
    if (!openSnap || !confirm('تمسح إيصال رقم ' + openSnap.no + ' من السجل؟')) return;
    saveHistory(loadHistory().filter((x) => !(x.no === openSnap.no && x.at === openSnap.at)));
    openSnap = null; closeModal('histModal'); renderHistory();
  };
  $('histSearch').addEventListener('input', renderHistory);
  function showTab(tab) {
    const hist = tab === 'history';
    $('invoiceView').classList.toggle('hidden', hist);
    $('historyView').classList.toggle('hidden', !hist);
    $('tabInvoice').classList.toggle('on', !hist); $('tabHistory').classList.toggle('on', hist);
    $('tabInvoice').setAttribute('aria-selected', String(!hist)); $('tabHistory').setAttribute('aria-selected', String(hist));
    if (hist) renderHistory();
    window.scrollTo(0, 0);
  }
  $('tabInvoice').onclick = () => showTab('invoice');
  $('tabHistory').onclick = () => showTab('history');

  // ---------- تثبيت التطبيق ----------
  let deferredPrompt = null;
  const IS_IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const IS_INAPP = /FBAN|FBAV|FB_IAB|Instagram|Messenger|WhatsApp|Line\/|Snapchat|TikTok|; wv\)/i.test(navigator.userAgent);
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  function hideInstall() { $('installBar').classList.add('hidden'); document.body.classList.remove('hasInstall'); }
  function showInstall() {
    if (isStandalone() || sessionStorage.getItem('tasaeera.installClosed')) { hideInstall(); return; }
    $('installBar').classList.remove('hidden'); document.body.classList.add('hasInstall');
  }
  function installHelp(kind) {
    const steps = {
      ios: ['افتح البرنامج في <b>Safari</b> (مش من جوه واتساب أو فيسبوك)', 'دوس على زرار <b>المشاركة</b> اللي في الشريط تحت', 'اختار <b>Add to Home Screen</b> (إضافة إلى الشاشة الرئيسية)', 'دوس <b>Add</b> (إضافة)'],
      inapp: ['إنت فاتح البرنامج من جوه تطبيق تاني (واتساب / فيسبوك…) وده مبيسمحش بالتثبيت', 'دوس على <b>⋮</b> أو <b>…</b> واختار <b>فتح في المتصفح</b> (Open in browser)', IS_IOS ? 'اتأكد إنه اتفتح في <b>Safari</b> وبعدين اتبع خطوات التثبيت' : 'بعد ما يفتح في <b>Chrome</b> دوس على زرار <b>تثبيت</b> تاني'],
      android: ['دوس على <b>⋮</b> (النقط التلاتة) فوق في Chrome', 'اختار <b>تثبيت التطبيق</b> أو <b>Install app</b> (أو Add to Home screen)', 'دوس <b>تثبيت</b>']
    }[kind];
    $('ihSteps').innerHTML = steps.map((t) => '<li>' + t + '</li>').join('');
    openModal('installHelp');
  }
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; showInstall(); });
  $('installBtn').addEventListener('click', async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      if (choice && choice.outcome === 'accepted') hideInstall();
    } else if (IS_INAPP) installHelp('inapp');
    else if (IS_IOS) installHelp('ios');
    else installHelp('android');
  });
  $('installClose').addEventListener('click', () => { sessionStorage.setItem('tasaeera.installClosed', '1'); hideInstall(); });
  window.addEventListener('appinstalled', hideInstall);
  setTimeout(showInstall, 1000);

  // ---------- تشغيل ----------
  render();
  if (state.paid) closePick();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.__tasaeera = { find, totals, buildReceiptCanvas, canvasToPdf, P };
})();
