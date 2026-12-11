// Set Defteri — arayüz. Kütüphane yok; ekranlar düz JavaScript ile çiziliyor.
'use strict';

const $app = document.getElementById('app');
const store = {
  get token() { return localStorage.getItem('sd_token'); },
  set token(v) { v ? localStorage.setItem('sd_token', v) : localStorage.removeItem('sd_token'); },
  get user() { return localStorage.getItem('sd_user') || ''; },
  set user(v) { v ? localStorage.setItem('sd_user', v) : localStorage.removeItem('sd_user'); },
  get day() { return Number(localStorage.getItem('sd_day')) || null; },
  set day(v) { localStorage.setItem('sd_day', String(v)); },
  get theme() { return localStorage.getItem('sd_theme') || 'system'; },
  set theme(v) { localStorage.setItem('sd_theme', v); applyTheme(); },
};

// ------------------------------------------------------------ yardımcılar

function applyTheme() {
  const t = store.theme;
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#15161A' : '#ECE7DE';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
const roman = (i) => ROMAN[i] || String(i + 1);
const fmtW = (w) => (w === 0 ? 'vücut' : String(+w.toFixed(2)).replace('.', ','));
const setStr = (s) => `${fmtW(s.weight)}\u00A0×\u00A0${s.reps}`;
const num = (n) => Math.round(n).toLocaleString('tr-TR');

// "60 × 8 · 8 · 7" — aynı kiloyla yapılan setleri tek kiloyla yazar.
function setsStr(sets) {
  if (!sets || !sets.length) return '—';
  const parts = [];
  let prev = null;
  for (const s of sets) {
    parts.push(s.weight === prev ? String(s.reps) : setStr(s));
    prev = s.weight;
  }
  return parts.join('\u00A0· ');
}
function parseISO(iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); }
function longDate(iso) {
  const d = parseISO(iso);
  const wd = d.toLocaleDateString('tr-TR', { weekday: 'long' });
  return `${wd} · ${d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}`;
}
const shortDate = (iso) => parseISO(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }).replace('.', '');
const fullDate = (iso) => parseISO(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });

const ICON = {
  cal: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="4" y="5" width="16" height="15"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  chart: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/></svg>',
  list: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 4h12v16H6zM9 9h6M9 13h6M9 17h3"/></svg>',
  arrow: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  back: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  up: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

function toast(msg) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1800);
}

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(store.token ? { Authorization: 'Bearer ' + store.token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && store.token) {
    store.token = null;
    location.hash = '#/giris';
    throw new Error('Oturum düştü.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = data.detail;
    throw new Error(typeof d === 'string' ? d : 'Bir şey ters gitti, tekrar dene.');
  }
  return data;
}

function tabs(active) {
  const t = (href, key, icon, label) =>
    `<a href="${href}" ${active === key ? 'aria-current="page"' : ''}>${icon}${label}</a>`;
  return `<nav class="tabs" aria-label="Ana menü">${t('#/bugun', 'bugun', ICON.cal, 'Bugün')}${t('#/gecmis', 'gecmis', ICON.chart, 'Geçmiş')}${t('#/program', 'program', ICON.list, 'Program')}</nav>`;
}
function page(html, active) {
  $app.innerHTML = `<main>${html}</main>${active ? tabs(active) : ''}`;
  window.scrollTo(0, 0);
}
function showError(e) {
  page(`<div class="empty"><p>${esc(e.message || e)}</p><button class="ghost" onclick="render()">Tekrar dene</button></div>`, 'bugun');
}

// ------------------------------------------------------------ giriş / kayıt

function loginScreen(mode = 'login') {
  const isLogin = mode === 'login';
  page(`
    <header class="head" style="padding-top:64px">
      <p class="kicker"><span>Set Defteri</span></p>
      <h1>${isLogin ? 'Tekrar hoş geldin' : 'Defterini aç'}</h1>
      <p class="lede">Kaldırdığını yaz, bir dahakine hatırla.</p>
    </header>
    <div class="double"></div>
    <form class="form" id="auth" style="padding-top:22px">
      <div class="field"><label for="u">Kullanıcı adı</label>
        <input id="u" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required></div>
      <div class="field"><label for="p">Şifre</label>
        <input id="p" name="password" type="password" autocomplete="${isLogin ? 'current-password' : 'new-password'}" required minlength="6"></div>
      <p class="err" id="err" role="alert"></p>
      <button class="cta center" type="submit">${isLogin ? 'Giriş yap' : 'Hesap oluştur'}</button>
      <button class="textbtn" type="button" id="switch">${isLogin ? 'Hesabın yok mu? Kayıt ol' : 'Zaten hesabın var mı? Giriş yap'}</button>
    </form>`);
  document.getElementById('switch').onclick = () => loginScreen(isLogin ? 'register' : 'login');
  document.getElementById('auth').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    try {
      const r = await api(isLogin ? '/auth/login' : '/auth/register', {
        method: 'POST', body: { username: f.get('username'), password: f.get('password') },
      });
      store.token = r.token;
      store.user = r.username;
      location.hash = isLogin ? '#/bugun' : '#/program';
    } catch (e) {
      document.getElementById('err').textContent = e.message;
    }
  };
}

