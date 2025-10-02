/******************************
 *  Données & petits helpers  *
 ******************************/

const SOLUTIONS = {
  3: ["MER", "LIT", "NID", "RUE", "SEC", "TOT", "DIT", "QUE", "QUI", "VIE", "VUE"],
  4: ["LUNE", "ROSE", "PAIN", "BOIS", "MARS", "CHAT", "DOSE", "AMER", "FETE", "VASE", "TUBE"],
  5: ["MOTUS", "JOUER", "LIONS", "PLAGE", "CHOIX", "TEMPS", "ROUGE", "TABLE", "NIVEA", "ROBOT"],
  6: ["PYTHON", "ORANGE", "JARDIN", "PLAQUE", "SOURIS", "CANARD", "VOYAGE", "BATEAU", "FLECHE", "ACACIA"],
  7: ["ABJECTE", "PANIERS", "ECRANNE", "ANCIENS", "VOYAGER", "CHANTER", "SAVOIRS", "CROQUER", "FLAMANT", "ACCEDER"]
};

const DICT = new Set([
  "mer", "lit", "nid", "rue", "sec", "tot", "dit", "que", "qui", "vie", "vue",
  "lune", "rose", "pain", "bois", "mars", "chat", "dose", "amer", "fete", "vase", "tube",
  "motus", "jouer", "lions", "plage", "choix", "temps", "rouge", "table", "nivea", "robot",
  "python", "orange", "jardin", "plaque", "souris", "canard", "voyage", "bateau", "fleche", "acacia",
  "abjecte", "paniers", "ecran", "anciens", "voyager", "chanter", "savoirs", "croquer", "flamant", "acceder"
]);

