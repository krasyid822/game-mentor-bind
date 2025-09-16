// Mentor page script — intake, matching, results
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

const TEAM_STATE_KEY = 'mentor-team-state-v1';

document.addEventListener('DOMContentLoaded', () => {
  const screenMentor = $('#screen-mentor');
  const screenMentorResults = $('#screen-mentor-results');

  $('#btn-clear-mentor')?.addEventListener('click', () => {
    $('#mentor-codes').value = '';
    $('#mentor-roster').innerHTML = '';
  });

  $('#btn-analyze')?.addEventListener('click', () => {
    const raw = $('#mentor-codes').value.trim();
    if (!raw) { alert('Tempelkan minimal satu kode persona.'); return; }
    const lines = raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const mentees = [];
    for (const line of lines) {
      const payload = decodeShare(line);
      if (!payload) { alert('Ada kode yang tidak valid. Cek kembali.'); return; }
      if (payload.module !== 'mentee') { alert('Kode bukan dari game (mentee).'); return; }
      mentees.push({ name: payload.name || 'Mentee', results: payload.results });
    }
    renderRoster(mentees);

    const teamCount = clampInt($('#mentor-team-count').value, 1, 50);
    const teamSize = clampIntOrNull($('#mentor-team-size').value, 2, 12);
    const mentorAsLeader = $('#mentor-as-leader').checked;
    const mentorLeadScore = avgLikert(['mlead1','mlead2','mlead3']);

    const match = buildTeams({ mentees, teamCount, teamSize, mentorAsLeader, mentorLeadScore });
    renderTeams(match);

    const config = { v:1, t:Date.now(), module:'mentor', input:{ teamCount, teamSize, mentorAsLeader, mentorLeadScore }, teams: match.teams };
    const code = btoa(unescape(encodeURIComponent(JSON.stringify(config))));
    $('#team-share-code').value = code;
    try { localStorage.setItem(TEAM_STATE_KEY, JSON.stringify(config)); } catch {}

    switchScreen(screenMentor, screenMentorResults);
  });

  $('#btn-copy-team')?.addEventListener('click', async () => {
    const code = $('#team-share-code').value;
    try { await navigator.clipboard.writeText(code); alert('Kode tim disalin!'); } catch { alert('Gagal menyalin. Pilih lalu Ctrl+C.'); }
  });
  $('#btn-back-mentor')?.addEventListener('click', () => {
    switchScreen(screenMentorResults, screenMentor);
  });
});

function switchScreen(hide, show) {
  hide.classList.add('hidden');
  show.classList.remove('hidden');
}

function decodeShare(code) {
  try {
    const json = decodeURIComponent(escape(atob(code)));
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function renderRoster(mentees) {
  const el = $('#mentor-roster');
  el.innerHTML = mentees.map(m => {
    const p = m.results.perc;
    const primary = m.results.primary; const secondary = m.results.secondary;
    return `<div class="person"><div><strong>${escapeHtml(m.name)}</strong><div class="badge">${label(primary)} / ${label(secondary)}</div></div><div>${p.strategist}|${p.executor}|${p.communicator}|${p.analyst}|${p.innovator}</div></div>`;
  }).join('');
}

function clampInt(v, min, max) {
  const n = parseInt(v, 10);
  if (Number.isNaN(n)) return min;
  return Math.max(min, Math.min(max, n));
}
function clampIntOrNull(v, min, max) {
  const t = (v ?? '').toString().trim();
  if (!t) return null;
  return clampInt(t, min, max);
}
function avgLikert(names) {
  const vals = names.map(n => {
    const picked = Array.from(document.querySelectorAll(`input[name="${n}"]`)).find(i => i.checked);
    return picked ? Number(picked.value) : null;
  }).filter(v => v != null);
  if (!vals.length) return null;
  return vals.reduce((a,b)=>a+b,0)/vals.length;
}

function buildTeams({ mentees, teamCount, teamSize, mentorAsLeader, mentorLeadScore }) {
  const N = mentees.length;
  const size = teamSize || Math.max(2, Math.ceil(N / teamCount));
  const teams = Array.from({ length: teamCount }, (_, i) => ({ id: i+1, members: [], leader: null, roleCounts: initRoleCounts() }));

  const sorted = [...mentees].sort((a,b) => dominantScore(b) - dominantScore(a));

  for (const m of sorted) {
    const pr = m.results.primary;
    let best = null; let bestScore = Infinity;
    for (const t of teams) {
      const capacityPenalty = t.members.length >= size ? 1000 : t.members.length / size;
      const roleSat = t.roleCounts[pr];
      const score = roleSat + capacityPenalty;
      if (score < bestScore) { bestScore = score; best = t; }
    }
    best.members.push(m);
    best.roleCounts[m.results.primary]++;
  }

  for (const t of teams) {
    t.leader = pickLeader(t.members);
  }

  if (mentorAsLeader && mentorLeadScore && mentorLeadScore >= 3.5) {
    teams[0].leader = { name: '(Mentor)', mentor: true };
  }

  return { teams };
}

function initRoleCounts() { return { strategist:0, executor:0, communicator:0, analyst:0, innovator:0 }; }
function dominantScore(m) { const s = Object.entries(m.results.scores).sort((a,b)=>b[1]-a[1]); return s[0][1] - s[1][1]; }
function pickLeader(members) {
  if (!members.length) return null;
  let best = null; let bestScore = -1;
  for (const m of members) {
    const p = m.results.perc;
    const score = (p.strategist || 0) + (p.communicator || 0) + 0.5*(p.analyst || 0);
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best ? { name: best.name, profile: best.results } : null;
}

function renderTeams(match) {
  const container = $('#teams-container');
  container.innerHTML = match.teams.map(t => {
    const membersHtml = t.members.map(m => `<div class="member"><span>${escapeHtml(m.name)}</span><span class="badge">${label(m.results.primary)}</span></div>`).join('');
    const leaderLabel = t.leader ? (t.leader.mentor ? 'Mentor' : escapeHtml(t.leader.name)) : '-';
    return `<div class="team"><h4>Tim ${t.id} — Leader: ${leaderLabel}</h4>${membersHtml}</div>`;
  }).join('');
}

function escapeHtml(s) { return s.replace(/[&<>\"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c] || c)); }
function label(key) { return ({strategist:'Strategist',executor:'Executor',communicator:'Communicator',analyst:'Analyst',innovator:'Innovator'})[key] || key; }