// ------------------------------------------------------------ bugün

function isDone(it) { return it.today.length >= it.target_sets; }

async function todayScreen() {
  const days = await api('/days');
  if (!days.length) {
    page(`
      <header class="head"><p class="kicker"><span>Bugün</span></p><h1>Programın boş</h1>
        <p class="lede">Önce günlerini ve hareketlerini yaz.</p></header>
      <div class="double"></div>
      <div class="empty"><p>Örneğin “İtme günü” ekle, içine bench press, omuz press koy. Sonra burada her hareketin geçen seferki kilosu görünecek.</p>
        <a class="cta" href="#/program"><span>Programı yaz</span>${ICON.arrow}</a></div>`, 'bugun');
    return;
  }
  let dayId = store.day;
  if (!days.some((d) => d.id === dayId)) { dayId = days[0].id; store.day = dayId; }
  const t = await api(`/days/${dayId}/today`);
  const totalSets = t.items.reduce((a, it) => a + it.target_sets, 0);
  const done = t.items.filter(isDone).length;
  const started = t.items.some((it) => it.today.length);
  const next = t.items.find((it) => !isDone(it));
  const lede = !t.items.length ? 'Bu güne henüz hareket eklemedin.'
    : `${t.items.length} hareket, ${totalSets} set. ${!started ? 'Henüz başlamadın.' : done === 0 ? 'Başladın.' : done === t.items.length ? 'Hepsi bitti.' : `${done} tanesi bitti.`}`;

  page(`
    <div class="days" role="group" aria-label="Program günü">${days.map((d) =>
      `<button class="chip" data-day="${d.id}" aria-pressed="${d.id === dayId}">${esc(d.name)}</button>`).join('')}</div>
    <header class="head" style="padding-top:18px">
      <p class="kicker"><span>${esc(longDate(t.date))}</span><span class="mono">${esc(store.user)}</span></p>
      <h1>${esc(t.name)}</h1>
      <p class="lede">${esc(lede)}</p>
    </header>
    <div class="double"></div>
    ${t.items.length ? `
    <div class="cols c-today"><span>No</span><span>Hareket</span><span class="right">Geçen sefer</span></div>
    <div class="ledger">${t.items.map((it, i) => `
      <a class="rowlink" href="#/set/${t.id}/${it.day_exercise_id}">
        <span class="roman ${isDone(it) ? 'on' : ''}">${roman(i)}</span>
        <span><span class="name ${isDone(it) ? 'done' : ''}">${esc(it.name)}</span>
          <span class="sub">${it.target_sets} set · ${esc(it.target_reps)} tekrar${it.today.length ? ` · bugün ${it.today.length} set` : ''}</span></span>
        <span class="lastcol">${esc(it.last ? setsStr(it.last.sets) : 'ilk kez')}</span>
      </a>`).join('')}</div>
    <div class="cta-wrap">${next
      ? `<a class="cta" href="#/set/${t.id}/${next.day_exercise_id}"><span><small>${started ? 'Sıradaki' : 'Başla'}</small>${esc(next.name)}</span>${ICON.arrow}</a>`
      : `<p class="lede" style="text-align:center">Bugünlük bu kadar. Eline sağlık.</p>`}</div>`
    : `<div class="empty"><a class="cta" href="#/program"><span>Hareket ekle</span>${ICON.arrow}</a></div>`}
  `, 'bugun');
  $app.querySelectorAll('[data-day]').forEach((b) => (b.onclick = () => { store.day = Number(b.dataset.day); todayScreen().catch(showError); }));
}