// Raccourcis DOM
const $ = (id) => document.getElementById(id);
const qs = (sel, root = document) => root.querySelector(sel);
const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// Normalise (accents/majuscules)
function normalize(str) {
  return str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// Prend un mot au hasard
function pickRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

// Format mm:ss.cs
function formatTime(ms) {
  const t = Math.max(0, ms | 0);
  const m = Math.floor(t / 60000);
  const s = Math.floor((t % 60000) / 1000);
  const cs = Math.floor((t % 1000) / 10);
  const pad = n => String(n).padStart(2, '0');
  return `${pad(m)}:${pad(s)}.${pad(cs)}`;
}

// Score : plus vite = plus de points, bonus longueur, pénalité essais
function computeScore(ms, attempts, len) {
  const secs = Math.max(0.01, ms / 1000);
  const base = 10000, lenBonus = len * 50, attemptPenalty = Math.max(0, attempts - 1) * 150;
  return Math.max(0, Math.round(base / secs + lenBonus - attemptPenalty));
}

/*****************************************
 *   Récompenses : confettis + “Ta-daaah”
 *****************************************/

// Son "Ta-daaah"
function playChime() {
  try {
    const ctx = window.__motusAudioCtx || new (window.AudioContext || window.webkitAudioContext)();
    window.__motusAudioCtx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.18;
    master.connect(ctx.destination);

    function playChord(freqs, when, dur, type = 'triangle', chordGain = 1.0) {
      const chordGainNode = ctx.createGain();
      chordGainNode.gain.setValueAtTime(0, when);
      chordGainNode.gain.linearRampToValueAtTime(0.8 * chordGain, when + 0.02);
      chordGainNode.gain.exponentialRampToValueAtTime(0.001, when + dur);
      chordGainNode.connect(master);

      freqs.forEach(f => {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(f, when);
        osc.connect(chordGainNode);
        osc.start(when);
        osc.stop(when + dur + 0.02);
      });
    }

    const now = ctx.currentTime;
    playChord([261.63, 329.63, 392.00], now, 0.28, 'triangle', 0.9);      // Do-Mi-Sol
    playChord([392.00, 493.88, 587.33], now + 0.28, 0.38, 'triangle', 1.1); // Sol-Si-Ré

    const sparkle = ctx.createOscillator();
    const sGain = ctx.createGain();
    sparkle.type = 'sawtooth';
    sparkle.frequency.setValueAtTime(880, now + 0.28);
    sparkle.frequency.exponentialRampToValueAtTime(1760, now + 0.52);
    sGain.gain.setValueAtTime(0.0001, now + 0.28);
    sGain.gain.linearRampToValueAtTime(0.08, now + 0.34);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
    sparkle.connect(sGain).connect(master);
    sparkle.start(now + 0.28);
    sparkle.stop(now + 0.58);
  } catch (e) { /* audio bloqué */ }
}

/* ==============================================================
   CONFETTIS — version “classique” (un canvas par salve)
   SPAM AUTORISÉ : dégradation progressive, hard cap élevé
   ============================================================== */

const CONFETTI_DEFAULTS = {
  leftShiftPct: 0.50,   // jets côté gauche tirés 50% vers la gauche
  rightShiftPct: 0.70,  // jets côté droit tirés 70% vers la gauche (vers l’overlay)
  yBias: -80,
  insetPx: 12
};

const _clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function _waitStableRect(sel = '.win-card', tries = 8, delay = 50) {
  return new Promise(resolve => {
    let last = null, count = 0;
    (function loop() {
      const el = document.querySelector(sel);
      if (!el) { resolve(null); return; }
      const r = el.getBoundingClientRect();
      if (last) {
        const dx = Math.abs(r.left - last.left) + Math.abs(r.top - last.top) +
          Math.abs(r.width - last.width) + Math.abs(r.height - last.height);
        if (dx < 0.8 || count >= tries) { resolve(r); return; }
      }
      last = r; count++;
      setTimeout(loop, delay);
    })();
  });
}

/* ---------- Anti-spam confettis (soft) ---------- */
const CONFETTI_COOLDOWN_MS = 0;   // 0 = pas de cooldown
const CONFETTI_CANVAS_LIMIT = 6;   // seuil “doux” avant dégradation
const CONFETTI_HARD_CAP = 20;  // sécurité ultime anti-crash
let __confettiBusyUntil = 0;   // ignoré si cooldown = 0
let __confettiCanvasCount = 0;   // canvas confettis vivants

// Une salve = un canvas dédié (laggy mais simple)
function burstConfetti({
  particles = 140,
  origin = { x: window.innerWidth / 2, y: window.innerHeight / 3 },
  angleCenter = -Math.PI / 2,
  spread = Math.PI / 1.2,
  startVel = { min: 6, max: 14 },
  gravity = 0.25,
  decay = 0.012,
  colors = ['#7aa2ff', '#2aa36b', '#c2a000', '#ff5d5d', '#e8eaf0'],
  zIndex = 9999
} = {}) {

  // --- Anti-spam “soft” (pas de blocage, on dégrade) ---
  const now = Date.now();
  if (CONFETTI_COOLDOWN_MS > 0 && now < __confettiBusyUntil) return;
  __confettiBusyUntil = now; // pas de cooldown dur

  if (__confettiCanvasCount >= CONFETTI_HARD_CAP) return; // sécurité ultime

  if (__confettiCanvasCount >= CONFETTI_CANVAS_LIMIT) {
    const overload = __confettiCanvasCount - CONFETTI_CANVAS_LIMIT + 1;
    const scale = Math.max(0.15, 1 - 0.12 * overload); // 1, 0.88, 0.76, ...
    particles = Math.max(6, Math.floor(particles * scale));
    decay = decay + 0.006 * overload;
  }

  // Respecter “prefers-reduced-motion”
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    particles = Math.min(particles, 40);
  }

  // --- Création du canvas ---
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: String(zIndex) });
  document.body.appendChild(canvas);
  __confettiCanvasCount++;                        // ++ à la création

  const ctx = canvas.getContext('2d');

  // DPR natif (plus beau, plus lourd → “laggy” assumé)
  const DPR = Math.max(1, window.devicePixelRatio || 1);
  function resize() {
    canvas.width = Math.floor(window.innerWidth * DPR);
    canvas.height = Math.floor(window.innerHeight * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  resize();
  const onResize = () => resize();
  window.addEventListener('resize', onResize);

  // Particules
  const items = Array.from({ length: particles }, () => {
    const angle = angleCenter + (Math.random() - 0.5) * spread;
    const speed = startVel.min + Math.random() * (startVel.max - startVel.min);
    const size = 6 + Math.random() * 6; // ↓ réduis si tu veux adoucir le lag
    const color = colors[Math.floor(Math.random() * colors.length)];
    return {
      x: origin.x, y: origin.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 3,
      g: gravity + Math.random() * 0.05,
      life: 1, decay: decay + Math.random() * 0.01,
      size, color, rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.25
    };
  });

  let raf;
  const start = performance.now();
  function frame() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    items.forEach(p => {
      p.vy += p.g; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= p.decay; if (p.life < 0) p.life = 0;
      ctx.save(); ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore();
    });
    if (performance.now() - start < 1800 && items.some(p => p.life > 0)) {
      raf = requestAnimationFrame(frame);
    } else {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      canvas.remove();
      __confettiCanvasCount--;                      // -- à la fin
    }
  }
  raf = requestAnimationFrame(frame);
}

