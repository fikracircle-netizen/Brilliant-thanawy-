/* Brilliant Thanawy — Telesales
 * Contacts never ship with the app: each device imports its own TXT file,
 * and everything (contacts, outcomes, notes) lives in localStorage only.
 */
(() => {
  'use strict';

  const AGENTS = {
    mac:  { title: 'Mac',  file: 'Mac.txt' },
    mina: { title: 'Mina', file: 'mina.txt' },
  };

  // done: counts as a finished call (struck through, moved to bottom)
  const STATUSES = {
    interested:     { label: 'مهتم',               done: true  },
    not_interested: { label: 'غير مهتم',           done: true  },
    no_answer:      { label: 'لم يرد',             done: false },
    subscribed:     { label: 'اشترك',              done: true  },
    callback:       { label: 'إعادة الاتصال لاحقًا', done: false },
  };
  const OUTCOME_ORDER = ['subscribed', 'interested', 'not_interested', 'no_answer', 'callback'];

  const FILTERS = [
    ['all', 'الكل'],
    ['new', 'لم يُتصل'],
    ['retry', 'للمحاولة'],
    ['subscribed', 'اشترك'],
    ['interested', 'مهتم'],
    ['callback', 'لاحقًا'],
    ['no_answer', 'لم يرد'],
    ['not_interested', 'غير مهتم'],
  ];

  const $ = (s) => document.querySelector(s);
  const els = {
    home: $('#home'), list: $('#list'), title: $('#list-title'),
    contacts: $('#contacts'), empty: $('#empty'), emptyFile: $('#empty-file'), noMatch: $('#no-match'),
    search: $('#search'), chips: $('#chips'),
    stTotal: $('#st-total'), stDone: $('#st-done'), stLeft: $('#st-left'), stSub: $('#st-sub'),
    sheet: $('#sheet'), sheetName: $('#sheet-name'), sheetPhone: $('#sheet-phone'),
    outcomes: $('#outcomes'), note: $('#note'), saveNote: $('#save-note'),
    menu: $('#menu'), file: $('#file'), toast: $('#toast'),
  };

  // ---------- Storage ----------
  const key = (agent) => `bt.v1.${agent}`;
  const empty = () => ({ contacts: [], records: {} });

  function load(agent) {
    try {
      const d = JSON.parse(localStorage.getItem(key(agent)));
      if (d && Array.isArray(d.contacts)) return { contacts: d.contacts, records: d.records || {} };
    } catch (_) {}
    // First open on this device: use the bundled list if the app ships with one.
    const bundled = window.BT_CONTACTS && window.BT_CONTACTS[agent];
    if (bundled) {
      const contacts = parseTxt(bundled);
      if (contacts.length) {
        const d = { contacts, records: {} };
        save(agent, d);
        return d;
      }
    }
    return empty();
  }
  function save(agent, data) {
    try { localStorage.setItem(key(agent), JSON.stringify(data)); }
    catch (_) { toast('تعذّر الحفظ — مساحة التخزين ممتلئة'); }
  }

  // ---------- State ----------
  let agent = null;
  let data = empty();
  let filter = 'all';
  let query = '';
  let sheetId = null;

  // ---------- Helpers ----------
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const EN_DIGITS = (s) => String(s).replace(/[٠-٩]/g, (d) => AR_DIGITS.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const digits = (s) => EN_DIGITS(s).replace(/\D/g, '');
  const telHref = (p) => 'tel:' + EN_DIGITS(p).replace(/[^\d+]/g, '');
  // Inside an embedded preview, the frame can't navigate itself to tel:, so open it in a new context.
  const FRAMED = (() => { try { return window.self !== window.top; } catch (_) { return true; } })();
  // wa.me needs the international number with no "+" or leading 0 (Egypt: 01x → 201x).
  const waHref = (p) => {
    let d = digits(p);
    if (d.startsWith('00')) d = d.slice(2);
    else if (d.startsWith('0')) d = '20' + d.slice(1);
    return 'https://wa.me/' + d;
  };
  const TEL_TARGET = FRAMED ? ' target="_blank" rel="noopener"' : '';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normAr = (s) => String(s).toLowerCase()
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ً-ْـ]/g, '');

  function fmtTime(ts) {
    if (!ts) return '';
    const d = new Date(ts), now = new Date();
    const t = d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
    return d.toDateString() === now.toDateString() ? t : d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }) + ' ' + t;
  }

  const rec = (id) => data.records[id] || {};
  const isDone = (id) => !!(STATUSES[rec(id).status] || {}).done;

  // ---------- TXT parsing ----------
  // Accepts the "N. Name\n+20…" format, plus "Name, phone" / "Name - phone" per line.
  // Phone numbers are kept as strings so leading zeros / "+" are never lost.
  const PHONE_ONLY = /^\s*\+?[\d٠-٩][\d٠-٩\s\-().]{5,}\s*$/;
  const PHONE_IN = /(\+?[\d٠-٩][\d٠-٩\s\-().]{6,}[\d٠-٩])/;
  const cleanName = (s) => s.replace(/^\s*[\d٠-٩]+\s*[.)\-–]\s*/, '').replace(/[\s,;:\-–|]+$/, '').trim();
  const cleanPhone = (s) => EN_DIGITS(s).replace(/[^\d+]/g, '');

  function parseTxt(text) {
    const lines = text.replace(/^﻿/, '').split(/\r?\n/);
    const out = [];
    const seen = new Set();
    let pendingName = '';
    const push = (name, phone) => {
      phone = cleanPhone(phone);
      const id = digits(phone);
      if (id.length < 6 || seen.has(id)) return;
      seen.add(id);
      out.push({ id, name: name || phone, phone });
    };
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (PHONE_ONLY.test(line)) { push(pendingName, line); pendingName = ''; continue; }
      const m = line.match(PHONE_IN);
      if (m) {
        const name = cleanName(line.replace(m[1], ' ')) || pendingName;
        push(name, m[1]); pendingName = ''; continue;
      }
      pendingName = cleanName(line);
    }
    return out;
  }

  // ---------- Routing ----------
  function route() {
    const h = location.hash.replace('#', '');
    closeSheets();
    if (AGENTS[h]) openList(h); else openHome();
  }

  function openHome() {
    agent = null;
    els.list.hidden = true; lockEls.screen.hidden = true; els.home.hidden = false;
    document.title = 'Brilliant Telesales';
    for (const a of Object.keys(AGENTS)) {
      const d = load(a);
      const total = d.contacts.length;
      const done = d.contacts.filter((c) => (STATUSES[(d.records[c.id] || {}).status] || {}).done).length;
      $('#meta-' + a).textContent = total ? `${done} / ${total} مكالمة` : 'لم يتم الاستيراد بعد';
    }
  }

  // ---------- Password ----------
  // Simple gate in the browser — it stops casual access, it is not real security.
  const PIN = 'akjlfhfkn7778';
  const unlockKey = (a) => `bt.unlocked.v2.${a}`;
  const isUnlocked = (a) => { try { return localStorage.getItem(unlockKey(a)) === '1'; } catch (_) { return false; } };
  const lockEls = { screen: $('#lock'), title: $('#lock-title'), form: $('#lock-form'), pin: $('#pin'), err: $('#lock-err') };

  function openLock(a) {
    agent = null;
    els.home.hidden = true; els.list.hidden = true; lockEls.screen.hidden = false;
    lockEls.title.textContent = AGENTS[a].title;
    lockEls.pin.value = ''; lockEls.err.hidden = true;
    lockEls.form.dataset.agent = a;
    document.title = AGENTS[a].title + ' — Brilliant';
    setTimeout(() => lockEls.pin.focus(), 50);
  }

  lockEls.form.addEventListener('submit', (e) => {
    e.preventDefault();
    const a = lockEls.form.dataset.agent;
    if (EN_DIGITS(lockEls.pin.value.trim()) === PIN) {
      try { localStorage.setItem(unlockKey(a), '1'); } catch (_) {}
      lockEls.pin.blur();
      openList(a);
    } else {
      lockEls.err.hidden = false; lockEls.pin.value = ''; lockEls.pin.focus();
      if (navigator.vibrate) navigator.vibrate(120);
    }
  });

  function lockList() {
    closeSheets();
    try { localStorage.removeItem(unlockKey(agent)); } catch (_) {}
    location.hash = '';
  }

  function openList(a) {
    if (!isUnlocked(a)) { openLock(a); return; }
    lockEls.screen.hidden = true;
    if (agent !== a) { filter = 'all'; query = ''; els.search.value = ''; }
    agent = a; data = load(a);
    els.home.hidden = true; els.list.hidden = false;
    els.title.textContent = AGENTS[a].title;
    els.emptyFile.textContent = AGENTS[a].file;
    document.title = AGENTS[a].title + ' — Brilliant';
    render();
    window.scrollTo(0, 0);
  }

  // ---------- Render ----------
  const WA_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.3.8 3.2.7a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg>';
  const PHONE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>';

  function matches(c) {
    const r = rec(c.id);
    switch (filter) {
      case 'all': break;
      case 'new': if (r.status) return false; break;
      case 'retry': if (!(r.status === 'no_answer' || r.status === 'callback')) return false; break;
      default: if (r.status !== filter) return false;
    }
    if (!query) return true;
    const q = normAr(query.trim());
    if (normAr(c.name).includes(q)) return true;
    const qd = digits(q);
    if (qd.length >= 2) {
      const pd = digits(c.phone);
      const local = pd.startsWith('20') ? '0' + pd.slice(2) : pd;
      if (pd.includes(qd) || local.includes(qd)) return true;
    }
    return !!(r.note && normAr(r.note).includes(q));
  }

  function card(c, idx) {
    const r = rec(c.id);
    const st = STATUSES[r.status];
    const done = st && st.done;
    const cls = ['c'];
    if (done) cls.push('done');
    else if (st) cls.push('retry', r.status === 'no_answer' ? 'na' : '');
    const meta = [];
    if (st) meta.push(`<span class="badge s-${r.status}">${st.label}</span>`);
    if (r.calls > 1) meta.push(`<span>${r.calls} محاولات</span>`);
    if (r.ts) meta.push(`<span>${esc(fmtTime(r.ts))}</span>`);
    const action = done
      ? `<button class="undo" data-undo="${c.id}">تراجع</button>`
      : `<a class="call" href="${esc(telHref(c.phone))}"${TEL_TARGET} data-call="${c.id}" aria-label="اتصال بـ ${esc(c.name)}">${PHONE_SVG}</a>`;
    return `<li class="${cls.join(' ')}">
      <div class="c-main" data-open="${c.id}">
        <div class="c-name">${idx}. ${esc(c.name)}</div>
        <div class="c-phone" dir="ltr">${esc(c.phone)}</div>
        ${meta.length ? `<div class="c-meta">${meta.join('')}</div>` : ''}
        ${r.note ? `<div class="c-note">${esc(r.note)}</div>` : ''}
      </div>
      <a class="wa" href="${esc(waHref(c.phone))}" target="_blank" rel="noopener" aria-label="واتساب ${esc(c.name)}">${WA_SVG}</a>
      ${action}
    </li>`;
  }

  function render() {
    const list = data.contacts;
    const counts = { all: list.length, new: 0, retry: 0 };
    let done = 0, sub = 0;
    for (const c of list) {
      const s = rec(c.id).status;
      if (!s) counts.new++;
      else {
        counts[s] = (counts[s] || 0) + 1;
        if (s === 'no_answer' || s === 'callback') counts.retry++;
        if (STATUSES[s].done) done++;
        if (s === 'subscribed') sub++;
      }
    }
    els.stTotal.textContent = list.length;
    els.stDone.textContent = done;
    els.stLeft.textContent = list.length - done;
    els.stSub.textContent = sub;

    els.chips.innerHTML = FILTERS.map(([k, label]) =>
      `<button class="chip${filter === k ? ' on' : ''}" data-filter="${k}">${label}<small>${counts[k] || 0}</small></button>`
    ).join('');

    els.empty.hidden = list.length > 0;
    document.querySelector('.tools').hidden = list.length === 0;
    document.querySelector('.stats').hidden = list.length === 0;

    // Original order for open contacts; finished ones at the bottom, oldest first.
    const indexed = list.map((c, i) => ({ c, n: i + 1 })).filter(({ c }) => matches(c));
    const open = indexed.filter(({ c }) => !isDone(c.id));
    const fin = indexed.filter(({ c }) => isDone(c.id)).sort((a, b) => (rec(a.c.id).ts || 0) - (rec(b.c.id).ts || 0));

    let html = open.map(({ c, n }) => card(c, n)).join('');
    if (fin.length) {
      if (open.length) html += `<li class="done-sep">— تم الانتهاء (${fin.length}) —</li>`;
      html += fin.map(({ c, n }) => card(c, n)).join('');
    }
    els.contacts.innerHTML = html;
    els.noMatch.hidden = !(list.length && !indexed.length);
  }

  // ---------- Outcome sheet ----------
  function openSheet(id) {
    const c = data.contacts.find((x) => x.id === id);
    if (!c) return;
    sheetId = id;
    const r = rec(id);
    els.sheetName.textContent = c.name;
    els.sheetPhone.innerHTML = `<a href="${esc(telHref(c.phone))}"${TEL_TARGET}>${esc(c.phone)}</a>
      <button type="button" class="copy" data-copy="${esc(c.phone)}">نسخ</button>`;
    els.note.value = r.note || '';
    els.outcomes.innerHTML = OUTCOME_ORDER.map((k, i) =>
      `<button class="outcome s-${k}${r.status === k ? ' cur' : ''}${i === OUTCOME_ORDER.length - 1 ? ' wide' : ''}" data-outcome="${k}">${STATUSES[k].label}</button>`
    ).join('');
    els.sheet.hidden = false;
  }

  function closeSheets() {
    els.sheet.hidden = true; els.menu.hidden = true; sheetId = null;
  }

  function setOutcome(id, status) {
    const prev = data.records[id] ? { ...data.records[id] } : null;
    const r = { ...rec(id) };
    r.status = status;
    r.note = els.note.value.trim();
    r.calls = (r.calls || 0) + 1;
    r.ts = Date.now();
    data.records[id] = r;
    save(agent, data);
    closeSheets();
    render();
    toast(`تم: ${STATUSES[status].label}`, () => restore(id, prev));
  }

  function saveNoteOnly() {
    const id = sheetId;
    const r = { ...rec(id), note: els.note.value.trim() };
    data.records[id] = r;
    save(agent, data);
    closeSheets();
    render();
    toast('تم حفظ الملاحظة');
  }

  function restore(id, prev) {
    if (prev) data.records[id] = prev; else delete data.records[id];
    save(agent, data);
    render();
  }

  function undo(id) {
    const prev = data.records[id] ? { ...data.records[id] } : null;
    if (!prev) return;
    const r = { ...prev };
    delete r.status; // keep note + attempt count
    data.records[id] = r;
    save(agent, data);
    render();
    toast('أُعيد الرقم إلى القائمة', () => restore(id, prev));
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); }
    catch (_) {
      const ta = Object.assign(document.createElement('textarea'), { value: text });
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (_) {}
      ta.remove();
    }
    toast('تم نسخ الرقم');
  }

  // ---------- Toast ----------
  let toastTimer;
  function toast(msg, onUndo) {
    clearTimeout(toastTimer);
    els.toast.innerHTML = `<span>${esc(msg)}</span>${onUndo ? '<button type="button">تراجع</button>' : ''}`;
    els.toast.hidden = false;
    if (onUndo) els.toast.querySelector('button').onclick = () => { onUndo(); els.toast.hidden = true; };
    toastTimer = setTimeout(() => { els.toast.hidden = true; }, onUndo ? 5000 : 2500);
  }

  // ---------- Import / export / clear ----------
  function pickFile() { closeSheets(); els.file.value = ''; els.file.click(); }

  els.file.addEventListener('change', async () => {
    const f = els.file.files && els.file.files[0];
    if (!f || !agent) return;
    const other = Object.keys(AGENTS).find((k) => k !== agent && f.name.toLowerCase().includes(k));
    if (other && !confirm(`اسم الملف يبدو أنه لقائمة ${AGENTS[other].title}. هل تريد استيراده إلى ${AGENTS[agent].title}؟`)) return;
    const parsed = parseTxt(await f.text());
    if (!parsed.length) { toast('لم يتم العثور على أرقام في الملف'); return; }
    if (data.contacts.length && !confirm(`سيتم تحديث القائمة بـ ${parsed.length} رقم مع الاحتفاظ بالنتائج السابقة. متابعة؟`)) return;
    const records = {};
    for (const c of parsed) if (data.records[c.id]) records[c.id] = data.records[c.id];
    data = { contacts: parsed, records };
    save(agent, data);
    render();
    toast(`تم استيراد ${parsed.length} رقم`);
  });

  function exportCsv() {
    closeSheets();
    const rows = [['#', 'الاسم', 'الرقم', 'النتيجة', 'المحاولات', 'آخر تحديث', 'ملاحظات']];
    data.contacts.forEach((c, i) => {
      const r = rec(c.id);
      rows.push([i + 1, c.name, '‎' + c.phone, (STATUSES[r.status] || {}).label || '', r.calls || 0,
        r.ts ? new Date(r.ts).toLocaleString('ar-EG') : '', r.note || '']);
    });
    const csv = '﻿' + rows.map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${AGENTS[agent].title}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function clearList() {
    closeSheets();
    if (!confirm(`حذف قائمة ${AGENTS[agent].title} وكل النتائج من هذا الجهاز؟`)) return;
    localStorage.removeItem(key(agent));
    data = empty();
    render();
    toast('تم حذف القائمة');
  }

  // ---------- Events ----------
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-copy],[data-call],[data-open],[data-undo],[data-filter],[data-outcome],[data-close],[data-action]');
    if (!t) return;
    const d = t.dataset;
    if (d.copy) { copyText(d.copy); return; }
    if (d.call) {
      // Let the tel: link open the dialer, then show the outcome sheet waiting for the user's return.
      const id = d.call;
      setTimeout(() => openSheet(id), 400);
    } else if (d.open) openSheet(d.open);
    else if (d.undo) undo(d.undo);
    else if (d.filter) { filter = d.filter; render(); }
    else if (d.outcome && sheetId) setOutcome(sheetId, d.outcome);
    else if ('close' in d) closeSheets();
    else if (d.action === 'import') pickFile();
    else if (d.action === 'export') exportCsv();
    else if (d.action === 'clear') clearList();
    else if (d.action === 'lock') lockList();
  });

  els.saveNote.addEventListener('click', () => sheetId && saveNoteOnly());
  $('#menu-btn').addEventListener('click', () => { els.menu.hidden = false; });
  els.search.addEventListener('input', () => { query = els.search.value; render(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheets(); });
  window.addEventListener('hashchange', route);
  // Keep tabs/devices in sync if the same list is open twice.
  window.addEventListener('storage', (e) => { if (agent && e.key === key(agent)) { data = load(agent); render(); } });

  route();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
