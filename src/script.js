// Mentee assessment game (v0.1)
// - lightweight, client-side only
// - no external deps

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const APP_STATE_KEY = 'mentee-game-state-v1';

const ROLES = [
  { key: 'strategist', name: 'Strategist' },
  { key: 'executor', name: 'Executor' },
  { key: 'communicator', name: 'Communicator' },
  { key: 'analyst', name: 'Analyst' },
  { key: 'innovator', name: 'Innovator' },
];

// Audio SFX (toggle-able)
const AUDIO_PREF_KEY = 'mentee-audio-enabled';
let audioEnabled = false;
let audioCtx = null;
function ensureAudio() {
  if (!audioCtx) {
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {}
  }
  return audioCtx;
}
function playTone(freq, duration = 0.12, type = 'sine', gain = 0.03) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.value = gain;
  osc.connect(g).connect(ctx.destination);
  const now = ctx.currentTime;
  osc.start(now);
  osc.stop(now + duration);
}
function sfx(kind) {
  if (!audioEnabled) return;
  if (kind === 'start') { playTone(660, 0.12, 'triangle', 0.035); setTimeout(() => playTone(880, 0.10, 'triangle', 0.03), 90); }
  else if (kind === 'tick') { playTone(440, 0.06, 'square', 0.025); }
  else if (kind === 'chime') { playTone(740, 0.10, 'sine', 0.03); setTimeout(()=>playTone(988, 0.14, 'sine', 0.03), 100); }
}

// Intuitive play stages (no questionnaire):
// 1) Rank priorities (drag & drop)
// 2) Allocate time percentages (sum=100)
// 3) Scenario pick cards
const STAGES = [
  {
    id: 'rank',
    title: 'Urutkan prioritas kerjamu',
    items: [
      { id:'plan', label:'Merancang & memetakan arah' , score:{ strategist: 3, analyst:1 } },
      { id:'deliver', label:'Menuntaskan eksekusi' , score:{ executor: 3 } },
      { id:'sync', label:'Sinkron & komunikasi tim' , score:{ communicator: 3 } },
      { id:'analyze', label:'Analisis risiko/hasil' , score:{ analyst: 3 } },
      { id:'innovate', label:'Eksperimen ide baru' , score:{ innovator: 3 } }
    ],
    render() {
      const items = this.items.map(i => `<li class="drag-item" draggable="true" data-id="${i.id}">${i.label}</li>`).join('');
      return `
        <div class="card">
          <h3>${this.title}</h3>
          <p class="badge">Tarik untuk mengurutkan dari paling penting (atas) ke kurang penting (bawah)</p>
          <ul id="rank-list" class="drag-list">${items}</ul>
        </div>
      `;
    },
    validate() { return $$('#rank-list .drag-item').length === this.items.length; },
    score(state) {
      const ids = $$('#rank-list .drag-item').map(li => li.getAttribute('data-id'));
      // higher rank = higher weight
      const n = ids.length;
      ids.forEach((id, idx) => {
        const item = this.items.find(x => x.id === id);
        if (!item) return;
        const weight = (n - idx); // top gets max weight
        applyScore(state, scale(item.score, weight));
      });
    }
  },
  {
    id: 'allocate',
    title: 'Bagikan waktu (harus 100%)',
    sliders: [
      { id:'time_plan', label:'Perencanaan', key:'strategist' },
      { id:'time_build', label:'Eksekusi', key:'executor' },
      { id:'time_comm', label:'Komunikasi', key:'communicator' },
      { id:'time_qa', label:'Analisis/Kualitas', key:'analyst' },
      { id:'time_explore', label:'Eksplorasi', key:'innovator' },
    ],
    render() {
      const rows = this.sliders.map(s => `
        <div class="slider-row">
          <div>${s.label}</div>
          <input type="range" min="0" max="100" value="0" step="5" data-key="${s.key}" class="alloc-range" />
          <div class="alloc-val">0%</div>
        </div>
      `).join('');
      return `
        <div class="card">
          <h3>${this.title}</h3>
          <div class="sliders">${rows}</div>
          <div class="sum-row"><span>Total alokasi</span> <strong id="alloc-sum">0%</strong></div>
          <p class="badge">Tip: geser sampai total tepat 100%</p>
        </div>
      `;
    },
    onMount() {
      $$('.alloc-range').forEach(r => {
        r.addEventListener('input', updateAlloc);
      });
      updateAlloc();
      function updateAlloc() {
        const ranges = $$('.alloc-range');
        let sum = 0;
        ranges.forEach(r => {
          const v = Number(r.value);
          sum += v;
          r.parentElement.querySelector('.alloc-val').textContent = `${v}%`;
        });
        const el = $('#alloc-sum');
        el.textContent = `${sum}%`;
        el.className = sum === 100 ? 'ok' : 'bad';
      }
    },
    validate() {
      const sum = $$('.alloc-range').reduce((a,r)=>a+Number(r.value),0);
      if (sum !== 100) { alert('Total harus tepat 100%.'); return false; }
      return true;
    },
    score(state) {
      $$('.alloc-range').forEach(r => {
        const key = r.getAttribute('data-key');
        const v = Number(r.value);
        // scale 0-100 to 0-5 weight
        const w = Math.round(v/20);
        applyScore(state, { [key]: w });
      });
    }
  },
  {
    id: 'scenario',
    title: 'Pilih tindakan pada skenario',
    cards: [
      { id:'sc_align', title:'Scope melebar di tengah sprint', body:'Apa fokusmu?', score:{ strategist:2, communicator:1 } },
      { id:'sc_block', title:'Ada bloker teknis di task utama', body:'Apa langkahmu?', score:{ executor:2, analyst:1 } },
      { id:'sc_data', title:'Feedback user membingungkan', body:'Apa pendekatanmu?', score:{ analyst:2, communicator:1 } },
      { id:'sc_idea', title:'Muncul ide fitur baru', body:'Bagaimana menindaklanjuti?', score:{ innovator:2, strategist:1 } },
    ],
    render() {
      const cards = this.cards.map(c => `
        <div class="card-option" data-id="${c.id}">
          <strong>${c.title}</strong>
          <div class="muted" style="color:var(--muted)">${c.body}</div>
        </div>
      `).join('');
      return `
        <div class="card">
          <h3>${this.title}</h3>
          <p class="badge">Pilih 2 kartu yang paling menggambarkan aksi favoritmu</p>
          <div id="scenario-cards" class="cards">${cards}</div>
        </div>
      `;
    },
    onMount() {
      const cards = $$('#scenario-cards .card-option');
      cards.forEach(c => c.addEventListener('click', () => {
        c.classList.toggle('selected');
        const selected = cards.filter(el => el.classList.contains('selected'));
        if (selected.length > 2) {
          // keep only last two
          const first = selected[0];
          first.classList.remove('selected');
        }
      }));
    },
    validate() {
      const c = $$('#scenario-cards .card-option.selected');
      if (c.length !== 2) { alert('Pilih tepat 2 kartu.'); return false; }
      return true;
    },
    score(state) {
      const c = $$('#scenario-cards .card-option.selected');
      c.forEach(el => {
        const id = el.getAttribute('data-id');
        const card = this.cards.find(x => x.id === id);
        if (card) applyScore(state, card.score);
      });
    }
  }
];