// Deux colonnes de confettis, ancrées à l’overlay
async function burstConfettiFromOverlay({
  total = 280,
  bursts = 7,
  offsetMs = 160,   // désync droite vs gauche
  jitterMs = 100,   // aléa de désync
  insetPx = 12,
  spread = Math.PI / 2.6,
  yBias = 0,
  leftShiftPct = CONFETTI_DEFAULTS.leftShiftPct,
  rightShiftPct = CONFETTI_DEFAULTS.rightShiftPct
} = {}) {
  const vw = window.innerWidth, vh = window.innerHeight;
  const r = await _waitStableRect('.win-card', 8, 50);

  let y, xLeft, xRight;
  if (r) {
    const w = r.width;
    y = _clamp(Math.round(r.top + r.height / 2 + yBias), 8, vh - 8);

    // Position tirée vers l’overlay
    const leftInside = r.left + Math.max(6, insetPx) - w * leftShiftPct;
    const rightInside = r.right - Math.max(6, insetPx) - w * rightShiftPct;
    xLeft = _clamp(Math.round(leftInside), 8, vw - 8);
    xRight = _clamp(Math.round(rightInside), 8, vw - 8);

    if (xRight - xLeft < 24) {
      const cx = _clamp(Math.round(r.left + w / 2), 12, vw - 12);
      xLeft = cx - 12; xRight = cx + 12;
    }
  } else {
    y = Math.round(vh / 2 + yBias);
    const cx = Math.round(vw / 2);
    xLeft = _clamp(cx - 120, 8, vw - 8);
    xRight = _clamp(cx + 120, 8, vw - 8);
  }

  const perSide = Math.max(4, Math.floor(total / 2));
  const perBurst = Math.max(4, Math.floor(perSide / bursts));

  for (let i = 0; i < bursts; i++) {
    // gauche
    burstConfetti({ particles: perBurst, origin: { x: xLeft, y }, angleCenter: Math.PI, spread });
    // droite désynchronisée
    const j = Math.floor(Math.random() * jitterMs);
    setTimeout(() => { burstConfetti({ particles: perBurst, origin: { x: xRight, y }, angleCenter: 0, spread }); }, offsetMs + j + i * 22);
  }
}

// Effet simple depuis les bords de l’écran (non overlay)
function burstConfettiDual({ total = 220, offsetMs = 180, heightRatio = 0.35 } = {}) {
  const W = window.innerWidth, H = window.innerHeight, y = H * heightRatio;
  burstConfetti({ particles: Math.round(total * 0.5), origin: { x: Math.max(24, W * 0.08), y }, angleCenter: -Math.PI / 2 + 0.18, spread: Math.PI / 1.4 });
  setTimeout(() => {
    burstConfetti({ particles: Math.round(total * 0.5), origin: { x: Math.min(W - 24, W * 0.92), y }, angleCenter: -Math.PI / 2 - 0.18, spread: Math.PI / 1.4 });
  }, offsetMs + Math.floor(Math.random() * 120));
}

// Expose
window.burstConfetti = burstConfetti;
window.burstConfettiFromOverlay = burstConfettiFromOverlay;
window.burstConfettiDual = burstConfettiDual;

/******************************
 *          É T A T           *
 ******************************/

const state = {
  wordLength: 5, maxAttempts: 10, solution: "",
  grid: [], currentRow: 0, currentCol: 0, status: "playing",
  showHistory: false, submitted: [],

  // chrono / CTM
  timeMode: false, countdown: false, limitMs: 60000,
  startTs: null, elapsedMs: 0, timerId: null, timeUp: false,
  wordStartMs: 0, marathon: false, sessionScore: 0, wordsSolved: 0,

  // historique CTM
  history: []   // [{word, ms, pts}]
};

