const N = 30, E = [];
for (let k = 0; k < Q.length; k += N) E.push(Q.slice(k, k + N));

const $ = id => document.getElementById(id);
const F = n => n.toLocaleString('fa-IR', { useGrouping: false });
const load = k => { try { return JSON.parse(localStorage[k]); } catch { return null; } };
const save = (k, v) => { try { localStorage[k] = JSON.stringify(v); } catch {} };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const best = load('best') || {};
let auto = load('auto') ?? true;
let x = null, ex = [], a, i, end, timer, advance, installer = null;
const byId = new Map(Q.map(q => [q[0], q]));
// Ids of questions answered wrongly and not yet answered correctly
const wrong = new Set((load('wrong') || []).filter(id => byId.has(id)));
const shuffle = list => { for (let k = list.length - 1; k > 0; k--) { const j = Math.random() * (k + 1) | 0; [list[k], list[j]] = [list[j], list[k]]; } return list; };
const persist = () => save('session', { x, ids: ex.map(q => q[0]), a, i, end });
const forget = () => { try { localStorage.removeItem('session'); } catch {} };

// Small line icons, inline so they also work offline
const ICONS = {
  wheel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M3.5 10h6M14.5 10h6M12 14.5V21"/>',
  shuffle: '<path d="M3 7h3c5 0 7 10 12 10h3M3 17h3c2 0 3.5-1.5 4.5-3.5M14 9c1-1.200 2.3-2 4-2h3M18 4l3 3-3 3M18 14l3 3-3 3"/>',
  mistake: '<path d="M12 3 2 20h20L12 3zM12 10v4M12 17v.5"/>',
  install: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  exit: '<path d="M10 4H5v16h5M14 8l4 4-4 4M9 12h9"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  flag: '<path d="M5 21V4h13l-2.5 4.5L18 13H5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bolt: '<path d="M13 2 5 13h6l-1 9 8-11h-6l1-9z"/>',
  home: '<path d="m3 11 9-8 9 8M5 10v10h5v-6h4v6h5V10"/>',
  retry: '<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.5M4 12h.5M4 18h.5"/>',
  cross: '<path d="M6 6l12 12M18 6 6 18"/>',
  blank: '<circle cx="12" cy="12" r="9" stroke-dasharray="4 3.1"/>',
  check: '<path d="m4 13 5 5L20 6"/>'
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

// Support box shown on the home and result pages
const donate = pass => `<aside class="donate">
  <div class="cup" aria-hidden="true"><i></i><i></i><i></i><b>☕</b></div>
  <h2>${pass ? 'قبول شدی؟ شیرینیش یه نسکافه! 🎉' : 'یه قهوه مهمونم می‌کنی؟'}</h2>
  <p>این‌جا نه هزینه می‌خواد، نه تبلیغ داره. اگه به کارت اومده، با یه حمایت کوچیک خوشحالم کن 🖤</p>
  <p class="tip">💬 پیشنهادی برای بهتر شدن سایت داری؟ توی پیامِ دونیتت برام بنویس.</p>
  <a href="https://daramet.com/pibyte" target="_blank" rel="noopener">💛 حمایت از سایت</a>
</aside>`;

const CAR = `<svg viewBox="0 0 64 30" aria-hidden="true"><path fill="#ffc61a" d="M2 22v-7l12-3 9-9h20l9 10 10 3v6z"/><path fill="#23272e" d="M18 12l7-7h7v7zM35 5h7l6 7H35z"/><g fill="#111" stroke="#ddd" stroke-width="3"><circle cx="16" cy="23" r="5"/><circle cx="49" cy="23" r="5"/></g></svg>`;
const img = q => `<img src="img/${q[0]}.webp" alt="متن سوال و گزینه‌ها">`;
const answered = () => a.filter(Boolean).length;

function cancelAdvance() { clearTimeout(advance); document.querySelector('.auto')?.classList.remove('going'); }
function stop() { clearInterval(timer); cancelAdvance(); }

// The picture box only grows during an exam, so the buttons below don't bounce between questions
let picHeight = 0;
function fit(card) {
  const pic = card.querySelector('.pic'), im = pic?.firstElementChild;
  if (!pic || !im.naturalWidth) return;
  picHeight = Math.max(picHeight, pic.clientWidth * .45, im.offsetHeight);
  pic.style.height = picHeight + 'px';
}
addEventListener('resize', () => {
  picHeight = 0;
  document.querySelectorAll('.stage .card:not(.ghost)').forEach(fit);
});

// Download every question image for offline use; progress and result show in a notice at the top
let saving = false, hidden = false, hideTimer;
const toast = document.createElement('div');
toast.id = 'toast';
toast.hidden = true;
toast.setAttribute('role', 'status');
toast.innerHTML = `<div class="row"><span></span><button class="retry">تلاش دوباره</button><button class="close" aria-label="بستن">${ic('cross')}</button></div><progress max="100"></progress><small></small>`;
document.body.append(toast);
toast.querySelector('.retry').onclick = () => saveImages();
toast.querySelector('.close').onclick = () => { hidden = true; toast.hidden = true; };

// state: busy, done or failed
function notify(state, text, percent, detail = '') {
  clearTimeout(hideTimer);
  toast.className = state;
  toast.querySelector('span').textContent = text;
  toast.querySelector('progress').value = percent;
  toast.querySelector('small').textContent = detail;
  toast.hidden = hidden;
  if (state === 'done') hideTimer = setTimeout(() => toast.hidden = true, 4000);
}

async function saveImages() {
  if (saving || !('caches' in window)) return;
  // Plain browser visitors don't download the whole set
  if (!justInstalled && !matchMedia('(display-mode: standalone)').matches) return;
  saving = true;
  hidden = false;
  let done = 0, bytes = 0, fetched = 0;
  // The total size is not known in advance, so it is estimated from the average picture so far
  const mb = count => F(Number((bytes / fetched * count / 1048576).toFixed(1)));
  const size = () => fetched ? `حدود ${mb(done)} از ${mb(Q.length)} مگابایت · مانده: ${mb(Q.length - done)} مگابایت` : '';
  const percent = () => Math.floor(done * 100 / Q.length);
  const progress = () => notify('busy', `ذخیره‌ی سوال‌ها برای حالت آفلاین: ٪${F(percent())}`, percent(), size());
  const failed = () => notify('failed', `دانلود نیمه‌تمام ماند (٪${F(percent())}). اینترنت را بررسی کنید.`, percent(), size());
  try {
    const cache = await caches.open('aeennameh-1'); // same name as CACHE in sw.js
    const have = new Set((await cache.keys()).map(r => r.url));
    const todo = Q.map(q => new URL(`img/${q[0]}.webp`, location.href).href).filter(url => !have.has(url));
    if (!todo.length) { toast.hidden = true; return; } // nothing to report
    navigator.storage?.persist?.(); // ask the browser not to evict the images
    done = Q.length - todo.length;
    progress();
    const one = async url => {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) return;
      const blob = await res.blob();
      await cache.put(url, new Response(blob, { headers: res.headers }));
      bytes += blob.size;
      fetched++;
      done++;
      progress();
    };
    for (let k = 0; k < todo.length && navigator.onLine; k += 6)
      await Promise.allSettled(todo.slice(k, k + 6).map(one));
    if (done === Q.length) notify('done', 'دانلود کامل شد؛ همه‌ی سوال‌ها بدون اینترنت هم باز می‌شوند.', 100, size());
    else failed();
  } catch {
    failed();
  } finally {
    saving = false;
  }
}
addEventListener('online', saveImages);
// Start downloading as soon as the user installs the app
let justInstalled = false;
addEventListener('appinstalled', () => { justInstalled = true; saveImages(); });