function radio(name, label, value, scoreMap) {
  return `
    <label class="option">
      <input type="radio" name="${name}" value="${value}" data-score='${JSON.stringify(scoreMap)}' required />
      <span>${label}</span>
    </label>
  `;
}

function checkbox(group, label, value, scoreMap) {
  return `
    <label class="option">
      <input type="checkbox" name="${group}" value="${value}" data-score='${JSON.stringify(scoreMap)}' />
      <span>${label}</span>
    </label>
  `;
}

function likert(id, label, scoreMap) {
  // 1-5 scale
  const name = id;
  const opts = [1,2,3,4,5].map(v => `
    <input type="radio" name="${name}" value="${v}" data-score='${JSON.stringify(scale(scoreMap, v))}' required />
  `).join('');
  return `
    <div class="likert">
      <label for="">${label}</label>
      ${opts}
    </div>
  `;
}

function scale(map, factor) {
  const res = {};
  Object.keys(map).forEach(k => res[k] = map[k] * Number(factor));
  return res;
}

function init() {
  const screenWelcome = $('#screen-welcome');
  const screenPlay = $('#screen-play');
  const screenResults = $('#screen-results');
  const playStageContainer = $('#play-stage-container');
  const btnStart = $('#btn-start');
  const btnPrev = $('#btn-prev');
  const btnNext = $('#btn-next');
  const toggleAudio = $('#toggle-audio');

  // Build initial stage
  let stageIndex = 0;
  renderStage();

  // audio toggle
  try {
    audioEnabled = JSON.parse(localStorage.getItem(AUDIO_PREF_KEY) || 'false');
  } catch { audioEnabled = false; }
  if (toggleAudio) toggleAudio.checked = !!audioEnabled;
  toggleAudio?.addEventListener('change', async (e) => {
    audioEnabled = !!e.target.checked;
    try { localStorage.setItem(AUDIO_PREF_KEY, JSON.stringify(audioEnabled)); } catch {}
    if (audioEnabled) {
      // resume context due to user gesture requirement
      try { await ensureAudio()?.resume(); } catch {}
      sfx('tick');
    }
  });

  // Fix: allow NIM with leading zeros and type=number or text
  btnStart.addEventListener('click', async (e) => {
    e.preventDefault();
    let name = $('#input-name').value;
    if (typeof name === 'number') name = String(name);
    name = (name || '').trim();
    if (!name) {
      alert('Masukkan NIM dulu ya.');
      $('#input-name').focus();
      return;
    }
    // mentee play
    persistState({ name, mode: 'mentee' });
    switchScreen(screenWelcome, screenPlay);
    sfx('start');
  });

  // Prevent accidental form submit on Enter in NIM field
  $('#input-name').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      btnStart.click();
    }
  });

  btnPrev.addEventListener('click', () => {
    if (stageIndex > 0) {
      stageIndex--;
      renderStage();
      sfx('tick');
    }
  });

  btnNext.addEventListener('click', () => {
    if (!validateStage(stageIndex)) return;
    if (stageIndex < STAGES.length - 1) {
      stageIndex++;
      renderStage();
      sfx('tick');
    } else {
      // compute results from play
      const results = computeResultsFromPlay();
      persistState({ results });
      renderResults(results);
      switchScreen(screenPlay, screenResults);
      sfx('chime');
    }
  });

  $('#btn-copy').addEventListener('click', async () => {
    const code = $('#share-code').value;
    try {
      await navigator.clipboard.writeText(code);
      alert('Kode disalin!');
      sfx('chime');
    } catch (e) {
      console.error(e);
      alert('Gagal menyalin. Pilih manual lalu Ctrl+C.');
      sfx('tick');
    }
  });

  $('#btn-restart').addEventListener('click', () => {
    localStorage.removeItem(APP_STATE_KEY);
    location.reload();
  });

  // no mentor UI on this page — handled in mentor.html

  function renderStage() {
    const stage = STAGES[stageIndex];
    playStageContainer.innerHTML = stage.render();
    if (stage.onMount) stage.onMount();
    const p = Math.round((stageIndex / STAGES.length) * 100);
    $('#progress-bar').style.width = `${p}%`;
    btnPrev.disabled = stageIndex === 0;
    btnNext.textContent = stageIndex === STAGES.length - 1 ? 'Selesai' : 'Lanjut';
    // enable drag events if needed
    if (stage.id === 'rank') initDrag('#rank-list');
  }

  function validateStage(i) {
    const stage = STAGES[i];
    return stage.validate ? stage.validate() : true;
  }

  // end init
}