/******************************
 *       R É F É R E N C E S  *
 ******************************/

const lenSelect = $('len');
const gridEl = $('grid');
const kbdEl = qs('.kbd');
const toastEl = $('toast');
const statsEl = $('stats');
const overlayEl = $('overlay');
const startEl = $('start');
const historyBox = $('history');
const historyList = $('history-list');

/******************************
 *    Start menu (helpers)    *
 ******************************/

function showStartMenu() {
  if (!startEl) return;
  const sel1 = $('len-start');
  const sel2 = $('len-start-ctm');
  if (sel1) sel1.value = String(state.wordLength);
  if (sel2) sel2.value = String(state.wordLength);
  startEl.classList.remove('hidden');
  startEl.style.display = 'flex';
}

function hideStartMenu() {
  if (!startEl) return;
  startEl.classList.add('hidden');
  startEl.style.display = 'none';
}

/******************************
 *         O V E R L A Y S    *
 ******************************/

function setToast(msg, danger = false) {
  toastEl.textContent = msg || '';
  toastEl.style.color = danger ? 'var(--danger)' : 'var(--muted)';
  if (navigator.vibrate && danger) navigator.vibrate(50);
}

function ensureAgainButton() {
  const card = document.querySelector('#overlay .win-card');
  if (!card) return;

  let again = card.querySelector('#again-confetti');
  if (!again) {
    again = document.createElement('button');
    again.id = 'again-confetti';
    again.className = 'btn primary';
    again.style.marginTop = '12px';
    again.textContent = 'Encore des confettis 🎉';
    card.appendChild(again);
  }

  again.onclick = () => {
    const force = window.__confettiForce || {};
    burstConfettiFromOverlay({
      total: 280,
      bursts: 7,
      spread: Math.PI / 2.6,
      leftShiftPct: CONFETTI_DEFAULTS.leftShiftPct,
      rightShiftPct: CONFETTI_DEFAULTS.rightShiftPct,
      insetPx: CONFETTI_DEFAULTS.insetPx,
      yBias: CONFETTI_DEFAULTS.yBias,
      ...force
    });
    playChime();
  };
}

function injectOverlayHistory() {
  if (!state.timeMode || !state.history.length) return;

  const card = qs('.win-card', overlayEl);
  if (!card) return;

  const old = card.querySelector('#ov-history'); if (old) old.remove();

  const totalWords = state.wordsSolved;
  const totalPoints = state.sessionScore;
  const totalMs = state.history.reduce((sum, h) => sum + (h.ms || 0), 0);

  const wrap = document.createElement('div');
  wrap.id = 'ov-history';
  wrap.style.textAlign = 'left';
  wrap.style.marginTop = '12px';

  const recap = document.createElement('div');
  recap.style.fontWeight = '700';
  recap.style.margin = '6px 0 8px';
  recap.textContent = `Total : ${totalWords} mot${totalWords > 1 ? 's' : ''} • ${totalPoints} points • ${formatTime(totalMs)}`;

  const h = document.createElement('div');
  h.textContent = 'Historique :';
  h.style.fontWeight = '700';
  h.style.margin = '0 0 6px';

  const list = document.createElement('ol');
  list.style.margin = '0';
  list.style.paddingLeft = '20px';

  for (const item of state.history) {
    const li = document.createElement('li');
    li.style.margin = '4px 0';
    const b = document.createElement('span'); b.style.fontWeight = '700'; b.textContent = item.word;
    const meta = document.createElement('span'); meta.style.color = 'var(--muted)'; meta.style.marginLeft = '6px';
    meta.textContent = `— ${formatTime(item.ms)} • +${item.pts}`;
    li.appendChild(b); li.appendChild(meta); list.appendChild(li);
  }

  wrap.appendChild(recap); wrap.appendChild(h); wrap.appendChild(list);
  card.appendChild(wrap);
}