function home() {
  stop(); x = null;
  const extra = `<div class="row modes"><button class="pri" onclick="start('random')">${ic('shuffle')}آزمون تصادفی</button>
      <button onclick="start('wrong')" ${wrong.size ? '' : 'disabled'}>${ic('mistake')}آزمون اشتباهات من (${F(wrong.size)})</button></div>
    ${installer ? `<button class="install" onclick="install()">${ic('install')}نصب برنامه روی گوشی</button>` : ''}`;
  m.innerHTML = `<div class="sign"><div><h1>${ic('wheel')} آزمون آیین‌نامه</h1>
    <p>${F(Q.length)} سوال · هر آزمون ۲۰ دقیقه · قبولی با حداکثر ۴ غلط</p></div></div><div class="posts"></div>${extra}
    <div class="grid">${E.map((e, k) => `<button onclick="start(${k})" class="${best[k] >= e.length - 4 ? 'passed' : ''}" aria-label="آزمون ${F(k + 1)}">
      <b>آزمون</b><span class="limit">${F(k + 1)}</span><small>${F(e.length)} سوال</small>${best[k] != null ? `<span class="best ${best[k] >= e.length - 4 ? 'ok' : ''}">${best[k] >= e.length - 4 ? ic('check') : ''}بهترین: ${F(best[k])} از ${F(e.length)}</span>` : ''}</button>`).join('')}</div>${donate(false)}`;
  scrollTo(0, 0);
}