function computeResultsFromPlay() {
  const scores = { strategist: 0, executor: 0, communicator: 0, analyst: 0, innovator: 0 };
  // Aggregate each stage's score into scores
  STAGES.forEach(stage => { if (stage.score) stage.score(scores); });

  // Normalize and derive summary
  const total = Object.values(scores).reduce((a,b) => a + b, 0) || 1;
  const perc = Object.fromEntries(Object.entries(scores).map(([k,v]) => [k, Math.round((v/total)*100)]));
  const sorted = Object.entries(scores).sort((a,b) => b[1]-a[1]);
  const primary = sorted[0][0];
  const secondary = sorted[1][0];
  const leaderPotential = (perc.strategist >= 22 && perc.communicator >= 18 && perc.analyst >= 12);
  return { scores, perc, primary, secondary, leaderPotential };
}

function applyScore(target, map) {
  Object.entries(map).forEach(([k,v]) => target[k] += Number(v));
}

function renderResults(r) {
  const name = ($('#input-name').value || 'Mentee').trim();

  $('#results-summary').innerHTML = `
    <div class="kpi">
      <div>
        <div class="badge">Profil Utama</div>
        <h3 style="margin:6px 0 0 0">${label(r.primary)} <small style="color:#94a3b8;font-weight:400">/ ${label(r.secondary)}</small></h3>
        ${r.leaderPotential ? '<div class="badge" style="border-color:#166534;color:#bbf7d0">Koordinator Alami</div>' : '<div class="badge">Kontributor Fokus</div>'}
      </div>
      <div>
        <div class="badge">Nama</div>
        <h3 style="margin:6px 0 0 0">${escapeHtml(name)}</h3>
      </div>
    </div>
  `;

  // role breakdown
  const maxPerc = Math.max(...Object.values(r.perc));
  $('#role-breakdown').innerHTML = ROLES.map(role => {
    const p = r.perc[role.key];
    const w = Math.round((p / (maxPerc || 1)) * 100);
    return `
      <div class="role">
        <div>
          <strong>${role.name}</strong>
          <div class="bar"><span style="width:${w}%"></span></div>
        </div>
        <div>${p}%</div>
      </div>
    `;
  }).join('');

  // recommendations
  $('#recommendations').innerHTML = recommendations(r.primary, r.secondary).map(li => `<div>• ${li}</div>`).join('');

  // share code
  const payload = {
    v: 1,
    t: Date.now(),
    name: name,
    module: 'mentee',
    results: r
  };
  const code = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
  $('#share-code').value = code;

  try { localStorage.setItem(APP_STATE_KEY, JSON.stringify(payload)); } catch {}
}