function showOverlayWin(word, extra = '') {
  qs('h2', overlayEl).textContent = 'Bravo !';
  const wordBox = $('win-word'); const statsBox = $('win-stats');
  wordBox.innerHTML = '';
  for (const ch of word) { const d = document.createElement('div'); d.className = 'win-letter'; d.textContent = ch; wordBox.appendChild(d); }
  statsBox.textContent = extra;

  ensureAgainButton();
  injectOverlayHistory();

  overlayEl.classList.remove('hidden');
  requestAnimationFrame(() => {
    overlayEl.classList.add('show');
    setTimeout(() => {
      const force = window.__confettiForce || {};
      burstConfettiFromOverlay({
        total: 280, bursts: 7, spread: Math.PI / 2.6,
        leftShiftPct: CONFETTI_DEFAULTS.leftShiftPct,
        rightShiftPct: CONFETTI_DEFAULTS.rightShiftPct,
        insetPx: CONFETTI_DEFAULTS.insetPx,
        yBias: CONFETTI_DEFAULTS.yBias,
        ...force
      });
    }, 300);
    playChime();
  });
}

function showOverlayLose(word, extra = '') {
  qs('h2', overlayEl).textContent = state.timeUp ? 'Temps écoulé' : 'Raté !';
  const wordBox = $('win-word'); const statsBox = $('win-stats');
  wordBox.innerHTML = '';
  for (const ch of word) { const d = document.createElement('div'); d.className = 'lose-letter'; d.textContent = ch; wordBox.appendChild(d); }
  statsBox.textContent = extra;

  ensureAgainButton();
  injectOverlayHistory();

  overlayEl.classList.remove('hidden');
  requestAnimationFrame(() => {
    overlayEl.classList.add('show');
    setTimeout(() => {
      const force = window.__confettiForce || {};
      burstConfettiFromOverlay({
        total: 240, bursts: 6, spread: Math.PI / 2.8,
        leftShiftPct: CONFETTI_DEFAULTS.leftShiftPct,
        rightShiftPct: CONFETTI_DEFAULTS.rightShiftPct,
        insetPx: CONFETTI_DEFAULTS.insetPx,
        yBias: CONFETTI_DEFAULTS.yBias,
        ...force
      });
    }, 300);
  });
}

function hideOverlay() {
  overlayEl.classList.remove('show');
  overlayEl.classList.add('hidden');
  if (document.activeElement && document.activeElement.closest('#overlay')) {
    document.activeElement.blur();
  }
}

/******************************
 *     G R I L L E /  U I     *
 ******************************/

function initGrid() {
  gridEl.innerHTML = '';
  if (!state.grid.length) {
    state.grid = Array(state.maxAttempts).fill(0)
      .map(() => Array(state.wordLength).fill(""));
  }
  if (!state.showHistory) {
    addRow(state.currentRow);
  } else {
    for (let r = 0; r < state.currentRow; r++) { if (state.submitted[r]) addRow(r); }
    addRow(state.currentRow);
    for (let r = 0; r < state.currentRow; r++) { if (state.submitted[r]) paintRow(r); }
  }
  scrollToCurrentRow('instant');
}

function addRow(r) {
  const row = document.createElement('div');
  row.className = 'row';
  row.dataset.row = r;
  row.dataset.active = (r === state.currentRow);
  row.style.gridTemplateColumns = `repeat(${state.wordLength}, 1fr)`;

  for (let c = 0; c < state.wordLength; c++) {
    const tile = document.createElement('div');
    tile.className = 'tile';
    tile.dataset.row = r; tile.dataset.col = c;
    tile.textContent = state.grid[r][c] || '';
    row.appendChild(tile);
  }
  gridEl.appendChild(row);
}

function scrollToCurrentRow(behavior = 'smooth') {
  const row = qs(`.row[data-row="${state.currentRow}"]`);
  if (row) row.scrollIntoView({ behavior, block: 'nearest' });
}

function paintRow(r) {
  const guess = (state.grid[r] || []).join('');
  const res = evaluate(guess, state.solution);
  for (let c = 0; c < state.wordLength; c++) {
    const tile = qs(`.tile[data-row="${r}"][data-col="${c}"]`);
    if (tile) tile.dataset.state = res[c];
  }
}