function start(k) {
  stop();
  const list = k === 'random' ? shuffle([...Q]).slice(0, N) : k === 'wrong' ? shuffle([...wrong].map(id => byId.get(id))) : E[+k];
  if (!list.length) return home();
  open({ x: isNaN(k) ? k : +k, ids: list.map(q => q[0]), a: [], i: 0, end: Date.now() + list.length * 40000 });
}

function open(session) {
  ({ x, a, i, end } = session);
  ex = session.ids.map(id => byId.get(id));
  picHeight = 0;
  a = a.map(v => v || undefined);
  // The shell is built once; only the question card is swapped afterwards
  m.innerHTML = `<div class="bar row"><button onclick="confirmTwice(this,'خروج قطعی؟',quit)">${ic('exit')}خروج</button><b id="num"></b><b class="timer" id="t"></b></div>
    <div class="road" id="road">
      <div class="post start"><span>شروع</span></div>
      <div class="car">${CAR}</div>
      <div class="post finish"><span>پایان</span></div></div>
    <div class="stage" id="stage"></div>
    <div class="row"><button id="prev" onclick="go(i-1)">${ic('right')}قبلی</button>
      <button id="fin" onclick="confirmTwice(this,'مطمئنی؟ ('+F(ex.length-answered())+' بی‌پاسخ)',finish)">${ic('flag')}پایان آزمون</button>
      <button id="next" class="pri" onclick="go(i+1)">بعدی${ic('left')}</button></div>
    <label class="auto"><span><b>${ic('bolt')} رفتن خودکار به سوال بعد</b><small>بعد از انتخاب گزینه، خودش ورق می‌خورد</small></span>
      <input type="checkbox" role="switch" ${auto ? 'checked' : ''} onchange="auto=this.checked;save('auto',auto);if(!auto)cancelAdvance()"><i></i><em></em></label>
    <div class="dots" id="dots"></div>`;
  timer = setInterval(tick, 500);
  draw(0);
  persist();
  scrollTo(0, 0);
  tick();
}

function quit() { forget(); home(); }

function left() {
  const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
  return F(Math.floor(s / 60)) + ':' + F(s % 60).padStart(2, '۰');
}

function tick() {
  if (Date.now() >= end) return finish();
  $('t').innerHTML = ic('clock') + left();
  $('t').classList.toggle('low', end - Date.now() < 120000);
}

