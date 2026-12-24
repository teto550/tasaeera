(function () {
  'use strict';

  // ---------- أدوات ----------
  const $ = (id) => document.getElementById(id);
  const MARKS = /[\u202a-\u202e\u200e\u200f\u2066-\u2069]/g;
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const fmt = (x) => (Number(x) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtQty = (q) => (Number.isInteger(q) ? String(q) : String(r2(q)));
  const unitName = (u) => (u === 'm' ? 'متر' : u === 'st' ? 'ماسورة' : 'قطعة');
  const unitQty = (u) => (u === 'm' ? ' م' : u === 'st' ? ' ماسورة' : '');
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
      .replace(/(\d)\s*[×*x]\s*(?=\d)/g, '$1 ')
      .replace(/[-_،,()°×]+/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  // ---------- البيانات ----------
  // ترتيب الأصناف لازم يفضل ثابت: الليستة الأولى وبعدها الباقي، لأن الفاتورة المفتوحة بتشاور على رقم الصنف
  const RUN = /[0-9A-Za-z.]+(?:(?:\s*[×/]\s*|-|\s(?=\d+\/\d)|(?:\s(?=\d))(?<=[A-Za-z]\s))[0-9A-Za-z.]+)*/g;
  const bidi = (s) => String(s).replace(RUN, (m) => '\u202a' + m + '\u202c').replace(/\u202c([^\u0600-\u06ff\u202a]+)(?=\u202a)/g, '\u202c\u200f$1\u200f');
  const LISTS = [{ id: 'A', name: 'الليستة الأولى', date: window.PRICE_LIST_DATE || '', im: 0, items: [], cats: [] }];
  const P = [];
  function addItem(L, x, cat) {
    const o = Object.assign({}, x, { i: P.length, L, cat });
    o.k = ' ' + norm(x.t + ' ' + (x.b || '') + ' ' + (L.id === 'A' ? '' : L.name)) + ' ';
    P.push(o); L.items.push(o);
    if (!L.cats.includes(cat)) L.cats.push(cat);
  }
  (window.PRODUCTS || []).forEach((x) => addItem(LISTS[0], x, x.b));
  (window.PRICE_LISTS || []).forEach((l) => {
    const L = { id: l.id, name: l.name, date: l.date, im: l.groups[0].im, items: [], cats: [] };
    L.noDisc = l.id === 'O'; // أصناف أخرى: مفيش عليها خصم نهائي
    LISTS.push(L);
    l.groups.forEach((g) => g.it.forEach(([size, p]) => addItem(L, {
      c: '', t: g.t + (size ? ' - ' + size : ''), n: bidi(g.t) + (size ? '\u200f - \u200f' + bidi(size) : ''),
      nm: bidi(g.t), sz: bidi(size), p, u: g.u, b: g.g, im: g.im,
    }, g.g)));
  });
  if (LISTS[0].items.length) LISTS[0].im = LISTS[0].items[0].im;
  const byCode = new Map();
  P.forEach((p) => { if (p.c) byCode.set(p.c, p); });
  $('listDate').textContent = P.length.toLocaleString('en-US') + ' صنف في ' + LISTS.length + ' ليستات';
  const COLS = window.SPRITE_COLS || 1, SROWS = window.SPRITE_ROWS || 1;
  const thumb = (im) => {
    const x = im % COLS, y = Math.floor(im / COLS);
    return '<i class="th" aria-hidden="true" style="background-size:' + COLS * 100 + '% ' + SROWS * 100 + '%;background-position:' +
      (COLS > 1 ? (x * 100 / (COLS - 1)).toFixed(3) : 0) + '% ' + (SROWS > 1 ? (y * 100 / (SROWS - 1)).toFixed(3) : 0) + '%"></i>';
  };

  // ---------- الحالة ----------
  const KEY = 'tasaeera.state.v1';
  const CNT = 'tasaeera.counter.v1';
  let state = load(), view = 'home';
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

  // مع الخصم: سعر الوحدة نفسه بينزل، فأي حد يضرب الكمية في السعر يطلعله نفس الإجمالي بالظبط
  function lines() {
    const d = state.discount || 0;
    return state.cart.map((c) => {
      const p = P[c.i];
      if (!p || !(p.p > 0)) return null;
      // الفاتورة المدفوعة قبل القاعدة دي تفضل بنفس الحساب اللي اتدفعت بيه
      const nd = p.L.noDisc && !(state.paid && !state.paid.nd);
      const ua = d && !nd ? r2(p.p * (1 - d / 100)) : p.p;
      return { p, nd, q: c.q, ua, total: r2(p.p * c.q), after: r2(ua * c.q) };
    }).filter(Boolean);
  }
  const amtHtml = (l, d) => (!d ? fmt(l.total) : l.nd ? fmt(l.total) + '<em>من غير خصم</em>' : '<small>' + fmt(l.total) + '</small>' + fmt(l.after));
  function totals() {
    const ls = lines();
    const sub = r2(ls.reduce((a, l) => a + l.total, 0));
    const after = r2(ls.reduce((a, l) => a + l.after, 0));
    return { ls, sub, after, disc: r2(sub - after), d: state.discount || 0 };
  }

  // نسخة ثابتة من الفاتورة (للإيصال والسجل)
  function currentSnap() {
    const t = totals();
    return {
      no: state.no, at: state.at, paid: state.paid ? Object.assign({}, state.paid) : null,
      d: t.d, sub: t.sub, after: t.after, disc: t.disc,
      ls: t.ls.map((l) => ({ nd: l.nd, p: { n: l.p.n, u: l.p.u, p: l.p.p, c: l.p.c }, q: l.q, ua: l.ua, total: l.total, after: l.after })),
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
    return out.map((o) => o.p);
  }
  const qtyOf = (i) => { if (state.paid) return ''; const c = state.cart.find((x) => x.i === i); return c ? fmtQty(c.q) : ''; };
  function rowHtml(p, showList) {
    const v = qtyOf(p.i), no = !(p.p > 0);
    const main = p.nm ? '<div class="nm"><span dir="rtl">' + esc(p.nm) + '</span></div>' + (p.sz ? '<div class="sz"><span dir="rtl">' + esc(p.sz) + '</span></div>' : '')
      : '<div class="nm"><span dir="rtl">' + esc(p.n) + '</span></div>';
    const meta = showList ? esc(p.L.name) + (p.c ? ' · ' + p.c : '') : (p.c ? esc(p.b) + ' · ' + p.c : '');
    return '<div class="row' + (v ? ' on' : '') + (no ? ' no' : '') + '" data-i="' + p.i + '">' + thumb(p.im) +
      '<div class="info">' + main + (meta ? '<div class="meta">' + meta + '</div>' : '') + '</div>' +
      '<div class="pr">' + (no ? '<span class="noPr">من غير سعر في الليستة</span>' : '<b>' + fmt(p.p) + '</b><small>لل' + unitName(p.u) + '</small>') + '</div>' +
      '<label class="q"><input type="text" inputmode="' + (p.u === 'pc' ? 'numeric' : 'decimal') + '" maxlength="8" value="' + v + '" placeholder="0"' + (no ? ' disabled' : '') +
      ' aria-label="الكمية من ' + esc(p.t) + '"><small>' + unitName(p.u) + '</small></label></div>';
  }
  function renderResults() {
    const q = search.value.trim();
    const box = $('results');
    box.classList.toggle('hidden', !q); $('lists').classList.toggle('hidden', !!q);
    if (!q) { box.innerHTML = ''; return; }
    const all = find(q), res = all.slice(0, 80);
    box.innerHTML = res.length
      ? '<div class="count">' + all.length + ' نتيجة' + (all.length > res.length ? '، دي أول ' + res.length + '. زوّد كلمة أو مقاس عشان تقرّب' : '') + '</div>' + res.map((p) => rowHtml(p, true)).join('')
      : '<div class="noRes">مفيش صنف بالاسم ده.</div>';
  }
  search.addEventListener('input', renderResults);
  search.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const f = $('results').querySelector('.q input:not(:disabled)'); if (f) f.focus();
  });
  function pick(p) {
    showTab('home'); search.value = p.c || p.t; renderResults();
    const f = $('results').querySelector('.row[data-i="' + p.i + '"] input'); if (f) f.focus();
  }

  // ---------- الكمية من جوه الليستة ----------
  function setQty(p, raw, done) {
    let v = String(raw).trim() === '' ? 0 : parseNum(raw);
    if (p.u === 'pc' && v > 0) v = Math.max(1, Math.round(v));
    v = r2(v);
    if (!(v >= 0)) { if (done) toast('اكتب كمية صحيحة'); return; }
    if (state.paid) {
      if (!v) return;
      state = blank(); toast('الفاتورة اللي فاتت اتدفعت، بدأنا فاتورة جديدة');
    }
    const at = state.cart.findIndex((c) => c.i === p.i);
    if (v > 0) { if (at >= 0) state.cart[at].q = v; else state.cart.push({ i: p.i, q: v }); }
    else if (at >= 0) state.cart.splice(at, 1);
    save(); render();
  }
  ['results', 'rows'].forEach((id) => {
    const box = $(id);
    const of = (e) => { const r = e.target.closest('.row'); return r && e.target.tagName === 'INPUT' ? r : null; };
    box.addEventListener('focusin', (e) => { if (of(e)) e.target.select(); });
    box.addEventListener('input', (e) => { const r = of(e); if (!r) return; setQty(P[+r.dataset.i], e.target.value); r.classList.toggle('on', !!qtyOf(+r.dataset.i)); });
    box.addEventListener('change', (e) => { const r = of(e); if (!r) return; setQty(P[+r.dataset.i], e.target.value, true); e.target.value = qtyOf(+r.dataset.i); r.classList.toggle('on', !!e.target.value); });
    box.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !of(e)) return;
      e.preventDefault();
      const all = [...box.querySelectorAll('.q input:not(:disabled)')], n = all[all.indexOf(e.target) + 1];
      if (n) n.focus(); else e.target.blur();
    });
  });

  // ---------- الليستات ----------
  let cur = null, cat = '';
  function renderLists() {
    $('lists').innerHTML = LISTS.map((L, n) => '<button class="listCard" data-l="' + n + '">' + thumb(L.im) +
      '<span class="lName">' + esc(L.name) + '</span><span class="muted">' + L.items.length + ' صنف · أسعار <bdi>' + esc(L.date) + '</bdi></span></button>').join('');
  }
  $('lists').addEventListener('click', (e) => { const b = e.target.closest('.listCard'); if (b) openList(LISTS[+b.dataset.l]); });
  function openList(L) {
    if (cur !== L) { cur = L; cat = ''; $('listSearch').value = ''; }
    showTab('list');
  }
  function renderList() {
    if (!cur) return;
    $('listTitle').textContent = cur.name;
    $('chips').innerHTML = cur.cats.length > 1 ? [''].concat(cur.cats).map((c) => '<button class="chip' + (c === cat ? ' on' : '') + '" data-c="' + esc(c) + '">' + (c ? esc(c) : 'الكل') + '</button>').join('') : '';
    const q = $('listSearch').value.trim();
    let items = q ? find(q).filter((p) => p.L === cur) : cur.items;
    if (cat) items = items.filter((p) => p.cat === cat);
    $('listInfo').textContent = items.length + ' صنف';
    $('rows').innerHTML = items.length ? items.map((p) => rowHtml(p)).join('') : '<div class="noRes">مفيش صنف بالاسم ده في الليستة دي.</div>';
  }
  $('chips').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return; cat = b.dataset.c; renderList(); });
  $('listSearch').addEventListener('input', renderList);
  $('backBtn').onclick = () => showTab('home');
  $('makeBtn').onclick = () => showTab('invoice');
  $('moreBtn').onclick = () => showTab(cur ? 'list' : 'home');

  // ---------- الفاتورة ----------
  function updateMake() { $('makeBtn').classList.toggle('hidden', !!state.paid || !state.cart.length || view === 'invoice' || view === 'history'); }
  function render() {
    const t = totals();
    const locked = !!state.paid;
    $('cartEmpty').classList.toggle('hidden', t.ls.length > 0);
    const cart = $('cart');
    cart.classList.toggle('locked', locked);
    cart.innerHTML = t.ls.map((l) =>
      '<div class="line" data-idx="' + state.cart.findIndex((c) => c.i === l.p.i) + '">' + thumb(l.p.im) +
      '<div class="nm"><span dir="rtl">' + esc(l.p.n) + '</span></div>' +
      '<div class="amt">' + amtHtml(l, t.d) + '</div>' +
      '<div class="sub">' + fmtQty(l.q) + ' ' + unitName(l.p.u) + ' × ' + fmt(l.p.p) + '</div>' +
      '<div class="ctrls"><div class="qtyBox"><button class="stepBtn" data-act="minus" aria-label="أقل">−</button>' +
      '<input type="text" inputmode="' + (l.p.u === 'pc' ? 'numeric' : 'decimal') + '" value="' + fmtQty(l.q) + '" data-act="q" aria-label="الكمية">' +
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
    $('discNote').classList.toggle('hidden', !t.d);
    const n = locked ? 0 : t.ls.length;
    $('cartCount').textContent = n; $('cartCount').classList.toggle('hidden', !n);
    $('makeInfo').textContent = n + ' صنف · ' + fmt(t.after) + ' ج.م';
    updateMake();
  }
  $('cart').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || state.paid) return;
    const idx = +b.closest('.line').dataset.idx;
    const c = state.cart[idx]; const p = P[c.i];
    if (b.dataset.act === 'del') state.cart.splice(idx, 1);
    else if (b.dataset.act === 'plus') c.q = r2(c.q + 1);
    else if (b.dataset.act === 'minus') { const v = r2(c.q - 1); c.q = v > 0 ? v : (p.u === 'pc' ? 1 : 0.5); }
    else return;
    save(); render();
  });
  $('cart').addEventListener('change', (e) => {
    if (e.target.dataset.act !== 'q' || state.paid) return;
    const idx = +e.target.closest('.line').dataset.idx;
    const c = state.cart[idx]; const p = P[c.i];
    let v = parseNum(e.target.value);
    v = p.u === 'pc' ? Math.round(v) : r2(v);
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
    const t = totals(), sub = t.sub, base = r2(t.ls.reduce((a, l) => a + (l.nd ? 0 : l.total), 0));
    if (d > 0 && d <= 100 && sub > 0 && !base) { $('discPreview').textContent = 'كل اللي في الفاتورة من «أصناف أخرى» ومفيش عليها خصم'; return; }
    $('discPreview').textContent = d > 0 && d <= 100
      ? 'الخصم ' + fmt(r2(base * d / 100)) + ' ج.م، والإجمالي بعده حوالي ' + fmt(r2(sub - base * d / 100)) + ' ج.م' + (base < sub ? '. «أصناف أخرى» من غير خصم' : '')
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
    state.paid.nd = 1;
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
    state = blank(); save(); search.value = ''; renderResults(); render(); showTab('home');
  };

  // ---------- الإيصال PDF ----------
  const FONT = 'Cairo, Tahoma, sans-serif';
  async function fontsReady() {
    try {
      await Promise.all([
        document.fonts.load('400 30px Cairo', 'فاتورة 0123'),
        document.fonts.load('700 100px HilalName', 'شركة الهلال'),
        document.fonts.load('700 30px Cairo', 'فاتورة 0123'),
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

  // هلال مرسوم
  function crescent(ctx, cx, cy, r, color, bg) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(cx + r * 0.42, cy - r * 0.16, r * 0.82, 0, 7); ctx.fill();
  }
  const COMPANY = 'شركة الهلال', PHONE = '01064883520';
  const GREEN = '#0b4a37', GOLD = '#b48a2c';
  // الفاتورة المطبوعة: أسعار وإجماليات نهائية بس. مفيهاش أي ذكر للخصم حتى لو معمول خصم جوه البرنامج.
  function buildReceiptPages(snap) {
    const W = 1240, PH = 1754, M = 60, IW = W - 2 * M;
    const cols = [{ k: 'name', h: 'الصنف', w: 520 }, { k: 'qty', h: 'الكمية', w: 180 }, { k: 'unit', h: 'السعر', w: 200 }, { k: 'tot', h: 'الإجمالي', w: 220 }];
    let x = W - M; cols.forEach((c) => { c.right = x; c.left = x - c.w; x -= c.w; });
    const meas = document.createElement('canvas').getContext('2d');
    meas.direction = 'rtl'; meas.font = '700 27px ' + FONT;
    const rows = snap.ls.map((l) => {
      const nameLines = wrap(meas, l.p.n, cols[0].w - 16);
      const unit = snap.d ? (l.ua != null ? l.ua : r2(l.after / l.q)) : l.p.p;
      return { l, nameLines, h: Math.max(1, nameLines.length) * 38 + 22, unit, tot: snap.d ? l.after : l.total };
    });
    const HEAD = 470, NEXT = 110, TH = 70, FOOT = 60;
    const TOT = 40 + 90 + (snap.paid ? 20 + (snap.paid.method === 'cash' ? 3 : 1) * 44 : 0) + 30;
    // توزيع الصفوف على الصفحات
    const pages = [[]]; let y = HEAD + TH;
    rows.forEach((r) => {
      if (y + r.h > PH - FOOT) { pages.push([]); y = NEXT + TH; }
      pages[pages.length - 1].push(r); y += r.h;
    });
    if (y + TOT > PH - FOOT) { pages.push([]); y = NEXT; }
    const lastH = Math.ceil(y + TOT + FOOT);
    return pages.map((pg, n) => {
      const last = n === pages.length - 1, single = pages.length === 1;
      const cv = document.createElement('canvas'); cv.width = W; cv.height = single ? Math.max(lastH, 900) : PH;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, cv.height);
      ctx.direction = 'rtl'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      let y = 0;
      if (n === 0) {
        // الاسم بشكل كبير، وتحته الرقم على طول
        ctx.strokeStyle = GOLD; ctx.lineWidth = 6; ctx.strokeRect(30, 30, W - 60, 310);
        ctx.lineWidth = 2; ctx.strokeRect(42, 42, W - 84, 286);
        crescent(ctx, 160, 185, 62, GOLD, '#fff'); 
        ctx.save(); ctx.translate(W, 0); ctx.scale(-1, 1); crescent(ctx, 160, 185, 62, GOLD, '#fff'); ctx.restore();
        ctx.fillStyle = GREEN; ctx.font = '700 150px HilalName, ' + FONT;
        ctx.fillText(COMPANY, W / 2, 140);
        ctx.font = '700 52px ' + FONT; ctx.direction = 'ltr';
        ctx.fillText(PHONE, W / 2, 278); ctx.direction = 'rtl';
        const dt = new Date(snap.at || Date.now());
        const dstr = '\u202a' + dt.toLocaleDateString('en-GB') + '  ' + dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '\u202c';
        ctx.fillStyle = '#000'; ctx.font = '700 32px ' + FONT;
        ctx.textAlign = 'right'; ctx.fillText('فاتورة رقم ' + (snap.no || ''), W - M, 400);
        ctx.font = '400 28px ' + FONT; ctx.textAlign = 'left'; ctx.fillText('التاريخ: ' + dstr, M, 400);
        y = HEAD;
      } else {
        ctx.fillStyle = GREEN; ctx.font = '700 48px HilalName, ' + FONT; ctx.textAlign = 'right'; ctx.fillText(COMPANY, W - M, 55);
        ctx.fillStyle = '#000'; ctx.font = '400 26px ' + FONT; ctx.textAlign = 'left';
        ctx.fillText('فاتورة رقم ' + (snap.no || '') + ' · صفحة ' + (n + 1), M, 55); y = NEXT;
      }
      if (pg.length) {
        ctx.fillStyle = GREEN; ctx.fillRect(M, y, IW, TH); ctx.fillStyle = '#fff'; ctx.font = '700 28px ' + FONT;
        cols.forEach((c) => { ctx.textAlign = c.k === 'name' ? 'right' : 'center'; ctx.fillText(c.h, c.k === 'name' ? c.right - 14 : (c.left + c.right) / 2, y + TH / 2 + 2); });
        y += TH; ctx.fillStyle = '#000';
        pg.forEach((r) => {
          ctx.font = '700 27px ' + FONT; ctx.textAlign = 'right';
          r.nameLines.forEach((ln, i) => ctx.fillText(ln, cols[0].right - 10, y + 30 + i * 38));
          const vals = { qty: fmtQty(r.l.q) + unitQty(r.l.p.u), unit: fmt(r.unit), tot: fmt(r.tot) };
          ctx.textAlign = 'center';
          cols.slice(1).forEach((c) => { ctx.font = (c.k === 'tot' ? '700' : '400') + ' 27px ' + FONT; ctx.fillText(vals[c.k], (c.left + c.right) / 2, y + r.h / 2); });
          y += r.h;
          ctx.lineWidth = 1; ctx.strokeStyle = '#bbb'; ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke();
        });
      }
      if (last) {
        y += 40;
        ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.strokeRect(M, y, IW, 90);
        ctx.fillStyle = GREEN; ctx.font = '700 40px ' + FONT;
        ctx.textAlign = 'right'; ctx.fillText('الإجمالي', W - M - 24, y + 47);
        ctx.textAlign = 'left'; ctx.fillText(fmt(snap.after) + ' ج.م', M + 24, y + 47);
        y += 90; ctx.fillStyle = '#000';
        if (snap.paid) {
          y += 20;
          const pline = (label, val) => {
            ctx.font = '400 27px ' + FONT;
            ctx.textAlign = 'right'; ctx.fillText(label, W - M, y + 22);
            ctx.textAlign = 'left'; ctx.fillText(val, M, y + 22); y += 44;
          };
          pline('طريقة الدفع', snap.paid.method === 'cash' ? 'كاش' : 'تحويل / فيزا');
          if (snap.paid.method === 'cash') { pline('المدفوع', fmt(snap.paid.amount) + ' ج.م'); pline('الباقي', fmt(snap.paid.change) + ' ج.م'); }
        }
      }
      return cv;
    });
  }

  function bytes(str) { return new TextEncoder().encode(str); }
  async function canvasImage(cv) {
    const w = cv.width, h = cv.height;
    if (window.CompressionStream) {
      const px = cv.getContext('2d').getImageData(0, 0, w, h).data;
      const g = new Uint8Array(w * h * 3);
      for (let i = 0, j = 0; i < px.length; i += 4) { g[j++] = px[i]; g[j++] = px[i + 1]; g[j++] = px[i + 2]; }
      const st = new Blob([g]).stream().pipeThrough(new CompressionStream('deflate'));
      return { w, h, filter: '/FlateDecode', data: new Uint8Array(await new Response(st).arrayBuffer()) };
    }
    const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.95));
    return { w, h, filter: '/DCTDecode', data: new Uint8Array(await blob.arrayBuffer()) };
  }
  async function canvasToPdf(cvs) {
    const pw = 419.53; // A5: 148mm
    const parts = []; const offs = []; let len = 0;
    const push = (b) => { parts.push(b); len += b.length; };
    push(bytes('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'));
    const obj = (n, head, stream) => {
      offs[n] = len;
      push(bytes(n + ' 0 obj\n' + head + (stream ? '\nstream\n' : '\nendobj\n')));
      if (stream) { push(stream); push(bytes('\nendstream\nendobj\n')); }
    };
    const N = cvs.length;
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + cvs.map((_, i) => (3 + i * 3) + ' 0 R').join(' ') + '] /Count ' + N + ' >>');
    for (let i = 0; i < N; i++) {
      const im = await canvasImage(cvs[i]); const a = 3 + i * 3;
      const ph = Math.round((im.h * pw / im.w) * 100) / 100;
      obj(a, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pw + ' ' + ph + '] /Resources << /XObject << /Im0 ' + (a + 1) + ' 0 R >> >> /Contents ' + (a + 2) + ' 0 R >>');
      obj(a + 1, '<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter ' + im.filter + ' /Length ' + im.data.length + ' >>', im.data);
      const cb = bytes('q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /Im0 Do Q');
      obj(a + 2, '<< /Length ' + cb.length + ' >>', cb);
    }
    const total = 3 + N * 3, xref = len;
    let x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
    for (let n = 1; n < total; n++) x += String(offs[n]).padStart(10, '0') + ' 00000 n \n';
    x += 'trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    push(bytes(x));
    return new Blob(parts, { type: 'application/pdf' });
  }

  async function downloadReceipt(snap) {
    snap = snap || currentSnap();
    try {
      await fontsReady();
      const pdf = await canvasToPdf(buildReceiptPages(snap));
      const dt = new Date(snap.at || Date.now());
      const ds = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
      const name = 'alhilal-' + String(snap.no || 0).padStart(4, '0') + '-' + ds + '.pdf';
      const url = URL.createObjectURL(pdf);
      const a = document.createElement('a'); a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast('الفاتورة نزلت على الجهاز: ' + name);
      window.__lastReceipt = { name, size: pdf.size };
    } catch (e) {
      console.error(e); toast('حصلت مشكلة في عمل الفاتورة');
    }
  }

  // ---------- الباركود ----------
  let stream = null, scanTimer = null, zxReader = null;
  $('scanBtn').onclick = startScan;
  $('scanClose').onclick = () => { stopScan(); closeModal('scanModal'); };
  async function startScan() {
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
        '<div><div class="hTitle">فاتورة رقم ' + x.no + '</div><div class="meta">' + timeOf(x.at) + ' · ' + x.ls.length + ' صنف · ' + methodName(x.paid && x.paid.method) + (x.d ? ' · خصم ' + fmtQty(x.d) + '%' : '') + '</div></div>' +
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
      '<div class="amt">' + amtHtml(l, x.d) + '</div></div>').join('');
    if (x.d) {
      html += '<div class="tRow"><span>الإجمالي قبل الخصم</span><b>' + fmt(x.sub) + ' ج.م</b></div>';
      html += '<div class="tRow disc"><span>الخصم (' + fmtQty(x.d) + '%)</span><b>' + fmt(x.disc) + ' ج.م</b></div>';
      html += '<div class="tRow grand"><span>الإجمالي بعد الخصم</span><b>' + fmt(x.after) + ' ج.م</b></div>';
    } else html += '<div class="tRow grand"><span>الإجمالي</span><b>' + fmt(x.sub) + ' ج.م</b></div>';
    if (x.paid && x.paid.method === 'cash') html += '<div class="tRow"><span>المدفوع</span><b>' + fmt(x.paid.amount) + ' ج.م</b></div><div class="tRow"><span>الباقي</span><b>' + fmt(x.paid.change) + ' ج.م</b></div>';
    $('hdTitle').textContent = 'فاتورة رقم ' + x.no;
    $('hdBody').innerHTML = html;
    openModal('histModal');
  });
  $('hdPdf').onclick = () => { if (openSnap) downloadReceipt(openSnap); };
  $('hdDel').onclick = () => {
    if (!openSnap || !confirm('تمسح فاتورة رقم ' + openSnap.no + ' من السجل؟')) return;
    saveHistory(loadHistory().filter((x) => !(x.no === openSnap.no && x.at === openSnap.at)));
    openSnap = null; closeModal('histModal'); renderHistory();
  };
  $('histSearch').addEventListener('input', renderHistory);
  function showTab(tab, keep) {
    const prev = view; view = tab;
    $('homeView').classList.toggle('hidden', tab !== 'home');
    $('listView').classList.toggle('hidden', tab !== 'list');
    $('invoiceView').classList.toggle('hidden', tab !== 'invoice');
    $('historyView').classList.toggle('hidden', tab !== 'history');
    [['tabHome', tab === 'home' || tab === 'list'], ['tabInvoice', tab === 'invoice'], ['tabHistory', tab === 'history']].forEach(([id, on]) => {
      $(id).classList.toggle('on', on); $(id).setAttribute('aria-selected', String(on));
    });
    if (tab === 'home') renderResults();
    if (tab === 'list') renderList();
    if (tab === 'history') renderHistory();
    updateMake();
    window.scrollTo(0, 0);
    // زرار الرجوع بتاع الموبايل يرجّع للشاشة اللي قبلها بدل ما يقفل البرنامج
    if (!keep && prev !== tab) history.pushState({ v: tab }, '');
  }
  window.addEventListener('popstate', (e) => {
    const open = document.querySelector('.modal:not(.hidden)');
    if (open) { if (open.id === 'scanModal') stopScan(); closeModal(open.id); }
    showTab((e.state && e.state.v) || 'home', true);
  });
  $('tabHome').onclick = () => showTab('home');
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
  renderLists(); render(); history.replaceState({ v: 'home' }, '');
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.__tasaeera = { find, totals, buildReceiptPages, canvasToPdf, fontsReady, currentSnap, P, LISTS };
})();