function revealRow(r, result) {
  for (let c = 0; c < state.wordLength; c++) {
    const tile = qs(`.tile[data-row="${r}"][data-col="${c}"]`);
    if (!tile) continue;
    tile.classList.add('flip');
    setTimeout(() => { tile.dataset.state = result[c]; tile.classList.add('show'); }, 120 * c);
  }
}

function updateStats() {
  const essai = `Essai ${state.currentRow + 1}/${state.maxAttempts}`;
  let chrono = '';
  if (state.timeMode) {
    const t = state.countdown ? Math.max(0, state.limitMs - state.elapsedMs) : state.elapsedMs;
    chrono = ` • ⏱️ ${formatTime(t)}`;
  }
  let score = '';
  if (state.timeMode) {
    score = ` <span class="score">Score: ${state.sessionScore} • Mots: ${state.wordsSolved}</span>`;
  }
  statsEl.innerHTML = essai + chrono + score;

  qsa('.row').forEach((row, i) => row.dataset.active = (i === state.currentRow));
  syncHistoryVisibility();
}

/******************************
 *  C L A V I E R  V I R T .  *
 ******************************/

function initKeyboard() {
  // Evite des doublons d'écoute (si on réinitialise souvent)
  kbdEl.removeEventListener('click', onVirtualKey);

  kbdEl.innerHTML = '';

  const makeKey = (label, row, col, span = { col: 1, row: 1 }) => {
    const d = document.createElement('div');
    d.className = 'key';
    d.dataset.key = label;
    d.textContent = (label === 'BKSP' ? '⌫' : label === 'ENTER' ? 'Entrée' : label);
    if (label === 'ENTER') d.classList.add('enter');
    if (label === 'BKSP') d.classList.add('bksp');
    d.style.gridColumn = `${col} / span ${span.col}`;
    d.style.gridRow = `${row} / span ${span.row}`;
    kbdEl.appendChild(d);
  };

  [...'AZERTYUIOP'].forEach((ch, i) => makeKey(ch, 1, i + 1));
  [...'QSDFGHJKLM'].forEach((ch, i) => makeKey(ch, 2, i + 1));
  makeKey('BKSP', 1, 11, { row: 2 });
  ['W', 'X', 'C', 'V', 'B', 'N', '?'].forEach((ch, i) => makeKey(ch, 3, i + 1));
  makeKey('ENTER', 3, 10, { col: 2 });

  kbdEl.addEventListener('click', onVirtualKey);
}

function onVirtualKey(e) {
  const keyEl = e.target.closest('.key'); if (!keyEl) return;
  const k = keyEl.dataset.key;
  if (k === 'ENTER') submit();
  else if (k === 'BKSP') backspace();
  else if (k && k.length === 1 && /^[A-Z]$/.test(k)) commitLetter(k);
}

/******************************
 *        L O G I Q U E       *
 ******************************/

function startNewGame(wordLen = state.wordLength) {
  state.wordLength = Number(wordLen);
  state.currentRow = 0; state.currentCol = 0;
  state.status = 'playing';
  state.showHistory = false;
  state.submitted = Array(state.maxAttempts).fill(false);
  state.grid = Array(state.maxAttempts).fill(0).map(() => Array(state.wordLength).fill(''));
  state.solution = pickRandom(SOLUTIONS[state.wordLength]).toUpperCase();
  state.timeUp = false;

  stopTimer();
  state.elapsedMs = 0;
  if (state.timeMode) {
    state.marathon = true; state.wordStartMs = 0; startTimer();
  } else { state.marathon = false; }

  hideOverlay();
  initGrid(); initKeyboard(); updateStats();
  setToast(`Nouveau mot de ${state.wordLength} lettres. Bonne chance !`);
}

function commitLetter(ch) {
  if (state.status !== 'playing' || state.currentCol >= state.wordLength) return;
  state.grid[state.currentRow][state.currentCol] = ch;
  const tile = qs(`.tile[data-row="${state.currentRow}"][data-col="${state.currentCol}"]`);
  if (tile) tile.textContent = ch;
  state.currentCol++;
  updateStats();
}

function backspace() {
  if (state.status !== 'playing' || state.currentCol === 0) return;
  state.currentCol--;
  state.grid[state.currentRow][state.currentCol] = '';
  const tile = qs(`.tile[data-row="${state.currentRow}"][data-col="${state.currentCol}"]`);
  if (tile) tile.textContent = '';
  updateStats();
}

