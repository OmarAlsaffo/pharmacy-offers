'use strict';
const $ = (i) => document.getElementById(i), esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const latin = (s) => String(s).replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 0x6f0);
const norm = (s) => latin(s ?? '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, del: (k) => { try { localStorage.removeItem(k); } catch {} } };
const F = ['n', 'p', 'b', 'x', 't'], sheet = $('sheet'), dlg = $('dlg');
let code = store.get('code') || '', data = null, last = '', ed = null, sort = store.get('sort') || 'az', busy = 0, seq = 0, timer;

const MSG = { bad_code: 'الرمز غلط أو ملغي', full: 'وصلت للحد الأعلى من العروض. احذف القديم', not_found: 'هذا العرض انحذف', not_owner: 'ما عندك صلاحية' };
async function rpc(fn, args = {}) {
  let r, j;
  const used = code;
  try {
    r = await fetch(`${CONFIG.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: CONFIG.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ code, ...args }) });
    const t = await r.text(); j = t ? JSON.parse(t) : null;
  } catch { throw new Error('ماكو اتصال. تأكد من النت وجرب مرة ثانية'); }
  if (!r.ok) {
    if (j?.message === 'bad_code' && used === code) logout();
    throw new Error(MSG[j?.message] || 'ما تمت العملية. جرب مرة ثانية');
  }
  return j;
}
function toast(m) { clearTimeout(timer); $('toast').firstElementChild.textContent = m; $('toast').classList.add('on'); timer = setTimeout(() => $('toast').classList.remove('on'), 3000); }
function logout() {
  code = ''; data = null; last = ''; seq++; store.del('code'); store.del('board');
  sheet.close(); dlg.close(); dlg.textContent = $('tl').textContent = $('ml').textContent = $('name').textContent = $('names').textContent = ''; $('q').value = '';
  $('app').hidden = true; $('login').hidden = false;
}
function show(d) { data = d; $('login').hidden = true; $('app').hidden = false; draw(); }
async function load() {
  const n = ++seq, d = await rpc('board');
  if (n !== seq || busy) return; // جواب قديم أو اكو حفظ ماشي
  const s = JSON.stringify(d);
  if (s !== last) { last = s; store.set('board', s); show(d); }
}
// يبين التغيير فوراً، ويرجع مثل ما كان إذا فشل الحفظ
async function change(next, fn, args, done) {
  const before = data.offers, me = code;
  data.offers = next; draw(); busy++; seq++;
  let ok = true;
  try { await rpc(fn, args); toast(done); } catch (e) { ok = false; if (data && me === code) { data.offers = before; draw(); } toast(e.message); }
  busy--; last = '';
  if (code && me === code) load().catch(() => {});
  return ok;
}

const hit = (o, w) => { const h = norm(`${o.n} ${o.b} ${o.t}`); return w.every((x) => h.includes(x)); };
const price = (o) => (typeof o.p === 'number' ? `${o.p.toLocaleString('en-US')} <small>د.ع</small>` : '');
const tag = (o) => (o.b ? `<span class="tag"><bdi>${esc(o.b)}</bdi></span>` : '');
const info = (o) => [o.x && `إكسباير <bdi>${esc(o.x)}</bdi>`, o.t && esc(o.t)].filter(Boolean).join(' · ');
const row = (o) => `<li><button class="row" data-ed="${esc(o.id)}" aria-label="تعديل ${esc(o.n)}"><b><bdi>${esc(o.n)}</bdi></b><span class="p">${price(o)}</span><span class="m">${info(o)}</span>${tag(o)}</button></li>`;
const none = (h) => `<div class="none">${h}</div>`;
const az = new Intl.Collator(['en', 'ar'], { sensitivity: 'base', numeric: true }).compare, cost = (o) => o.p ?? Infinity;
// نفس الدواء من أكثر من صيدلية يطلع بكارت واحد، والأرخص أول
function byDrug(offers) {
  const m = new Map();
  offers.forEach((o, i) => { const k = norm(o.n).replace(/[\s\-_.]+/g, ''); if (!m.has(k)) m.set(k, { name: o.n, at: i, list: [] }); m.get(k).list.push(o); });
  const g = [...m.values()];
  for (const d of g) d.list.sort((a, b) => cost(a) - cost(b) || 0);
  return g.sort((a, b) => (sort === 'new' ? a.at - b.at : (sort === 'price' && cost(a.list[0]) - cost(b.list[0])) || az(a.name, b.name)));
}
function draw() {
  const names = new Map(data.shops.map((s) => [s.id, s.name])), q = $('q').value.trim(), w = norm(q).split(/\s+/);
  const found = data.offers.filter((o) => hit(o, w)), drugs = byDrug(found), mine = found.filter((o) => o.shop === data.me).sort((a, b) => az(a.n, b.n));
  $('name').textContent = names.get(data.me) || ''; $('friends').hidden = !data.owner;
  $('tc').textContent = drugs.length || ''; $('mc').textContent = mine.length || '';
  $('sort').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.sort === sort));
  $('names').innerHTML = [...new Set(data.offers.map((o) => o.n))].map((n) => `<option value="${esc(n)}">`).join('');
  $('tl').innerHTML = drugs.length ? `<ul class="drugs">${drugs.map((d) => `<li class="drug"><h3><bdi>${esc(d.name)}</bdi></h3>${d.list.map((o) => `<div class="offer"><span class="from${o.shop === data.me ? ' me' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-shop"/></svg>${esc(names.get(o.shop))}</span><span class="p">${price(o)}</span><span class="m">${info(o)}</span>${tag(o)}</div>`).join('')}</li>`).join('')}</ul>`
    : none(q ? 'ماكو دواء بهذا الاسم' : '<p>ماكو عروض بعد</p><button class="go" data-add>إضافة أول عرض</button>');
  $('ml').innerHTML = mine.length ? `<ul class="list">${mine.map(row).join('')}</ul>` : none(q ? 'ماكو عرض عندك بهذا الاسم' : '<p>بعدك ما ضفت عروض</p><button class="go" data-add>إضافة أول عرض</button>');
}
function edit(o) {
  ed = o?.id || null;
  for (const k of F) $(k).value = o?.[k] ?? '';
  $('st').textContent = ed ? 'تعديل العرض' : 'عرض جديد'; $('ab').textContent = ed ? 'حفظ' : 'إضافة'; $('del').hidden = !ed; sheet.querySelector('.err').textContent = '';
  sheet.showModal(); if (!ed) $('n').focus();
}
function tab(t) { document.body.dataset.tab = t; document.querySelectorAll('nav [data-tab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === t)); scrollTo(0, 0); }

// نافذة عامة بزر واحد
function ask(title, html, label, fn, bad) {
  dlg.innerHTML = `<form><h2>${esc(title)}</h2>${html}<p class="err" role="alert"></p><div class="acts">${label ? `<button class="go">${label}</button>` : ''}<button type="button" data-close>${bad ? 'رجوع' : 'إغلاق'}</button></div></form>`;
  dlg.firstElementChild.onsubmit = async (e) => {
    e.preventDefault(); const b = e.target.querySelector('.go'), err = e.target.querySelector('.err'); if (!b) return;
    b.disabled = true; err.textContent = '';
    try { await fn(e.target); } catch (x) { err.textContent = x.message; toast(x.message); } b.disabled = false;
  };
  if (!dlg.open) dlg.showModal();
}
function friends() {
  const list = data.shops.filter((s) => s.id !== data.me);
  ask('الأصدقاء', `<div>${list.map((s) => `<div class="person"><b>${esc(s.name)}</b><button type="button" data-reset="${esc(s.id)}">رمز جديد</button><button type="button" class="bad" data-rm="${esc(s.id)}">إلغاء</button></div>`).join('') || '<p class="mute">كل صديق تضيفه يطلعله رمز خاص بيه.</p>'}</div><label>اسم صيدلية صديقك<input name="name" required maxlength="60" autocomplete="off"></label>`, 'إضافة وإنشاء رمز',
    async (f) => { const name = f.elements.name.value.trim(); if (!name) return; const c = await rpc('add_friend', { name }); showCode(name, c); load().catch(() => {}); });
}
function showCode(name, c) { ask('رمز ' + name, `<p class="mute">انسخه هسه ودزه لصديقك ويا الرابط، لأن ما يطلع مرة ثانية.</p><div class="codebox"><b>${esc(c)}</b><button type="button" class="go" data-copy="${esc(c)}">نسخ الرمز</button></div>`); }

$('lf').onsubmit = async (e) => {
  e.preventDefault(); const b = e.target.querySelector('.go'), err = e.target.querySelector('.err'); b.disabled = true; err.textContent = ''; code = $('code').value.trim();
  try { await load(); store.set('code', code); $('code').value = ''; } catch (x) { err.textContent = x.message; } b.disabled = false;
};
$('add').onsubmit = (e) => {
  e.preventDefault();
  const n = $('n').value.trim(), raw = latin($('p').value).replace(/[,٬\s]/g, ''), err = sheet.querySelector('.err'); if (!n) return;
  if (raw && (!/^\d+$/.test(raw) || Number(raw) > 2e9)) { err.textContent = 'السعر لازم يكون رقم'; $('p').focus(); return; }
  const id = ed, v = { n, p: raw ? Number(raw) : null, b: $('b').value.trim(), x: $('x').value.trim(), t: $('t').value.trim() };
  sheet.close(); tab('mine');
  change(id ? data.offers.map((o) => (o.id === id ? { ...o, ...v } : o)) : [{ id: 'new', shop: data.me, ...v }, ...data.offers], 'save_offer', { id, ...v }, id ? 'انحفظ التعديل' : 'انضاف العرض')
    .then((ok) => { if (!ok && code && !sheet.open && !dlg.open) edit({ id, ...v }); }); // ما يضيع اللي كتبته
};
$('del').onclick = () => {
  const o = data.offers.find((x) => x.id === ed); sheet.close(); if (!o) return;
  ask('حذف ' + o.n + '؟', '<p class="mute">ينحذف العرض نهائياً.</p>', 'حذف', () => { dlg.close(); change(data.offers.filter((x) => x.id !== o.id), 'delete_offer', { id: o.id }, 'انحذف العرض'); }, true);
};
let frame; $('q').oninput = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => data && draw()); };
$('friends').onclick = friends;
$('acct').onclick = () => ask('حسابي', `<label>اسم صيدليتك<input name="name" required maxlength="60" value="${esc(data.shops.find((s) => s.id === data.me)?.name)}"></label><button type="button" class="bad" data-out>خروج من هذا الجهاز</button>`, 'حفظ الاسم',
  async (f) => { const name = f.elements.name.value.trim(); if (!name) return; await rpc('rename_me', { name }); dlg.close(); toast('تغير الاسم'); await load(); });
document.addEventListener('click', (e) => {
  if (e.target === sheet || e.target === dlg) { const r = e.target.getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right || e.clientY > r.bottom) e.target.close(); return; }
  const b = e.target.closest('button'), d = b?.dataset; if (!d) return;
  const shop = (id) => data.shops.find((s) => s.id === id);
  if (d.tab) tab(d.tab);
  if ('add' in d) edit();
  if ('friends' in d) friends();
  if ('close' in d) b.closest('dialog').close();
  if (d.sort) { sort = d.sort; store.set('sort', sort); draw(); }
  if (d.ed && d.ed !== 'new') { const o = data.offers.find((x) => x.id === d.ed); if (o) edit(o); }
  if (d.reset) { const s = shop(d.reset); if (s) ask('رمز جديد إلى ' + s.name, '<p class="mute">الرمز القديم يتوقف مباشرة.</p>', 'إنشاء رمز جديد', async () => showCode(s.name, await rpc('reset_code', { id: s.id })), true); }
  if (d.rm) { const s = shop(d.rm); if (s) ask(`إلغاء ${s.name}؟`, '<p class="mute">رمزه يتوقف وعروضه تنحذف نهائياً.</p>', 'إلغاء الصديق', async () => { await rpc('remove_friend', { id: s.id }); await load(); friends(); }, true); }
  if (d.copy) navigator.clipboard.writeText(d.copy).then(() => toast('انتسخ الرمز'), () => toast('ما انتسخ. حدد الرمز وانسخه بيدك'));
  if ('out' in d) ask('خروج؟', '<p class="mute">تحتاج رمزك حتى ترجع تدخل.</p>', 'خروج', () => logout(), true);
});
const refresh = () => { if (code && data && !busy && !document.hidden) load().catch(() => {}); };
setInterval(refresh, 20000); document.addEventListener('visibilitychange', refresh);
if (code) {
  try { const s = store.get('board'); if (s) { show(JSON.parse(s)); last = s; } } catch { store.del('board'); }
  load().catch((e) => { if (data) toast(e.message); else { $('login').hidden = false; if (code) $('code').value = code; $('lf').querySelector('.err').textContent = e.message; } });
} else $('login').hidden = false;