// ------------------------------------------------------------ set kaydı

const rest = { end: 0, timer: null, seconds: 90 };

function restText() {
  const left = Math.max(0, Math.round((rest.end - Date.now()) / 1000));
  if (!rest.end) return 'başlamadı';
  if (left === 0) return 'hazırsın';
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} kaldı`;
}
function tickRest() {
  clearInterval(rest.timer);
  rest.timer = setInterval(() => {
    const el = document.getElementById('rest');
    if (el) el.textContent = restText();
    if (rest.end && Date.now() >= rest.end) {
      clearInterval(rest.timer);
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    }
  }, 500);
}

function firstNumber(s, fallback) { const m = String(s).match(/\d+/); return m ? Number(m[0]) : fallback; }

async function setScreen(dayId, deId, keep) {
  const t = await api(`/days/${dayId}/today`);
  const idx = t.items.findIndex((it) => it.day_exercise_id === deId);
  if (idx < 0) { location.hash = '#/bugun'; return; }
  const it = t.items[idx];
  const last = it.last ? it.last.sets : [];
  const cur = it.today.length;

  // Kutulara ne yazalım? Önce geçen seferin aynı seti, yoksa bugünkü son set.
  let w, r;
  if (keep) ({ w, r } = keep);
  if (last[cur]) { w = last[cur].weight; r = last[cur].reps; }
  else if (!keep) {
    const ref = it.today[cur - 1] || last[last.length - 1];
    w = ref ? ref.weight : 0;
    r = ref ? ref.reps : firstNumber(it.target_reps, 8);
  }

  const rows = Math.max(it.target_sets, last.length, cur + 1);
  const prev = t.items[idx - 1], nxt = t.items[idx + 1];

  page(`
    <div class="topbar">
      <a class="back" href="#/bugun">${ICON.back}Bugün</a>
      <span style="display:flex;align-items:center">
        <a class="iconbtn" ${prev ? `href="#/set/${dayId}/${prev.day_exercise_id}"` : 'aria-disabled="true" style="opacity:.3"'} aria-label="Önceki hareket">${ICON.back}</a>
        <span class="mono" style="font-size:12px;color:var(--muted)">${roman(idx)} / ${roman(t.items.length - 1)}</span>
        <a class="iconbtn" ${nxt ? `href="#/set/${dayId}/${nxt.day_exercise_id}"` : 'aria-disabled="true" style="opacity:.3"'} aria-label="Sonraki hareket">${ICON.next}</a>
      </span>
    </div>
    <header class="head tight">
      <h1 class="sm">${esc(it.name)}</h1>
      <p class="kicker" style="text-transform:none;letter-spacing:0;font-size:13px"><span>${it.target_sets} set · ${esc(it.target_reps)} tekrar${it.last ? ` · geçen: ${esc(fullDate(it.last.date))}` : ''}</span></p>
    </header>
    <div class="double"></div>
    <div class="cols c-set"><span>Set</span><span>Bugün</span><span class="right">Geçen sefer</span></div>
    <div class="ledger">${Array.from({ length: rows }, (_, i) => {
      const d = it.today[i], l = last[i];
      const isCur = i === cur;
      const todayCell = d
        ? `<button class="del today" data-del="${d.id}" data-n="${roman(i)}" aria-label="${roman(i)}. seti sil: ${esc(setStr(d))}">${esc(setStr(d))}</button>`
        : `<span class="today ${isCur ? '' : 'pending'}" ${isCur ? 'id="curcell"' : ''}>${isCur ? esc(setStr({ weight: w, reps: r })) : '—'}</span>`;
      return `<div class="row c-set set-row ${isCur ? 'cur' : ''}"><span class="roman ${isCur ? 'on' : ''}">${roman(i)}</span>${todayCell}<span class="last">${l ? esc(setStr(l)) : '—'}</span></div>`;
    }).join('')}</div>

    <div class="steppers">
      <div class="stepper"><label for="w">Ağırlık · kg</label>
        <input id="w" type="number" inputmode="decimal" step="0.5" min="0" value="${w}">
        <div class="pm"><button data-step="w:-2.5" aria-label="2,5 kg azalt">−</button><button data-step="w:2.5" aria-label="2,5 kg artır">+</button></div></div>
      <div class="stepper"><label for="r">Tekrar</label>
        <input id="r" type="number" inputmode="numeric" step="1" min="1" value="${r}">
        <div class="pm"><button data-step="r:-1" aria-label="Bir tekrar azalt">−</button><button data-step="r:1" aria-label="Bir tekrar artır">+</button></div></div>
    </div>
    <p class="hint" id="hint" aria-live="polite"></p>

    <div class="cta-wrap">
      <div class="restline"><span>Dinlenme</span><button id="restbtn" aria-label="Dinlenmeyi yeniden başlat"><span id="rest">${restText()}</span></button></div>
      <button class="cta center" id="log">${roman(cur)}. seti kaydet</button>
      ${cur >= it.target_sets && nxt ? `<a class="ghost" style="display:flex;align-items:center;justify-content:center;text-decoration:none" href="#/set/${dayId}/${nxt.day_exercise_id}">Sıradaki: ${esc(nxt.name)}</a>` : ''}
    </div>`, 'bugun');

  const $w = document.getElementById('w'), $r = document.getElementById('r');
  const vals = () => ({ w: Math.max(0, Number(String($w.value).replace(',', '.')) || 0), r: Math.max(1, Math.round(Number($r.value) || 1)) });
  const refresh = () => {
    const v = vals();
    const cell = document.getElementById('curcell');
    if (cell) cell.textContent = setStr({ weight: v.w, reps: v.r });
    const l = last[cur];
    let h;
    if (!it.last) h = 'Bu hareketi ilk kez yazıyorsun. Bugün ne kaldırırsan bir dahaki seferin başlangıcı o.';
    else if (!l) h = `Geçen sefer ${last.length} set yapmıştın; bu fazladan bir set.`;
    else if (v.w > l.weight || (v.w === l.weight && v.r > l.reps)) h = `Geçen sefer bu sette ${setStr(l)}. Şu an onu geçiyorsun.`;
    else if (v.w === l.weight && v.r === l.reps) h = `Geçen sefer bu sette de ${setStr(l)} yaptın. Bir tekrar daha?`;
    else h = `Geçen sefer bu sette ${setStr(l)} yapmıştın.`;
    document.getElementById('hint').textContent = h;
  };
  refresh();
  $w.oninput = refresh; $r.oninput = refresh;
  $app.querySelectorAll('[data-step]').forEach((b) => (b.onclick = () => {
    const [k, d] = b.dataset.step.split(':');
    const v = vals();
    if (k === 'w') $w.value = String(Math.max(0, +(v.w + Number(d)).toFixed(2)));
    else $r.value = String(Math.max(1, v.r + Number(d)));
    refresh();
  }));
  document.getElementById('restbtn').onclick = () => { rest.end = Date.now() + rest.seconds * 1000; tickRest(); document.getElementById('rest').textContent = restText(); };
  document.getElementById('log').onclick = async (ev) => {
    ev.target.disabled = true;
    const v = vals();
    try {
      await api('/sets', { method: 'POST', body: { exercise_id: it.exercise_id, weight: v.w, reps: v.r, day_id: dayId } });
      rest.end = Date.now() + rest.seconds * 1000; tickRest();
      toast(`${roman(cur)}. set kaydedildi`);
      await setScreen(dayId, deId, v);
    } catch (e) { toast(e.message); ev.target.disabled = false; }
  };
  $app.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    if (!confirm(`${b.dataset.n}. set (${b.textContent}) silinsin mi?`)) return;
    try { await api(`/sets/${b.dataset.del}`, { method: 'DELETE' }); await setScreen(dayId, deId, vals()); }
    catch (e) { toast(e.message); }
  }));
  if (rest.end) tickRest();
}

// ------------------------------------------------------------ geçmiş

async function historyList() {
  const rows = await api('/history');
  page(`
    <header class="head"><p class="kicker"><span>Geçmiş</span></p><h1>Hareketlerin</h1>
      <p class="lede">${rows.length ? 'En son çalıştığın en üstte.' : 'Henüz kayıt yok.'}</p></header>
    <div class="double"></div>
    ${rows.length ? `<div class="ledger">${rows.map((r) => `
      <a class="rowlink" style="grid-template-columns:1fr auto" href="#/gecmis/${r.exercise_id}">
        <span><span class="name">${esc(r.name)}</span><span class="sub">${esc(r.muscle)} · ${r.set_count} set</span></span>
        <span class="lastcol">${esc(shortDate(r.last_date))}</span></a>`).join('')}</div>`
      : `<div class="empty"><p>Bir set kaydettiğinde burada hareket hareket görünür.</p></div>`}
  `, 'gecmis');
}

async function historyDetail(exId) {
  const h = await api(`/exercises/${exId}/history?limit=30`);
  const recent = h.sessions.slice(0, 8).reverse();
  const byReps = recent.length && recent.every((s) => s.top.weight === 0);
  const val = (s) => (byReps ? s.top.reps : s.top.weight);
  const vals = recent.map(val);
  const max = Math.max(...vals, 1), min = Math.min(...vals, 0) * 0.8;
  const diff = recent.length > 1 ? vals[vals.length - 1] - vals[0] : 0;
  const diffStr = recent.length > 1 ? `${diff >= 0 ? '+' : '−'}${fmtW(Math.abs(diff)).replace('vücut', '0')}${byReps ? ' tekrar' : ' kg'}` : '';
  const cols = `grid-template-columns:repeat(${Math.max(recent.length, 1)},minmax(0,1fr))`;
  page(`
    <div class="topbar"><a class="back" href="#/gecmis">${ICON.back}Geçmiş</a></div>
    <header class="head tight">
      <p class="kicker"><span>${esc(h.muscle)} · ${h.sessions.length} antrenman</span></p>
      <h1>${esc(h.name)}</h1>
      <p class="lede">${h.best ? `En iyi set ${esc(setStr(h.best))} — ${esc(fullDate(h.best.date))}.` : 'Henüz kayıt yok.'}</p>
    </header>
    <div class="double"></div>
    ${recent.length ? `
    <p class="cols" style="display:flex;justify-content:space-between;margin:0;padding-top:16px"><span>${byReps ? 'En çok tekrar' : 'En ağır set · kg'}</span><span>${esc(diffStr)}</span></p>
    <div class="bars" style="${cols}" role="img" aria-label="Son ${recent.length} antrenmanda en ağır set: ${esc(vals.map((v) => fmtW(v)).join(', '))}">
      ${recent.map((s, i) => `<div class="bar ${i === recent.length - 1 ? 'top' : ''}"><span>${esc(byReps ? s.top.reps : fmtW(s.top.weight))}</span><i style="height:${Math.round(16 + ((val(s) - min) / (max - min || 1)) * 104)}px"></i></div>`).join('')}
    </div>
    <div class="barlabels" style="${cols}">${recent.map((s) => `<span>${esc(shortDate(s.date))}</span>`).join('')}</div>
    <div class="cols c-hist" style="padding-top:26px"><span>Tarih</span><span>Setler</span><span class="right">Hacim</span></div>
    <div class="ledger">${h.sessions.map((s) => `
      <div class="row c-hist"><span class="roman">${esc(shortDate(s.date))}</span><span class="mono" style="font-size:13px">${esc(setsStr(s.sets))}</span><span class="mono right" style="font-size:12px;color:var(--muted)">${s.volume ? num(s.volume) : '—'}</span></div>`).join('')}</div>` : ''}
  `, 'gecmis');
}

// ------------------------------------------------------------ program

const ui = { editing: null };

async function programScreen() {
  const days = await api('/days');
  page(`
    <header class="head"><p class="kicker"><span>Program</span></p><h1>Günlerin</h1>
      <p class="lede">Her güne hareketlerini ve hedefini yaz.</p></header>
    <div class="double"></div>
    ${days.map((d) => {
      const ed = ui.editing === d.id;
      return `<section class="day" aria-label="${esc(d.name)}">
        <div class="dayhead">${ed
          ? `<input class="inline-input" id="rename-${d.id}" value="${esc(d.name)}" aria-label="Günün adı" style="flex:1">`
          : `<h2>${esc(d.name)}</h2>`}
          <button class="textbtn" data-edit="${d.id}">${ed ? 'Bitti' : 'Düzenle'}</button></div>
        ${d.exercises.map((e, i) => `
          <div class="pex"><span class="name">${esc(e.name)}</span>
            ${ed ? `<span class="rowtools">
              <button class="iconbtn" data-move="${e.id}:up" aria-label="${esc(e.name)} yukarı" ${i === 0 ? 'disabled' : ''}>${ICON.up}</button>
              <button class="iconbtn" data-move="${e.id}:down" aria-label="${esc(e.name)} aşağı" ${i === d.exercises.length - 1 ? 'disabled' : ''}>${ICON.down}</button>
              <button class="iconbtn" data-remove="${e.id}" aria-label="${esc(e.name)} çıkar">${ICON.x}</button></span>
            <span class="targets">
              <input class="mini" type="number" min="1" max="10" value="${e.target_sets}" data-sets="${e.id}" aria-label="${esc(e.name)} set sayısı"> set
              <input class="mini wide" value="${esc(e.target_reps)}" data-reps="${e.id}" aria-label="${esc(e.name)} tekrar hedefi"> tekrar</span>`
            : `<span class="mono" style="font-size:12px;color:var(--muted)">${e.target_sets} × ${esc(e.target_reps)}</span>`}
          </div>`).join('')}
        <div style="display:flex;gap:10px;flex-wrap:wrap;padding-top:10px">
          <button class="ghost" data-add="${d.id}">Hareket ekle</button>
          ${ed ? `<button class="textbtn" data-delday="${d.id}">Günü sil</button>` : ''}
        </div>
      </section>`;
    }).join('')}
    <form class="form" id="newday" style="padding-top:22px">
      <div class="field"><label for="dn">Yeni gün</label>
        <div style="display:flex;gap:10px"><input id="dn" class="inline-input" style="flex:1" placeholder="Örn. İtme günü, Bacak günü" maxlength="40" required>
        <button class="ghost" type="submit">Ekle</button></div></div>
    </form>
    <div class="footer-note">
      <div class="line"><span>Giriş: <span class="mono">${esc(store.user)}</span></span><button class="textbtn" id="logout">Çıkış yap</button></div>
      <div class="line"><span>Tema</span><span style="display:flex;gap:6px">${[['light', 'Açık'], ['dark', 'Gece'], ['system', 'Sistem']].map(([k, l]) =>
        `<button class="chip" data-theme="${k}" aria-pressed="${store.theme === k}">${l}</button>`).join('')}</span></div>
    </div>
  `, 'program');

  const again = () => programScreen().catch(showError);
  $app.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = async () => {
    const id = Number(b.dataset.edit);
    if (ui.editing === id) {
      const inp = document.getElementById('rename-' + id);
      const name = inp.value.trim();
      if (name) await api(`/days/${id}`, { method: 'PATCH', body: { name } }).catch((e) => toast(e.message));
      ui.editing = null;
    } else ui.editing = id;
    again();
  }));
  $app.querySelectorAll('[data-move]').forEach((b) => (b.onclick = async () => {
    const [id, direction] = b.dataset.move.split(':');
    await api(`/day-exercises/${id}/move`, { method: 'POST', body: { direction } }); again();
  }));
  $app.querySelectorAll('[data-remove]').forEach((b) => (b.onclick = async () => {
    await api(`/day-exercises/${b.dataset.remove}`, { method: 'DELETE' }); again();
  }));
  $app.querySelectorAll('[data-sets]').forEach((inp) => (inp.onchange = () =>
    api(`/day-exercises/${inp.dataset.sets}`, { method: 'PATCH', body: { target_sets: Math.min(10, Math.max(1, Number(inp.value) || 1)) } }).then(() => toast('Kaydedildi')).catch((e) => toast(e.message))));
  $app.querySelectorAll('[data-reps]').forEach((inp) => (inp.onchange = () =>
    api(`/day-exercises/${inp.dataset.reps}`, { method: 'PATCH', body: { target_reps: inp.value } }).then(() => toast('Kaydedildi')).catch((e) => toast(e.message))));
  $app.querySelectorAll('[data-delday]').forEach((b) => (b.onclick = async () => {
    if (!confirm('Bu gün programdan silinsin mi? Kaydettiğin setler geçmişte kalır.')) return;
    await api(`/days/${b.dataset.delday}`, { method: 'DELETE' }); ui.editing = null; again();
  }));
  $app.querySelectorAll('[data-add]').forEach((b) => (b.onclick = () => openPicker(Number(b.dataset.add))));
  $app.querySelectorAll('[data-theme]').forEach((b) => (b.onclick = () => { store.theme = b.dataset.theme; again(); }));
  document.getElementById('logout').onclick = () => { store.token = null; store.user = null; location.hash = '#/giris'; };
  document.getElementById('newday').onsubmit = async (ev) => {
    ev.preventDefault();
    const name = document.getElementById('dn').value.trim();
    if (!name) return;
    const d = await api('/days', { method: 'POST', body: { name } });
    if (!store.day) store.day = d.id;
    again();
  };
}

// Hareket seçici (alttan açılan pencere)
async function openPicker(dayId) {
  const all = await api('/exercises');
  const groups = ['Göğüs', 'Sırt', 'Omuz', 'Bacak', 'Kol', 'Karın'];
  const wrap = document.createElement('div');
  wrap.className = 'sheet-back';
  wrap.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="ptitle">
      <div class="shead"><h2 id="ptitle">Hareket ekle</h2><button class="iconbtn" id="pclose" aria-label="Kapat">${ICON.x}</button></div>
      <div class="search"><input class="inline-input" id="pq" placeholder="Ara: squat, curl…" aria-label="Hareket ara" autocomplete="off"></div>
      <div class="list" id="plist"></div>
    </div>`;
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  wrap.onclick = (e) => { if (e.target === wrap) close(); };
  document.getElementById('pclose').onclick = close;
  const $q = document.getElementById('pq');
  const draw = () => {
    const q = $q.value.trim().toLocaleLowerCase('tr');
    const hits = all.filter((e) => !q || e.name.toLocaleLowerCase('tr').includes(q));
    const order = [...groups, ...new Set(hits.map((e) => e.muscle).filter((m) => !groups.includes(m)))];
    let html = order.map((g) => {
      const list = hits.filter((e) => e.muscle === g);
      return list.length ? `<p class="group">${esc(g)}</p>${list.map((e) =>
        `<button class="pick" data-pick="${e.id}"><span class="name">${esc(e.name)}</span><span>${esc(e.custom ? 'senin' : e.equipment)}</span></button>`).join('')}` : '';
    }).join('');
    if (q && !hits.some((e) => e.name.toLocaleLowerCase('tr') === q)) {
      html += `<p class="group">Listede yok mu?</p>
        <div style="display:flex;gap:8px;align-items:center;padding:8px 0">
          <select class="inline-input" id="pm" aria-label="Kas grubu">${groups.map((g) => `<option>${g}</option>`).join('')}</select>
          <button class="ghost" id="pnew" style="flex:1">“${esc($q.value.trim())}” ekle</button></div>`;
    }
    document.getElementById('plist').innerHTML = html || '<p class="lede">Bulunamadı.</p>';
    document.querySelectorAll('[data-pick]').forEach((b) => (b.onclick = () => add(Number(b.dataset.pick))));
    const pn = document.getElementById('pnew');
    if (pn) pn.onclick = async () => {
      const ex = await api('/exercises', { method: 'POST', body: { name: $q.value.trim(), muscle: document.getElementById('pm').value } }).catch((e) => toast(e.message));
      if (ex) add(ex.id);
    };
  };
  const add = async (exerciseId) => {
    try {
      await api(`/days/${dayId}/exercises`, { method: 'POST', body: { exercise_id: exerciseId, target_sets: 3, target_reps: '8–10' } });
      close(); toast('Eklendi'); programScreen().catch(showError);
    } catch (e) { toast(e.message); }
  };
  $q.oninput = draw;
  draw();
  $q.focus();
}

// ------------------------------------------------------------ yönlendirme

async function render() {
  const h = location.hash || '#/bugun';
  if (!store.token) { if (h !== '#/giris') location.hash = '#/giris'; loginScreen(); return; }
  try {
    let m;
    if (h === '#/giris') { location.hash = '#/bugun'; return; }
    if ((m = h.match(/^#\/set\/(\d+)\/(\d+)$/))) return await setScreen(Number(m[1]), Number(m[2]));
    if ((m = h.match(/^#\/gecmis\/(\d+)$/))) return await historyDetail(Number(m[1]));
    if (h === '#/gecmis') return await historyList();
    if (h === '#/program') return await programScreen();
    return await todayScreen();
  } catch (e) { showError(e); }
}
window.render = render;
window.addEventListener('hashchange', render);
applyTheme();
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
