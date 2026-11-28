const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- ASCII cat (blinks + swishes its tail) ---------- */
const art = document.getElementById('cat-art');

const EYES = { open: 'o', closed: '-', happy: '^' };
const TAILS = [[')', '(', ')'], ['(', ')', '(']];

let eye = EYES.open;
let tail = 0;

function drawCat() {
  const e = `<span class="eye">${eye}</span>`;
  const [t1, t2, t3] = TAILS[tail].map((c) => `<span class="tail">${c}</span>`);
  art.innerHTML = [
    '    /\\_/\\',
    `   ( ${e}.${e} )`,
    '    &gt; <span class="nose">^</span> &lt;',
    `   /     \\     ${t1}`,
    `  /       \\    ${t2}`,
    ` |  |   |  |   ${t3}`,
    ' (__|___|__)__/',
  ].join('\n');
}
drawCat();

if (!reduced) {
  // tail swish
  setInterval(() => { tail ^= 1; drawCat(); }, 520);

  // random blinks
  (async function blinkLoop() {
    await sleep(1800);
    for (;;) {
      if (eye === EYES.open) {
        eye = EYES.closed; drawCat();
        await sleep(140);
        if (eye === EYES.closed) { eye = EYES.open; drawCat(); }
      }
      await sleep(2200 + Math.random() * 2600);
    }
  })();
}

/* ---------- typed headline ---------- */
const typed = document.getElementById('typed');
const TEXT = 'Nothing to see here';
(async function type() {
  if (reduced) { typed.textContent = TEXT; return; }
  await sleep(1350);
  for (let i = 1; i <= TEXT.length; i++) {
    typed.textContent = TEXT.slice(0, i);
    await sleep(55 + Math.random() * 60);
  }
})();

/* ---------- pet the cat ---------- */
const cat = document.getElementById('cat');
const bubble = document.getElementById('bubble');
const MEOWS = ['meow!', 'mrrp?', 'purr~', 'nya!', ':3'];
let bubbleTimer;

cat.addEventListener('click', (ev) => {
  bubble.textContent = MEOWS[(Math.random() * MEOWS.length) | 0];
  bubble.classList.add('show');
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => bubble.classList.remove('show'), 1400);

  eye = EYES.happy; drawCat();
  setTimeout(() => { eye = EYES.open; drawCat(); }, 900);

  cat.classList.remove('petted');
  void cat.offsetWidth;
  cat.classList.add('petted');

  const rect = cat.getBoundingClientRect();
  const x = ev.clientX || rect.left + rect.width / 2;
  const y = ev.clientY || rect.top + rect.height / 3;
  for (let i = 0; i < 4; i++) {
    const h = document.createElement('span');
    h.className = 'heart';
    h.textContent = '♥';
    h.style.left = x - 8 + (Math.random() * 40 - 20) + 'px';
    h.style.top = y - 10 + 'px';
    h.style.setProperty('--dx', (Math.random() * 60 - 30) + 'px');
    h.style.animationDelay = i * 90 + 'ms';
    document.body.appendChild(h);
    setTimeout(() => h.remove(), 1600 + i * 90);
  }
});

/* ---------- twinkling background ---------- */
const stars = document.getElementById('stars');
const GLYPHS = ['·', '·', '·', '+', '*', '✦'];
const count = Math.round(Math.min(40, (innerWidth * innerHeight) / 30000));
for (let i = 0; i < count; i++) {
  const s = document.createElement('span');
  s.className = 'star';
  s.textContent = GLYPHS[(Math.random() * GLYPHS.length) | 0];
  s.style.left = Math.random() * 100 + '%';
  s.style.top = Math.random() * 100 + '%';
  s.style.setProperty('--d', 3 + Math.random() * 4 + 's');
  s.style.setProperty('--delay', 0.5 + Math.random() * 4 + 's');
  s.style.setProperty('--o', 0.25 + Math.random() * 0.5);
  stars.appendChild(s);
}
