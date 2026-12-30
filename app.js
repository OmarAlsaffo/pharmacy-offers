'use strict';
const $ = (i) => document.getElementById(i), esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const latin = (s) => String(s).replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 0x6f0);
const norm = (s) => latin(s ?? '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const F = ['n', 'p', 'b', 'x', 't'];
let code = localStorage.getItem('code') || '', data = null, ed = null, timer, last = '';

const MSG = { bad_code: 'الرمز غلط أو ملغي', full: 'وصلت للحد الأعلى من العروض. احذف القديم', not_found: 'هذا العرض انحذف', not_owner: 'ما عندك صلاحية' };
async function rpc(fn, args = {}) {
  let r, j;
  try {
    r = await fetch(`${CONFIG.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: CONFIG.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ code, ...args }) });
    const t = await r.text(); j = t ? JSON.parse(t) : null;
  } catch { throw new Error('ماكو اتصال. تأكد من النت وجرب مرة ثانية'); }
  if (!r.ok) {
    if (j?.message === 'bad_code') logout();
    throw new Error(MSG[j?.message] || 'ما تمت العملية. جرب مرة ثانية');
  }
  return j;
}
function toast(m) { clearTimeout(timer); $('toast').firstElementChild.textContent = m; $('toast').hidden = false; timer = setTimeout(() => { $('toast').hidden = true; }, 3500); }
async function run(fn, form) {
  const b = form?.querySelector('.go'); if (b) b.disabled = true;
  try { await fn(); return true; } catch (e) { toast(e.message); return false; } finally { if (b) b.disabled = false; }
}
function logout() { code = ''; data = null; last = ''; localStorage.removeItem('code'); edit(); $('new').hidden = true; $('new').textContent = ''; $('tl').textContent = $('ml').textContent = $('fl').textContent = ''; $('app').hidden = true; $('login').hidden = false; }
async function load() {
  const used = code, d = await rpc('board');
  if (used !== code) return;
  const s = JSON.stringify(d);
  $('login').hidden = true; $('app').hidden = false;
  if (s !== last) { last = s; data = d; draw(); }
}

const hit = (o) => { const h = norm([o.n, o.b, o.t].join(' ')); return norm($('q').value).trim().split(/\s+/).every((w) => h.includes(w)); };
const card = (o, own) => `<li><b><bdi>${esc(o.n)}</bdi></b><span class="p">${typeof o.p === 'number' ? o.p.toLocaleString('en-US') + ' د.ع' : ''}</span>
<span class="m">${[o.x && `إكسباير <bdi>${esc(o.x)}</bdi>`, o.t && esc(o.t)].filter(Boolean).join(' · ')}</span>${o.b ? `<span class="tag"><bdi>${esc(o.b)}</bdi></span>` : ''}
${own ? `<span class="a"><button data-ed="${esc(o.id)}">تعديل</button><button data-del="${esc(o.id)}">حذف</button></span>` : ''}</li>`;
function draw() {
  if (!data) return;
  const mine = data.shops.find((s) => s.id === data.me), others = data.shops.filter((s) => s.id !== data.me), q = $('q').value.trim();
  const list = (id) => data.offers.filter((o) => o.shop === id && hit(o));
  $('ren').textContent = mine.name + ' · تغيير الاسم';
  $('tt').textContent = others.length === 1 ? 'عروض ' + others[0].name : 'عروض أصدقائي';
  const mm = list(data.me), g = others.map((s) => [s, list(s.id)]).filter(([, l]) => l.length);
  $('ml').innerHTML = mm.length ? `<ul>${mm.map((o) => card(o, true)).join('')}</ul>` : `<p class="none">${q ? 'ماكو عرض عندك بهذا الاسم' : 'بعدك ما ضفت عروض. اكتب أول دواء فوق.'}</p>`;
  $('tl').innerHTML = g.length ? g.map(([s, l]) => `${others.length > 1 ? `<p class="shop">${esc(s.name)}</p>` : ''}<ul>${l.map((o) => card(o)).join('')}</ul>`).join('')
    : `<p class="none">${q ? 'ماكو عرض عندهم بهذا الاسم' : 'ماكو عروض بعد. أول ما يضيف صديقك تطلع هنا وحدها.'}</p>`;
  $('fr').hidden = !data.owner;
  $('fl').innerHTML = data.owner ? others.map((s) => `<li><b>${esc(s.name)}</b><span class="a"><button data-reset="${esc(s.id)}">رمز جديد</button><button data-rm="${esc(s.id)}">إلغاء</button></span></li>`).join('') : '';
}
function edit(o) { ed = o?.id || null; for (const k of F) $(k).value = o?.[k] ?? ''; $('ab').textContent = ed ? 'حفظ التعديل' : 'إضافة العرض'; $('ac').hidden = !ed; if (ed) $('n').focus(); }
function showCode(name, c) {
  $('new').innerHTML = `رمز ${esc(name)}، انسخه هسه لأن ما يطلع مرة ثانية:<b>${esc(c)}</b><button data-copy="${esc(c)}">نسخ الرمز</button>`;
  $('new').hidden = false; $('new').scrollIntoView({ block: 'center' });
}
$('lf').onsubmit = async (e) => { e.preventDefault(); code = $('code').value.trim(); if (await run(load, e.target)) { localStorage.setItem('code', code); $('code').value = ''; } };
$('q').oninput = draw;
$('ac').onclick = () => edit();
$('out').onclick = () => { if (confirm('تطلع من هذا الجهاز؟ تحتاج رمزك حتى ترجع تدخل.')) logout(); };
$('ren').onclick = () => { const cur = data.shops.find((s) => s.id === data.me).name, name = prompt('اسم صيدليتك', cur)?.trim().slice(0, 60); if (name && name !== cur) run(async () => { await rpc('rename_me', { name }); await load(); }); };
$('add').onsubmit = async (e) => {
  e.preventDefault();
  const n = $('n').value.trim(), raw = latin($('p').value).replace(/[,٬\s]/g, ''), id = ed; if (!n) return;
  if (raw && (!/^\d+$/.test(raw) || Number(raw) > 2e9)) { toast('السعر لازم يكون رقم'); $('p').focus(); return; }
  if (await run(async () => { await rpc('save_offer', { id, n, p: raw ? Number(raw) : null, b: $('b').value.trim(), x: $('x').value.trim(), t: $('t').value.trim() }); edit(); await load(); }, e.target)) { toast(id ? 'انحفظ التعديل' : 'انضاف العرض'); $('n').focus(); }
};
$('ff').onsubmit = async (e) => { e.preventDefault(); const name = $('fn').value.trim(); if (name) run(async () => { const c = await rpc('add_friend', { name }); $('fn').value = ''; showCode(name, c); await load(); }, e.target); };
document.addEventListener('click', async (e) => {
  const d = e.target.closest('button')?.dataset; if (!d) return;
  const shop = (id) => data.shops.find((s) => s.id === id);
  if (d.tab) { document.body.dataset.tab = d.tab; $('tabs').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === d.tab)); }
  if (d.ed) edit(data.offers.find((o) => o.id === d.ed));
  if (d.del) { const o = data.offers.find((x) => x.id === d.del); if (o && confirm('حذف ' + o.n + '؟')) run(async () => { await rpc('delete_offer', { id: o.id }); if (ed === o.id) edit(); await load(); }); }
  if (d.reset && confirm(`رمز جديد إلى ${shop(d.reset).name}؟ الرمز القديم يتوقف.`)) { const name = shop(d.reset).name; run(async () => showCode(name, await rpc('reset_code', { id: d.reset }))); }
  if (d.rm && confirm(`إلغاء ${shop(d.rm).name}؟ رمزه يتوقف وعروضه تنحذف نهائياً.`)) run(async () => { await rpc('remove_friend', { id: d.rm }); await load(); });
  if (d.copy) navigator.clipboard.writeText(d.copy).then(() => toast('انتسخ الرمز'), () => toast('ما انتسخ. حدد الرمز وانسخه بيدك'));
});
const refresh = () => { if (code && data && !document.hidden) load().catch(() => {}); };
setInterval(refresh, 20000); document.addEventListener('visibilitychange', refresh);
if (code) load().catch((e) => { toast(e.message); if (code) { $('login').hidden = false; $('code').value = code; } }); else $('login').hidden = false;