function label(key) { return ROLES.find(r => r.key === key)?.name || key; }

function recommendations(primary, secondary) {
  const recs = [];
  if (primary === 'strategist') {
    recs.push('Cocok membantu mapping scope dan prioritas di awal sprint.');
    recs.push('Pasangkan dengan Executor untuk memastikan ide tertuntaskan.');
  }
  if (primary === 'executor') {
    recs.push('Fokus pada kartu tugas konkret, ukur lead time & throughput.');
    recs.push('Butuh sinkron singkat rutin dengan Communicator/Strategist.');
  }
  if (primary === 'communicator') {
    recs.push('Ambil peran standup lead/penyambung kebutuhan antar role.');
    recs.push('Dampingi Strategist untuk alignment awal dan penutupan.');
  }
  if (primary === 'analyst') {
    recs.push('Define definition-of-done yang terukur; jaga kualitas rilis.');
    recs.push('Bangun dashboard sederhana untuk umpan-balik tim.');
  }
  if (primary === 'innovator') {
    recs.push('Eksplor solusi alternatif cepat, lakukan spike/prototipe.');
    recs.push('Sinkron dengan Analyst untuk menguji dampak eksperimen.');
  }
  // synergy by secondary
  if (secondary === 'communicator') recs.push('Gunakan kekuatan komunikasi untuk mempercepat unblock.');
  if (secondary === 'analyst') recs.push('Dokumentasikan metrik kecil agar progres transparan.');
  if (secondary === 'executor') recs.push('Tetapkan target harian kecil agar konsisten menutup tugas.');
  if (secondary === 'strategist') recs.push('Sediakan rencana mingguan ringkas agar tim tetap fokus.');
  if (secondary === 'innovator') recs.push('Sisihkan waktu eksplor mingguan untuk ide-ide baru.');
  return recs;
}

function escapeHtml(s) {
  return s.replace(/[&<>\"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c] || c));
}

// boot
document.addEventListener('DOMContentLoaded', init);
// Drag & drop sorting
function initDrag(listSelector) {
  const list = document.querySelector(listSelector);
  let draggingEl = null;
  list.addEventListener('dragstart', (e) => {
    const li = e.target.closest('.drag-item');
    if (!li) return;
    draggingEl = li;
    li.classList.add('dragging');
  });
  list.addEventListener('dragend', (e) => {
    if (draggingEl) draggingEl.classList.remove('dragging');
    draggingEl = null;
  });
  list.addEventListener('dragover', (e) => {
    e.preventDefault();
    const after = getDragAfterElement(list, e.clientY);
    const dragging = list.querySelector('.dragging');
    if (!dragging) return;
    if (after == null) {
      list.appendChild(dragging);
    } else {
      list.insertBefore(dragging, after);
    }
  });
  function getDragAfterElement(container, y) {
    const els = [...container.querySelectorAll('.drag-item:not(.dragging)')];
    return els.reduce((closest, child) => {
      const box = child.getBoundingClientRect();
      const offset = y - box.top - box.height / 2;
      if (offset < 0 && offset > closest.offset) {
        return { offset, element: child };
      } else {
        return closest;
      }
    }, { offset: Number.NEGATIVE_INFINITY }).element;
  }
}

function switchScreen(hide, show) {
  if (hide) hide.classList.add('hidden');
  if (show) {
    show.classList.remove('hidden');
    show.classList.add('fade-enter');
    show.addEventListener('animationend', () => show.classList.remove('fade-enter'), { once: true });
  }
}

function persistState(partial) {
  try {
    const prev = JSON.parse(localStorage.getItem(APP_STATE_KEY) || '{}');
    localStorage.setItem(APP_STATE_KEY, JSON.stringify({ ...prev, ...partial }));
  } catch {}
}

function decodeShare(code) {
  try {
    const json = decodeURIComponent(escape(atob(code)));
    return JSON.parse(json);
  } catch {
    return null;
  }
}

// mentor helpers removed from this page