// dir: 1 = forward, -1 = backward, 0 = no animation
function draw(dir) {
  const e = ex, stage = $('stage');
  let old = stage.querySelector('.card:not(.ghost)');
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `<div class="pic">${img(e[i])}</div>` + `<div class="opts">${[1, 2, 3, 4].map(n => `<button onclick="pick(${n})">گزینه ${F(n)}</button>`).join('')}</div>`;
  const oldHeight = old?.querySelector('.pic').style.height;
  // Tapped again before the last card appeared: drop it and keep the visible one
  if (old?.classList.contains('pending')) { old.remove(); old = stage.querySelector('.ghost'); }
  else stage.querySelectorAll('.ghost').forEach(g => g.remove());
  const animate = old && dir && !calm.matches;
  if (animate) {
    old.classList.add('ghost');
    card.classList.add('pending');
  } else old?.remove();
  stage.prepend(card);
  const pic = card.querySelector('.pic');
  pic.style.height = oldHeight || pic.clientWidth * .45 + 'px';
  // The old card stays on screen until the new picture is ready, then they cross-fade
  pic.firstElementChild.decode().catch(() => {}).then(() => {
    if (!card.isConnected || card.classList.contains('ghost')) return;
    fit(card);
    if (!animate) return;
    card.classList.remove('pending');
    const timing = { duration: 320, easing: 'ease-out' };
    // In RTL, moving forward means the next card arrives from the left
    card.animate([{ transform: `translateX(${dir * -24}px)` }, { transform: 'none' }], timing);
    old.animate([{ opacity: 1 }, { opacity: 0 }], { ...timing, fill: 'forwards' }).onfinish = () => old.remove();
  });
  mark();
  // Preload the neighbouring images so they are ready while sliding
  [i + 1, i - 1].forEach(k => { if (e[k]) new Image().src = `img/${e[k][0]}.webp`; });
}

// Refresh selection, counters and progress without rebuilding the card
function mark() {
  const e = ex;
  $('stage').querySelectorAll('.card:not(.ghost) .opts button').forEach((b, n) => {
    b.classList.toggle('sel', a[i] === n + 1);
    b.setAttribute('aria-pressed', a[i] === n + 1);
  });
  $('num').textContent = `سوال ${F(i + 1)} از ${F(e.length)}`;
  $('road').style.setProperty('--p', answered() / e.length);
  $('prev').disabled = i === 0;
  $('next').disabled = i === e.length - 1;
  $('dots').innerHTML = e.map((_, k) => `<button class="${a[k] ? 'done' : ''} ${k === i ? 'cur' : ''}" onclick="go(${k})">${F(k + 1)}</button>`).join('');
}

function go(k) {
  cancelAdvance();
  if (k < 0 || k >= ex.length || k === i) return;
  const dir = k > i ? 1 : -1;
  i = k;
  persist();
  draw(dir);
}

function pick(n) {
  cancelAdvance();
  if (Date.now() >= end) return finish();
  a[i] = n;
  persist();
  mark();
  // Short pause so the chosen option is visible before sliding
  if (auto && i < ex.length - 1) {
    const box = document.querySelector('.auto');
    void box.offsetWidth; // restart the fill animation
    box.classList.add('going');
    advance = setTimeout(() => go(i + 1), 450);
  }
}

// First click asks for confirmation, a second click within 3 seconds runs the action
function confirmTwice(b, text, action) {
  if (b.dataset.sure) return action();
  const label = b.innerHTML;
  b.dataset.sure = 1;
  b.textContent = text;
  setTimeout(() => { delete b.dataset.sure; b.innerHTML = label; }, 3000);
}

function finish() {
  stop(); forget();
  ex.forEach((q, k) => { if (a[k]) wrong[a[k] === q[1] ? 'delete' : 'add'](q[0]); });
  save('wrong', [...wrong]);
  const ok = ex.filter((q, k) => a[k] === q[1]).length;
  if (typeof x === 'number') { best[x] = Math.max(ok, best[x] || 0); save('best', best); }
  review(ok, ex.length - answered(), 'wrong');
}