function evaluate(guess, solution) {
  const g = normalize(guess).split(''), s = normalize(solution).split('');
  const result = Array(g.length).fill('absent'), remaining = {};
  for (let i = 0; i < g.length; i++) { if (g[i] === s[i]) result[i] = 'correct'; else remaining[s[i]] = (remaining[s[i]] || 0) + 1; }
  for (let i = 0; i < g.length; i++) { if (result[i] === 'correct') continue; if (remaining[g[i]] > 0) { result[i] = 'present'; remaining[g[i]]--; } }
  return result;
}

function canSubmit() { return state.grid[state.currentRow].every(ch => ch && ch.length === 1); }

function submit() {
  if (state.status !== 'playing') return;
  if (!canSubmit()) { setToast('Mot incomplet', true); return; }

  const guess = state.grid[state.currentRow].join('');
  const result = evaluate(guess, state.solution);
  revealRow(state.currentRow, result);

  const advanceRow = () => {
    state.submitted[state.currentRow] = true;
    state.showHistory = true;
    state.currentRow++;
    state.currentCol = 0;
    addRow(state.currentRow);
    setToast('');
    scrollToCurrentRow();
    updateStats();
  };

  const allGood = result.every(r => r === 'correct');

  if (allGood) {
    const attemptsUsed = state.currentRow + 1;

    if (state.timeMode) {
      const msDelta = Math.max(1, state.elapsedMs - state.wordStartMs);
      const gain = computeScore(msDelta, attemptsUsed, state.wordLength);
      state.sessionScore += gain; state.wordsSolved += 1;
      setToast(`+${gain} points !`);
      addHistoryEntry(state.solution, msDelta, gain);

      burstConfettiDual(); playChime();
      nextWordSameTimer();
    } else {
      state.status = 'won'; stopTimer();
      const extra = `Trouvé en ${attemptsUsed}/${state.maxAttempts} essais`;
      showOverlayWin(state.solution, extra);
      updateStats();
    }

  } else if (state.currentRow === state.maxAttempts - 1) {
    if (state.timeMode) {
      setToast('Raté… Nouveau mot !', true);
      nextWordSameTimer();
    } else {
      state.status = 'lost'; stopTimer();
      const extra = `Mot : ${state.solution}`;
      showOverlayLose(state.solution, extra);
      updateStats();
    }
  } else {
    advanceRow();
  }
}

/******************************
 *     H I S T O R I Q U E    *
 ******************************/

function addHistoryEntry(word, ms, pts) {
  state.history.push({ word, ms, pts });
  renderHistory();
}

function renderHistory() {
  if (!historyList) return;
  historyList.innerHTML = '';
  for (const item of state.history) {
    const li = document.createElement('li');
    const name = document.createElement('span'); name.className = 'word'; name.textContent = item.word;
    const meta = document.createElement('span'); meta.className = 'meta'; meta.textContent = ` — ${formatTime(item.ms)} • +${item.pts}`;
    li.appendChild(name); li.appendChild(meta); historyList.appendChild(li);
  }
}

function syncHistoryVisibility() {
  if (!historyBox) return;
  const show = state.timeMode && state.marathon;
  historyBox.classList.toggle('hidden', !show);
}

/******************************
 *          C H R O N O       *
 ******************************/

function startTimer() {
  if (state.timerId) cancelAnimationFrame(state.timerId);
  state.startTs = performance.now();
  state.wordStartMs = 0;

  function tick(now) {
    state.elapsedMs = now - state.startTs;

    if (state.timeMode && state.countdown) {
      const remaining = state.limitMs - state.elapsedMs;
      if (remaining <= 0 && state.status === 'playing') {
        state.timeUp = true; state.status = 'lost'; stopTimer(); setToast('Temps écoulé', true);
        const info = `Score total: ${state.sessionScore} • Mots: ${state.wordsSolved}`;
        showOverlayLose(state.solution, info);
        updateStats(); return;
      }
    }

    updateStats();
    state.timerId = requestAnimationFrame(tick);
  }
  state.timerId = requestAnimationFrame(tick);
}