function review(ok, blank, filter) {
  const e = ex, k0 = x, mine = k0 === 'wrong';
  // Same ratio as the real exam: at most 4 mistakes out of 30
  const pass = e.length - ok <= Math.floor(e.length * 4 / N);
  x = null; // disables quiz keyboard and swipe controls
  const show = { all: () => true, wrong: k => a[k] && a[k] !== e[k][1], blank: k => !a[k] };
  const tabs = [['all', 'همه سوال‌ها', e.length], ['wrong', 'فقط غلط‌ها', e.length - ok - blank], ['blank', 'بی‌پاسخ‌ها', blank]];
  const list = e.map((q, k) => !show[filter](k) ? '' : `<div class="card"><b>سوال ${F(k + 1)}${a[k] ? '' : ' (بی‌پاسخ)'}</b>${img(q)}
    <div class="opts">${[1, 2, 3, 4].map(n => `<button disabled class="${n === q[1] ? 'good' : a[k] === n ? 'bad' : ''}">گزینه ${F(n)}${n === q[1] ? ' ✓' : a[k] === n ? ' ✗' : ''}</button>`).join('')}</div>
    ${q[2] ? '<p>منابع برای این سوال یکسان نیستند (شاید ترتیب گزینه‌ها فرق دارد)؛ پاسخ را بررسی کنید.</p>' : ''}</div>`).join('') || '<div class="card empty">سوالی در این بخش نیست.</div>';
  m.innerHTML = `<div class="card result"><div class="light ${pass ? 'pass' : 'fail'}"><i></i><i></i><i></i></div>
    <div class="score">${F(ok)} / ${F(e.length)}</div>
    <p>${mine ? F(ok) + ' سوال از لیست اشتباهات حذف شد.' : pass ? 'قبول شدی، راه بازه!' : 'این بار قبول نشدی، دوباره تمرین کن.'}<br>غلط: ${F(e.length - ok - blank)} · بی‌پاسخ: ${F(blank)}</p>
    <div class="row"><button onclick="home()">${ic('home')}خانه</button><button class="pri" onclick="start('${k0}')">${ic('retry')}دوباره</button></div>
    </div>
    ${donate(pass && !mine)}
    <div class="row tabs">${tabs.map(([key, label, n]) => `<button data-f="${key}" aria-pressed="${key === filter}">${ic({ all: 'list', wrong: 'cross', blank: 'blank' }[key])}<span>${label} (${F(n)})</span></button>`).join('')}</div>${list}`;
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
    const y = scrollY;
    x = k0; review(ok, blank, b.dataset.f); scrollTo(0, y);
  });
  scrollTo(0, 0);
}

// Keyboard: 1-4 answers, left arrow goes forward, right arrow goes back (RTL)
addEventListener('keydown', ev => {
  if (x === null || zoom.open || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const n = '1234'.indexOf(ev.key) + 1 || '۱۲۳۴'.indexOf(ev.key) + 1;
  if (n) pick(n);
  else if (ev.key === 'ArrowLeft') go(i + 1);
  else if (ev.key === 'ArrowRight') go(i - 1);
});

// Swipe on the card: drag to the right for next, to the left for previous
let sx = null, sy = 0;
addEventListener('touchstart', ev => {
  sx = x !== null && ev.target.closest('.stage') ? ev.touches[0].clientX : null;
  sy = ev.touches[0].clientY;
}, { passive: true });
addEventListener('touchend', ev => {
  if (sx === null || x === null) return;
  const dx = ev.changedTouches[0].clientX - sx, dy = ev.changedTouches[0].clientY - sy;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(i + (dx > 0 ? 1 : -1));
});

// Tap a question picture to see it full screen (rotated on portrait phones)
const zoom = document.createElement('dialog');
zoom.id = 'zoom';
zoom.innerHTML = '<img alt="سوال در اندازه‌ی بزرگ"><button></button>';
zoom.lastElementChild.innerHTML = ic('cross') + 'بستن';
document.body.append(zoom);
zoom.onclick = () => zoom.close();
addEventListener('click', ev => {
  const im = ev.target.closest('.card img');
  if (im) { zoom.firstElementChild.src = im.src; zoom.showModal(); }
});

// PWA: offline cache and install button (needs https or localhost)
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js');
  saveImages();
}
addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); installer = ev; if (x === null && document.querySelector('.grid')) home(); });
function install() { installer.prompt(); installer = null; home(); }

// Continue an unfinished exam after a refresh or a closed browser
const saved = load('session');
if (saved?.ids?.length && saved.ids.every(id => byId.has(id))) open(saved);
else home();