function stopTimer() {
  if (state.timerId) { cancelAnimationFrame(state.timerId); state.timerId = null; }
  if (state.startTs) { state.elapsedMs = performance.now() - state.startTs; }
  state.startTs = null; updateStats();
}

function nextWordSameTimer() {
  state.currentRow = 0; state.currentCol = 0; state.status = 'playing';
  state.showHistory = false;
  state.submitted = Array(state.maxAttempts).fill(false);
  state.grid = Array(state.maxAttempts).fill(0).map(() => Array(state.wordLength).fill(''));
  state.solution = pickRandom(SOLUTIONS[state.wordLength]).toUpperCase();
  state.wordStartMs = state.elapsedMs;
  initGrid(); initKeyboard(); updateStats();
}

/******************************
 *    E V É N E M E N T S     *
 ******************************/

let __enterCooldownUntil = 0; // garde anti double-enter (faible)

function onPhysicalKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;

  const overlayShown = overlayEl.classList.contains('show') && !overlayEl.classList.contains('hidden');

  if (k === 'Enter' && document.activeElement && document.activeElement.tagName === 'BUTTON') {
    document.activeElement.blur();
  }

  if (overlayShown && k === 'Enter') {
    e.preventDefault();
    startNewGame(state.wordLength);
    return;
  }

  if (k === 'Enter') {
    const now = performance.now();
    if (now < __enterCooldownUntil) return;  // micro-garde
    __enterCooldownUntil = now + 250;
    e.preventDefault(); submit(); return;
  }
  if (k === 'Backspace') { e.preventDefault(); backspace(); return; }
  if (/^[a-zA-ZÀ-ÿ]$/.test(k)) { commitLetter(k.toUpperCase()); return; }
}

function wireUI() {
  document.addEventListener('keydown', onPhysicalKey);

  const menuBtn = $('menuBtn'); if (menuBtn) menuBtn.addEventListener('click', showStartMenu);

  $('new').addEventListener('click', (e) => {
    if (e && e.currentTarget && typeof e.currentTarget.blur === 'function') e.currentTarget.blur();
    hideOverlay();
    if (state.timeMode) { state.sessionScore = 0; state.wordsSolved = 0; state.history = []; renderHistory(); }
    startNewGame(state.wordLength);
  });

  const replayBtn = $('replayBtn');
  if (replayBtn) {
    replayBtn.addEventListener('click', (e) => {
      if (e && e.currentTarget && typeof e.currentTarget.blur === 'function') e.currentTarget.blur();
      hideOverlay();
      if (state.timeMode) { state.sessionScore = 0; state.wordsSolved = 0; state.history = []; renderHistory(); }
      startNewGame(state.wordLength);
    });
  }

  lenSelect.addEventListener('change', (e) => startNewGame(e.target.value));

  const btnNormal = $('start-normal');
  if (btnNormal) btnNormal.addEventListener('click', () => {
    const len = Number(($('len-start')?.value) || 5);
    state.timeMode = false; state.countdown = false; state.marathon = false;
    state.sessionScore = 0; state.wordsSolved = 0; state.history = []; renderHistory();
    hideStartMenu(); startNewGame(len);
  });

  const btnCtm = $('start-ctm');
  if (btnCtm) btnCtm.addEventListener('click', () => {
    const len = Number(($('len-start-ctm')?.value) || 5);
    const radio = document.querySelector('input[name="ctm"]:checked');
    const val = radio ? radio.value : 'up';

    state.timeMode = true;
    if (val === 'up') { state.countdown = false; } else { state.countdown = true; state.limitMs = Number(val || 60000); }
    state.marathon = true; state.sessionScore = 0; state.wordsSolved = 0; state.history = []; renderHistory();

    hideStartMenu(); startNewGame(len);
  });
}

function boot() {
  showStartMenu();
  initGrid(); initKeyboard(); updateStats(); wireUI();
}

window.addEventListener('DOMContentLoaded', boot);

// Filets de sécurité
window.addEventListener('error', (e) => {
  try { setToast('Erreur JS : ' + (e.message || 'inconnue'), true); } catch (_) { }
});
window.addEventListener('unhandledrejection', (e) => {
  try { setToast('Promesse rejetée : ' + (e.reason?.message || e.reason || 'inconnue'), true); } catch (_) { }
});
