// ── CONFIG ───────────────────────────────────────────────────
const GEMINI_API_KEY = "DEIN_API_KEY";
const STORAGE_KEY    = "gym_pro_v4_0";
const WEEKDAYS       = ["So","Mo","Di","Mi","Do","Fr","Sa"];
const ENERGY_EMOJI   = ["💀","😵","😩","😔","😐","🙂","😊","💪","🔥","⚡","🚀"];

// ── STATE ────────────────────────────────────────────────────
let logs = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
let settings = JSON.parse(localStorage.getItem(STORAGE_KEY + "_s")) || {
  startWeight: 124.6, startDate: "2026-05-06", target: 97.0,
  calBudget: 2000, age: 19, height: 183, gender: "m",
  macroP: 30, macroC: 40, macroF: 30,
  exercises: { 'Push': [], 'Pull': [], 'Legs': [] }
};
// Migration: Ensure exercises exist
if (!settings.exercises) settings.exercises = { 'Push': [], 'Pull': [], 'Legs': [] };
if (!settings.exercises['Push']) settings.exercises['Push'] = [];
if (!settings.exercises['Pull']) settings.exercises['Pull'] = [];
if (!settings.exercises['Legs']) settings.exercises['Legs'] = [];
let selectedDate = getToday();
let view = 'diary', dayTab = 'overview';
let calViewYear, calViewMonth; // for modal
let macroEditOpen = false;
let modalExName = null;

// ── UTILS ────────────────────────────────────────────────────
function getToday() { return new Date().toISOString().split('T')[0]; }

function initDay(d) {
  if (!logs[d]) logs[d] = { weight:"", energy:5, meals:[], trained:false, trainDay:"", supps:false, fastfood:false, note:"", steps:0, workout:[] };
  if (!logs[d].workout) logs[d].workout = [];
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(logs));
  localStorage.setItem(STORAGE_KEY + "_s", JSON.stringify(settings));
  updateTopBar(); renderDateBar();
}

// Find previous session for a specific exercise
function getPreviousSession(exerciseName, beforeDate) {
  const sortedDates = Object.keys(logs).filter(d => d < beforeDate).sort().reverse();
  for (const date of sortedDates) {
    const ex = (logs[date].workout || []).find(w => w.name === exerciseName);
    if (ex && ex.sets && ex.sets.length > 0) return { date, sets: ex.sets };
  }
  return null;
}

function addExerciseToSplit(split, name) {
  name = name.trim();
  if (!name) return;
  if (!settings.exercises[split]) settings.exercises[split] = [];
  if (!settings.exercises[split].includes(name)) settings.exercises[split].push(name);
  save(); render();
}

function removeExerciseFromSplit(split, name) {
  settings.exercises[split] = settings.exercises[split].filter(n => n !== name);
  // Also remove from today if it came from this split
  if (logs[selectedDate]?.workout) {
    logs[selectedDate].workout = logs[selectedDate].workout.filter(w => w.name !== name);
  }
  save(); render();
}

function addWorkoutExercise(exerciseName) {
  initDay(selectedDate);
  if (!logs[selectedDate].workout.find(w => w.name === exerciseName)) {
    logs[selectedDate].workout.push({ name: exerciseName, sets: [{ reps: '', weight: '' }] });
  }
  save(); render();
}

// Auto-load all exercises from the current split into today's log (called in render)
function autoLoadSplitExercises(split) {
  if (!split || split === 'Rest') return;
  initDay(selectedDate);
  const exList = settings.exercises[split] || [];
  let changed = false;
  exList.forEach(name => {
    if (!logs[selectedDate].workout.find(w => w.name === name)) {
      logs[selectedDate].workout.push({ name, sets: [{ reps: '', weight: '' }] });
      changed = true;
    }
  });
  if (changed) save();
}

function removeWorkoutExercise(idx) {
  logs[selectedDate].workout.splice(idx, 1);
  save(); render();
}

function addSet(exerciseIdx) {
  logs[selectedDate].workout[exerciseIdx].sets.push({ reps: "", weight: "" });
  save(); render();
}

function removeSet(exIdx, setIdx) {
  logs[selectedDate].workout[exIdx].sets.splice(setIdx, 1);
  if (logs[selectedDate].workout[exIdx].sets.length === 0) removeWorkoutExercise(exIdx);
  else { save(); render(); }
}

function generateDates() {
  const dates = [], start = new Date(settings.startDate + 'T00:00:00'), today = new Date(getToday() + 'T00:00:00');
  let cur = new Date(start);
  while (cur <= today) { dates.push(cur.toISOString().split('T')[0]); cur.setDate(cur.getDate() + 1); }
  return dates;
}

function formatDate(d) {
  return new Date(d + 'T00:00:00').toLocaleDateString('de-DE', { weekday:'short', day:'numeric', month:'short' });
}

function rankClass(r) { return ({A:'rank-A',B:'rank-B',C:'rank-C',D:'rank-D',E:'rank-E'})[r]||'rank-E'; }

// ── DATE BAR ─────────────────────────────────────────────────
function renderDateBar() {
  const today = getToday(), start = settings.startDate;
  const dt = new Date(selectedDate + 'T00:00:00');
  const isToday = selectedDate === today;
  const label = isToday
    ? 'HEUTE'
    : dt.toLocaleDateString('de-DE', { weekday:'long' }).toUpperCase();
  document.getElementById('dateBarMain').textContent =
    dt.toLocaleDateString('de-DE', { day:'numeric', month:'long', year:'numeric' });
  document.getElementById('dateBarSub').textContent = label;
  document.getElementById('prevDayBtn').disabled = selectedDate <= start;
  document.getElementById('nextDayBtn').disabled = selectedDate >= today;
  document.getElementById('nextDayBtn').style.opacity = selectedDate >= today ? '.2' : '1';
  document.getElementById('prevDayBtn').style.opacity = selectedDate <= start ? '.2' : '1';
}

function shiftDay(delta) {
  const today = getToday(), start = settings.startDate;
  const cur = new Date(selectedDate + 'T00:00:00');
  cur.setDate(cur.getDate() + delta);
  const next = cur.toISOString().split('T')[0];
  if (next < start || next > today) return;
  selectedDate = next;
  renderDateBar(); render();
}

// ── CALENDAR MODAL ───────────────────────────────────────────
function openCalModal() {
  const d = new Date(selectedDate + 'T00:00:00');
  calViewYear = d.getFullYear(); calViewMonth = d.getMonth();
  renderCalGrid();
  document.getElementById('calOverlay').classList.add('open');
}
function closeCalModal() { document.getElementById('calOverlay').classList.remove('open'); }
function closeCalOnOverlay(e) { if (e.target === document.getElementById('calOverlay')) closeCalModal(); }

function shiftCalMonth(delta) {
  calViewMonth += delta;
  if (calViewMonth < 0) { calViewMonth = 11; calViewYear--; }
  if (calViewMonth > 11) { calViewMonth = 0; calViewYear++; }
  renderCalGrid();
}

function renderCalGrid() {
  const today = getToday(), start = settings.startDate;
  const startDt = new Date(start + 'T00:00:00');
  const todayDt = new Date(today + 'T00:00:00');
  const MONTHS_DE = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
  document.getElementById('calMonthLabel').textContent = MONTHS_DE[calViewMonth] + ' ' + calViewYear;

  // Disable prev if month is before or at start month
  const viewFirst = new Date(calViewYear, calViewMonth, 1);
  const startFirst = new Date(startDt.getFullYear(), startDt.getMonth(), 1);
  const todayFirst = new Date(todayDt.getFullYear(), todayDt.getMonth(), 1);
  document.getElementById('calPrevMonth').disabled = viewFirst <= startFirst;
  document.getElementById('calNextMonth').disabled = viewFirst >= todayFirst;

  // Build grid — week starts Monday
  const firstOfMonth = new Date(calViewYear, calViewMonth, 1);
  const lastOfMonth  = new Date(calViewYear, calViewMonth + 1, 0);
  // Monday = 0 offset: (getDay() + 6) % 7
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const totalDays = lastOfMonth.getDate();

  let cells = '';
  // empty cells before first
  for (let i = 0; i < startOffset; i++) cells += `<div class="cal-cell empty"></div>`;

  for (let d = 1; d <= totalDays; d++) {
    const dateStr = `${calViewYear}-${String(calViewMonth+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const isDisabled = dateStr < start || dateStr > today;
    const isSel   = dateStr === selectedDate;
    const isT     = dateStr === today;
    const hasEnt  = logs[dateStr] && (logs[dateStr].weight || (logs[dateStr].meals||[]).length);
    const dot     = hasEnt ? `<div class="cal-cell-dot"></div>` : '';
    cells += `<button class="cal-cell ${isSel?'selected':''} ${isT&&!isSel?'is-today':''} ${isDisabled?'disabled':''} ${hasEnt&&!isSel?'has-entry':''}"
      onclick="selectDate('${dateStr}'); closeCalModal()">
      <span class="cal-cell-num">${d}</span>${dot}
    </button>`;
  }
  document.getElementById('calGrid').innerHTML = cells;
}

function selectDate(d) { selectedDate = d; renderDateBar(); render(); }

// ── EXERCISE MODAL ────────────────────────────────────────────
function openExerciseModal(exName) {
  modalExName = exName;
  renderExerciseModal();
  requestAnimationFrame(() =>
    document.getElementById('exModalOverlay').classList.add('open')
  );
}

function closeExerciseModal() {
  document.getElementById('exModalOverlay').classList.remove('open');
  modalExName = null;
}

function closeExOnOverlay(e) {
  if (e.target === document.getElementById('exModalOverlay')) closeExerciseModal();
}

function getModalExIdx() {
  if (!modalExName) return -1;
  return (logs[selectedDate]?.workout || []).findIndex(w => w.name === modalExName);
}

function addSetModal() {
  const ei = getModalExIdx();
  if (ei === -1) return;
  logs[selectedDate].workout[ei].sets.push({ reps: '', weight: '' });
  save(); render();
}

function removeSetModal(setIdx) {
  const ei = getModalExIdx();
  if (ei === -1) return;
  logs[selectedDate].workout[ei].sets.splice(setIdx, 1);
  if (logs[selectedDate].workout[ei].sets.length === 0) {
    removeWorkoutExercise(ei);
    closeExerciseModal();
    return;
  }
  save(); render();
}

// Reuse the same chart style as buildChart() but for one exercise's max weight
function buildExerciseChart(exName) {
  const sessions = Object.keys(logs).sort()
    .map(d => {
      const ex = (logs[d].workout || []).find(w => w.name === exName);
      if (!ex || !ex.sets || !ex.sets.some(s => parseFloat(s.weight) > 0)) return null;
      return { d, w: Math.max(...ex.sets.map(s => parseFloat(s.weight) || 0)) };
    })
    .filter(Boolean);

  if (sessions.length < 2) {
    return '<div class="empty"><span class="empty-icon">📈</span>Mehr Sessions nötig</div>';
  }

  const allW = sessions.map(s => s.w);
  const minV = Math.min(...allW) - 0.5, maxV = Math.max(...allW) + 0.5;
  const W = 100, H = 100;
  const toP = (s, i, arr) => `${(i/(arr.length-1))*W},${H-((s.w-minV)/(maxV-minV))*H}`;
  const rawPts = sessions.map(toP).join(' ');
  const area   = rawPts + ` ${W},${H} 0,${H}`;
  const li = sessions.length - 1;
  const lcx = (li / li) * W, lcy = H - ((sessions[li].w - minV) / (maxV - minV)) * H;
  const gained = (sessions[li].w - sessions[0].w).toFixed(1);
  const gainColor = gained >= 0 ? 'var(--green)' : 'var(--red)';
  const gainSign  = gained >= 0 ? '+' : '';

  return `
    <div class="ex-chart-wrap">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" style="width:100%;height:110px">
        <defs><linearGradient id="excg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--green)" stop-opacity=".12"/>
          <stop offset="100%" stop-color="var(--green)" stop-opacity="0"/>
        </linearGradient></defs>
        <polygon points="${area}" fill="url(#excg)"/>
        <polyline points="${rawPts}" fill="none" stroke="var(--green)" stroke-width="2.5"
          vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".4"/>
        <polyline points="${rawPts}" fill="none" stroke="var(--green)" stroke-width="2.5"
          vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="${lcx}" cy="${lcy}" r="2.5" fill="var(--green)" vector-effect="non-scaling-stroke"/>
        <circle cx="${lcx}" cy="${lcy}" r="5"   fill="var(--green)" fill-opacity=".2" vector-effect="non-scaling-stroke"/>
      </svg>
      <div class="ex-chart-meta">
        <span class="ex-chart-meta-start">${sessions[0].w} kg · ${sessions.length} Sessions</span>
        <span class="ex-chart-gain" style="color:${gainColor}">${gainSign}${gained} kg</span>
        <span class="ex-chart-meta-end">${sessions[li].w} kg MAX</span>
      </div>
    </div>`;
}

function renderExerciseModal() {
  const el = document.getElementById('exModalContent');
  if (!el || !modalExName) return;

  const ei = getModalExIdx();
  const sets = ei !== -1 ? (logs[selectedDate].workout[ei].sets || []) : [];
  const prev = getPreviousSession(modalExName, selectedDate);
  const prevSets = prev ? prev.sets : [];

  const setRows = sets.map((set, i) => {
    const pw = prevSets[i] ? parseFloat(prevSets[i].weight) || 0 : 0;
    const cw = parseFloat(set.weight) || 0;
    const diff = pw > 0 && cw > 0 ? cw - pw : null;
    const diffHtml = diff !== null
      ? `<span class="ex-set-diff" style="color:${diff > 0 ? 'var(--green)' : diff < 0 ? 'var(--red)' : 'var(--muted2)'}">
           ${diff > 0 ? '+' : ''}${diff.toFixed(1)}
         </span>`
      : '<span class="ex-set-diff"></span>';
    const safeDate = selectedDate;
    return `
      <div class="ex-set-row" style="animation-delay:${i*0.04}s">
        <span class="ex-set-num">S${i+1}</span>
        <div class="ex-set-input-group">
          <input type="number" class="ex-set-big-inp" inputmode="numeric" placeholder="—" value="${set.reps}"
            onchange="const ei=getModalExIdx();if(ei!==-1){logs['${safeDate}'].workout[ei].sets[${i}].reps=this.value;save();render();}">
          <span class="ex-set-unit-label">reps</span>
          <span class="ex-set-sep">×</span>
          <input type="number" class="ex-set-big-inp" inputmode="decimal" step="0.5" placeholder="—" value="${set.weight}"
            onchange="const ei=getModalExIdx();if(ei!==-1){logs['${safeDate}'].workout[ei].sets[${i}].weight=this.value;save();render();}">
          <span class="ex-set-unit-label">kg</span>
        </div>
        ${diffHtml}
        <button class="ex-set-del" onclick="removeSetModal(${i})">✕</button>
      </div>`;
  }).join('');

  const prevHtml = prev
    ? `<div class="ex-prev-info">⏱ Zuletzt ${new Date(prev.date+'T00:00:00').toLocaleDateString('de-DE',{day:'numeric',month:'short'})}: ${prev.sets.map(s=>`${s.reps||'?'}×${s.weight||'?'}kg`).join(' · ')}</div>`
    : `<div class="ex-prev-info" style="color:var(--muted)">🆕 Erste Session für diese Übung</div>`;

  el.innerHTML = `
    <div class="ex-modal-handle"></div>
    <div class="ex-modal-header">
      <div>
        <span class="ex-modal-title">${modalExName}</span>
        <span class="ex-modal-subtitle">${formatDate(selectedDate)}</span>
      </div>
      <button class="ex-modal-close" onclick="closeExerciseModal()">✕</button>
    </div>
    <div class="ex-modal-body">
      <div class="ex-panel-sets">
        <div class="ex-panel-label">HEUTIGE SÄTZE</div>
        ${prevHtml}
        <div class="ex-sets-list">
          ${sets.length === 0 ? '<div class="ex-sets-empty">Noch keine Sätze — unten hinzufügen</div>' : setRows}
        </div>
        <button class="ex-add-set-btn" onclick="addSetModal()">+ SATZ HINZUFÜGEN</button>
      </div>
      <div class="ex-panel-chart">
        <div class="ex-panel-label">MAX. GEWICHT — ALLE SESSIONS</div>
        ${buildExerciseChart(modalExName)}
      </div>
    </div>`;
}


// ── STREAK ───────────────────────────────────────────────────
function calcStreak() {
  let streak = 0, cursor = new Date(getToday() + 'T00:00:00');
  if (!logs[getToday()] || !logs[getToday()].weight) cursor.setDate(cursor.getDate() - 1);
  for (let i = 0; i < 400; i++) {
    const key = cursor.toISOString().split('T')[0];
    if (logs[key] && logs[key].weight) { streak++; cursor.setDate(cursor.getDate() - 1); }
    else break;
  }
  return streak;
}

// ── LATEST WEIGHT AT DATE ────────────────────────────────────
function weightAt(date) {
  const keys = Object.keys(logs).sort().filter(k => k <= date);
  for (let i = keys.length - 1; i >= 0; i--) {
    if (logs[keys[i]].weight) return parseFloat(logs[keys[i]].weight);
  }
  return settings.startWeight;
}

// ── CALORIE BURN (BMR + Steps + Training) ───────────────────
function calcBurn(date) {
  initDay(date);
  const d = logs[date], w = weightAt(date);
  const steps   = parseInt(d.steps) || 0;
  const trained = d.trained && d.trainDay !== 'Rest';
  const bmr = settings.gender === 'f'
    ? Math.round((10*w)+(6.25*settings.height)-(5*settings.age)-161)
    : Math.round((10*w)+(6.25*settings.height)-(5*settings.age)+5);
  const baseBurn  = Math.round(bmr * 1.2);
  const stepCals  = Math.round(steps * (w / 70) * 0.038);
  const trainCals = trained ? 350 : 0;
  return { bmr, baseBurn, stepCals, trainCals, totalBurn: baseBurn + stepCals + trainCals };
}

// ── MOVING AVERAGE ───────────────────────────────────────────
function movingAvg(data, win = 7) {
  return data.map((pt, i) => {
    const sl = data.slice(Math.max(0, i - win + 1), i + 1);
    return { d: pt.d, w: parseFloat((sl.reduce((s,p) => s+p.w, 0) / sl.length).toFixed(2)) };
  });
}

function updateTopBar() {
  document.getElementById("topStartVal").textContent = settings.startWeight.toFixed(1) + " KG";
  const s = calcStreak();
  document.getElementById("topStreak").textContent = s >= 2 ? (s >= 14 ? "🔥🔥" : "🔥") + " " + s : "";
}

// ── NAV ──────────────────────────────────────────────────────
function switchView(v) {
  view = v;
  ['diary','history','stats','settings'].forEach(n => {
    const el = document.getElementById('nav-' + n);
    if (el) el.classList.toggle('active', n === v);
  });
  const isDiary = v === 'diary';
  document.getElementById("calWrap").style.display   = isDiary ? '' : 'none';
  document.getElementById("dayTabsEl").style.display = isDiary ? '' : 'none';
  document.getElementById("scroll").scrollTop = 0;
  render();
}

function switchDayTab(t) {
  dayTab = t;
  ['overview','food','notes'].forEach(n =>
    document.getElementById('dt-' + n).classList.toggle('active', n === t));
  document.getElementById("scroll").scrollTop = 0;
  render();
}

// ── AI ───────────────────────────────────────────────────────
async function analyzeFood() {
  const input = document.getElementById("foodInput");
  if (!input.value.trim()) return;
  const btn = document.getElementById("analyzeBtn");
  btn.innerHTML = '<span class="spinner"></span>ANALYSE…'; btn.disabled = true;
  const prompt = `Analysiere: "${input.value}". Gib NUR JSON zurück (kein Markdown): {"name":"..","cals":0,"p":0,"c":0,"f":0,"rank":"A"}`;
  try {
    const res  = await fetch(`https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      { method:"POST", headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ contents:[{ parts:[{ text:prompt }] }] }) });
    const data = await res.json();
    const result = JSON.parse(data.candidates[0].content.parts[0].text.replace(/```json|```/g,"").trim());
    initDay(selectedDate); logs[selectedDate].meals.push(result);
    input.value = ""; save(); render(); showToast("✓ Mahlzeit gespeichert");
  } catch(e) { showToast("❌ Fehler – API-Key prüfen"); }
  btn.innerHTML = "ANALYSIEREN"; btn.disabled = false;
}

async function runMicroAnalysis() {
  const allMeals = Object.values(logs).flatMap(d => (d.meals||[]).map(m => m.name)).join(", ");
  if (!allMeals) { showToast("Noch keine Mahlzeiten"); return; }
  showToast("⌛ KI analysiert…");
  try {
    const res  = await fetch(`https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      { method:"POST", headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ contents:[{ parts:[{ text:`Analysiere diese Mahlzeiten: "${allMeals}". Welche Mikronährstoffe fehlen? 2-3 kurze deutsche Sätze.` }] }] }) });
    const data = await res.json();
    alert("🔬 MIKRO-CHECK\n\n" + data.candidates[0].content.parts[0].text);
  } catch(e) { showToast("❌ API-Fehler"); }
}

function deleteMeal(idx) {
  initDay(selectedDate); logs[selectedDate].meals.splice(idx, 1); save(); render();
}

// ── CHART ────────────────────────────────────────────────────
function buildChart(data) {
  if (data.length < 2) return `<div class="empty"><span class="empty-icon">📈</span>Mehr Daten nötig</div>`;
  const avg  = movingAvg(data, 7);
  const allW = [...data.map(d=>d.w), ...avg.map(d=>d.w)];
  const minV = Math.min(...allW) - 0.3, maxV = Math.max(...allW) + 0.3;
  const W = 100, H = 100;
  const toP = (d,i,arr) => `${(i/(arr.length-1))*W},${H-((d.w-minV)/(maxV-minV))*H}`;
  const rawPts = data.map(toP).join(" "), avgPts = avg.map(toP).join(" ");
  const area   = rawPts + ` ${W},${H} 0,${H}`;
  const li = avg.length-1, lcx = (li/(avg.length-1))*W, lcy = H-((avg[li].w-minV)/(maxV-minV))*H;
  return `
    <div class="chart-wrap" style="height:130px">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" style="width:100%;height:120px">
        <defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--green)" stop-opacity=".12"/>
          <stop offset="100%" stop-color="var(--green)" stop-opacity="0"/>
        </linearGradient></defs>
        <polygon points="${area}" fill="url(#cg)"/>
        <polyline points="${rawPts}" fill="none" stroke="var(--green)" stroke-width="1"
          stroke-opacity=".3" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline points="${avgPts}" fill="none" stroke="var(--green)" stroke-width="2.5"
          vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="${lcx}" cy="${lcy}" r="2.5" fill="var(--green)" vector-effect="non-scaling-stroke"/>
        <circle cx="${lcx}" cy="${lcy}" r="5"   fill="var(--green)" fill-opacity=".2" vector-effect="non-scaling-stroke"/>
      </svg>
      <div style="display:flex;justify-content:space-between;margin-top:4px">
        <span style="font-size:8px;color:var(--muted)">${data[0].w} kg</span>
        <div style="display:flex;align-items:center;gap:10px">
          <span style="font-size:8px;color:rgba(57,217,138,.5);display:flex;align-items:center;gap:3px"><svg width="12" height="4"><line x1="0" y1="2" x2="12" y2="2" stroke="var(--green)" stroke-opacity=".4" stroke-width="1.5"/></svg>RAW</span>
          <span style="font-size:8px;color:var(--green);display:flex;align-items:center;gap:3px"><svg width="12" height="4"><line x1="0" y1="2" x2="12" y2="2" stroke="var(--green)" stroke-width="2.5"/></svg>7T-Ø</span>
        </div>
        <span style="font-size:8px;color:var(--muted)">${data[data.length-1].w} kg</span>
      </div>
    </div>`;
}

// ── TOAST ────────────────────────────────────────────────────
function showToast(msg) {
  const t = document.getElementById("toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(t._to); t._to = setTimeout(() => t.classList.remove("show"), 2200);
}

// ── RENDER ───────────────────────────────────────────────────
function render() {
  const el = document.getElementById("scroll");
  try {
    // Scroll reset removed to prevent jumping when interacting

    // ─ DIARY ─────────────────────────────────────────────────
    if (view === 'diary') {
      initDay(selectedDate);
      const l = logs[selectedDate], burn = calcBurn(selectedDate);
      const dateLabel = formatDate(selectedDate) + (selectedDate === getToday() ? ' · HEUTE' : '');

      if (dayTab === 'overview') {
        const eaten = (l.meals||[]).reduce((s,m)=>s+(m.cals||0),0);
        const totP  = (l.meals||[]).reduce((s,m)=>s+(m.p||0),0);
        const totC  = (l.meals||[]).reduce((s,m)=>s+(m.c||0),0);
        const totF  = (l.meals||[]).reduce((s,m)=>s+(m.f||0),0);
        const budget = settings.calBudget, remain = budget - eaten, isOver = eaten > budget;
        const pctE = Math.min(1, eaten / (budget||1));
        const tP = Math.max(1, Math.round(budget*(settings.macroP/100)/4));
        const tC = Math.max(1, Math.round(budget*(settings.macroC/100)/4));
        const tF = Math.max(1, Math.round(budget*(settings.macroF/100)/9));
        const R=60, sW=10, C=2*Math.PI*R, arc=(pctE*C).toFixed(1), gap=Math.max(0,C-arc).toFixed(1);
        const ringColor = isOver ? 'var(--red)' : pctE>.85 ? 'var(--amber)' : 'var(--green)';
        const deficit = burn.totalBurn - eaten;

        el.innerHTML = `
          <p class="sec">${dateLabel}</p>

          <div class="card">
            <div class="donut-wrap">
              <svg width="162" height="162" viewBox="0 0 162 162">
                <circle cx="81" cy="81" r="${R}" fill="none" stroke="var(--bg4)" stroke-width="${sW}"/>
                <circle cx="81" cy="81" r="${R}" fill="none" stroke="${ringColor}" stroke-width="${sW}"
                  stroke-dasharray="${arc} ${gap}" stroke-dashoffset="${(C/4).toFixed(1)}"
                  stroke-linecap="round" style="transition:stroke-dasharray .9s cubic-bezier(.22,1,.36,1)"/>
                <text x="81" y="74" class="donut-cal-num">${isOver?'+':''}${Math.abs(remain)}</text>
                <text x="81" y="95" class="donut-cal-lbl">${isOver?'ÜBER BUDGET':'VERBLEIBEND'}</text>
              </svg>
              <div class="donut-bottom">
                <div class="d-stat"><span class="d-stat-val" style="color:var(--amber)">${eaten}</span><span class="d-stat-lbl">GEGESSEN</span></div>
                <div class="d-stat"><span class="d-stat-val" style="color:var(--blue)">${budget}</span><span class="d-stat-lbl">BUDGET</span></div>
                <div class="d-stat"><span class="d-stat-val" style="color:${deficit>=0?'var(--green)':'var(--red)'}">${deficit>=0?'−'+deficit:'+'+Math.abs(deficit)}</span><span class="d-stat-lbl">DEFIZIT</span></div>
              </div>
            </div>

            <div class="macro-section">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:11px;cursor:pointer;"
                onclick="macroEditOpen=!macroEditOpen; render()">
                <span style="font-size:7px;letter-spacing:3px;color:var(--muted);text-transform:uppercase;">MAKROZIELE</span>
                <span style="font-size:9px;color:var(--muted2);letter-spacing:1px;">
                  P${settings.macroP}% · C${settings.macroC}% · F${settings.macroF}%
                  <span style="color:var(--muted);margin-left:4px;">${macroEditOpen?'▲':'▼'}</span>
                </span>
              </div>

              ${macroEditOpen ? `
              <div class="macro-edit-panel">
                <div class="macro-edit-row">
                  <span class="macro-edit-lbl" style="color:var(--blue)">P</span>
                  <input type="range" class="macro-edit-slider sp" min="10" max="60" value="${settings.macroP}"
                    oninput="settings.macroP=parseInt(this.value);
                      const s=(settings.macroP+settings.macroC+settings.macroF);
                      this.closest('.macro-edit-panel').querySelector('#msum').textContent=s+'%';
                      this.closest('.macro-edit-panel').querySelector('#msum').style.color=s===100?'var(--muted)':'var(--amber)';
                      this.closest('.macro-edit-panel').querySelector('#mp').textContent=settings.macroP+'%';
                      localStorage.setItem('${STORAGE_KEY}_s',JSON.stringify(settings)); render()">
                  <span class="macro-edit-num" style="color:var(--blue)" id="mp">${settings.macroP}%</span>
                </div>
                <div class="macro-edit-row">
                  <span class="macro-edit-lbl" style="color:var(--amber)">C</span>
                  <input type="range" class="macro-edit-slider sc" min="10" max="70" value="${settings.macroC}"
                    oninput="settings.macroC=parseInt(this.value);
                      const s=(settings.macroP+settings.macroC+settings.macroF);
                      this.closest('.macro-edit-panel').querySelector('#msum').textContent=s+'%';
                      this.closest('.macro-edit-panel').querySelector('#msum').style.color=s===100?'var(--muted)':'var(--amber)';
                      this.closest('.macro-edit-panel').querySelector('#mc').textContent=settings.macroC+'%';
                      localStorage.setItem('${STORAGE_KEY}_s',JSON.stringify(settings)); render()">
                  <span class="macro-edit-num" style="color:var(--amber)" id="mc">${settings.macroC}%</span>
                </div>
                <div class="macro-edit-row">
                  <span class="macro-edit-lbl" style="color:var(--red)">F</span>
                  <input type="range" class="macro-edit-slider sf" min="10" max="50" value="${settings.macroF}"
                    oninput="settings.macroF=parseInt(this.value);
                      const s=(settings.macroP+settings.macroC+settings.macroF);
                      this.closest('.macro-edit-panel').querySelector('#msum').textContent=s+'%';
                      this.closest('.macro-edit-panel').querySelector('#msum').style.color=s===100?'var(--muted)':'var(--amber)';
                      this.closest('.macro-edit-panel').querySelector('#mf').textContent=settings.macroF+'%';
                      localStorage.setItem('${STORAGE_KEY}_s',JSON.stringify(settings)); render()">
                  <span class="macro-edit-num" style="color:var(--red)" id="mf">${settings.macroF}%</span>
                </div>
                <div class="macro-sum-hint" id="msum"
                  style="color:${(settings.macroP+settings.macroC+settings.macroF)===100?'var(--muted)':'var(--amber)'}">
                  ${settings.macroP+settings.macroC+settings.macroF}%
                </div>
              </div>` : ''}

              <div class="macro-row" style="margin-top:${macroEditOpen?'11px':'0'}">
                <span class="ml ml-p">P</span>
                <div class="mtrack"><div class="mfill mfill-p" style="width:${Math.min(100,(totP/tP)*100).toFixed(1)}%"></div></div>
                <span class="mpct" style="color:var(--blue)">${Math.min(999,Math.round((totP/tP)*100)||0)}%</span>
                <span class="mnums"><b>${totP}g</b>&nbsp;/&nbsp;${tP}g</span>
              </div>
              <div class="macro-row">
                <span class="ml ml-c">C</span>
                <div class="mtrack"><div class="mfill mfill-c" style="width:${Math.min(100,(totC/tC)*100).toFixed(1)}%"></div></div>
                <span class="mpct" style="color:var(--amber)">${Math.min(999,Math.round((totC/tC)*100)||0)}%</span>
                <span class="mnums"><b>${totC}g</b>&nbsp;/&nbsp;${tC}g</span>
              </div>
              <div class="macro-row">
                <span class="ml ml-f">F</span>
                <div class="mtrack"><div class="mfill mfill-f" style="width:${Math.min(100,(totF/tF)*100).toFixed(1)}%"></div></div>
                <span class="mpct" style="color:var(--red)">${Math.min(999,Math.round((totF/tF)*100)||0)}%</span>
                <span class="mnums"><b>${totF}g</b>&nbsp;/&nbsp;${tF}g</span>
              </div>
            </div>
          </div>

          <p class="sec">GEWICHT</p>
          <div class="card">
            <span class="card-label">KÖRPERGEWICHT</span>
            <div class="weight-big-row">
              <input type="number" class="weight-big-input" value="${l.weight}" placeholder="--.-" step="0.1"
                onchange="logs['${selectedDate}'].weight=this.value; save()">
              <span class="weight-unit">kg</span>
            </div>
          </div>

          <p class="sec">SCHRITTE & VERBRAUCH</p>
          <div class="card">
            <span class="card-label">SCHRITTE HEUTE</span>
            <div class="steps-row">
              <span class="steps-icon">👟</span>
              <input type="number" class="steps-input" inputmode="numeric"
                value="${l.steps||''}" placeholder="0"
                oninput="logs['${selectedDate}'].steps=parseInt(this.value)||0; save(); render()">
            </div>
            ${(l.steps||0)>0 ? `<p class="steps-cals">≈ ${burn.stepCals} kcal aus ${Number(l.steps).toLocaleString('de')} Schritten</p>` : ''}
            <div class="burn-breakdown">
              <div class="burn-row"><span class="burn-label">Grundumsatz (BMR)</span><span class="burn-val">${burn.bmr} kcal</span></div>
              <div class="burn-row"><span class="burn-label">Basis-Aktivität</span><span class="burn-val">${burn.baseBurn - burn.bmr} kcal</span></div>
              <div class="burn-row"><span class="burn-label">👟 Schritte (NEAT)</span><span class="burn-val" style="color:var(--blue)">${burn.stepCals>0?'+':''}${burn.stepCals} kcal</span></div>
              ${burn.trainCals>0?`<div class="burn-row"><span class="burn-label">🏋️ Training (${l.trainDay})</span><span class="burn-val" style="color:var(--purple)">+${burn.trainCals} kcal</span></div>`:''}
              <div class="burn-row burn-row-total"><span class="burn-label">Gesamtverbrauch</span><span class="burn-val" style="color:var(--green)">${burn.totalBurn} kcal</span></div>
            </div>
            <div class="deficit-badge ${deficit>=0?'good':'bad'}">
              ${deficit>=0 ? `↓ ${deficit} kcal Defizit — auf Kurs!` : `↑ ${Math.abs(deficit)} kcal Überschuss`}
            </div>
          </div>

          <p class="sec">WOHLBEFINDEN</p>
          <div class="card" style="margin-bottom:22px">
            <span class="card-label">ENERGIELEVEL — ${ENERGY_EMOJI[l.energy||5]} ${l.energy||5}/10</span>
            <div class="energy-row">
              <span class="energy-emoji">${ENERGY_EMOJI[l.energy||5]}</span>
              <input type="range" min="0" max="10" value="${l.energy||5}"
                oninput="logs['${selectedDate}'].energy=parseInt(this.value); save(); render()">
              <span class="energy-val">${l.energy||5}</span>
            </div>
          </div>`;

      } else if (dayTab === 'food') {
        const meals = l.meals||[], totCal = meals.reduce((s,m)=>s+(m.cals||0),0);
        const totP  = meals.reduce((s,m)=>s+(m.p||0),0);
        const totC  = meals.reduce((s,m)=>s+(m.c||0),0);
        const totF  = meals.reduce((s,m)=>s+(m.f||0),0);
        el.innerHTML = `
          <p class="sec">MAHLZEIT HINZUFÜGEN</p>
          <div class="card">
            <span class="card-label">WAS HAST DU GEGESSEN?</span>
            <input id="foodInput" class="input-field" type="text" inputmode="text"
              placeholder="z.B. 300g Hähnchenbrust mit Reis…">
            <button class="btn-primary" id="analyzeBtn" onclick="analyzeFood()">ANALYSIEREN</button>
          </div>
          ${meals.length ? `
          <p class="sec">MAHLZEITEN — ${totCal} KCAL</p>
          <div class="macro-chips-row">
            <div class="macro-chip-box"><span class="mchip-val" style="color:var(--blue)">${totP}g</span><span class="mchip-lbl">PROTEIN</span></div>
            <div class="macro-chip-box"><span class="mchip-val" style="color:var(--amber)">${totC}g</span><span class="mchip-lbl">CARBS</span></div>
            <div class="macro-chip-box"><span class="mchip-val" style="color:var(--red)">${totF}g</span><span class="mchip-lbl">FAT</span></div>
          </div>
          <div class="card" style="margin-bottom:14px">
            ${meals.map((m,i) => `
              <div class="meal-item">
                <div class="meal-r1"><span class="meal-name">${m.name}</span><span class="meal-cals">${m.cals} kcal</span></div>
                <div class="meal-r2">
                  <span class="macro-chip">P <b>${m.p}g</b></span>
                  <span class="macro-chip">C <b>${m.c}g</b></span>
                  <span class="macro-chip">F <b>${m.f}g</b></span>
                  <span class="meal-rank ${rankClass(m.rank)}">${m.rank}</span>
                </div>
                <button class="del-btn" onclick="deleteMeal(${i})">✕</button>
              </div>`).join("")}
          </div>` : `
          <div class="card" style="margin:0 13px 14px">
            <div class="empty"><span class="empty-icon">🍽️</span>Noch nichts eingetragen</div>
          </div>`}
          <div style="margin:0 13px 22px">
            <button class="btn-secondary" onclick="runMicroAnalysis()">🔬 KI-MIKRONÄHRSTOFF-CHECK</button>
          </div>`;

      } else if (dayTab === 'notes') {
        const split = l.trainDay || "";
        const exercises = settings.exercises[split] || [];
        autoLoadSplitExercises(split);
        const todayWorkout = l.workout || [];

        el.innerHTML = `
          <p class="sec">SPLIT AUSWÄHLEN — ${dateLabel}</p>
          <div class="card">
            <div class="pill-group">
              ${['Push','Pull','Legs','Rest'].map(t=>`
                <button type="button" class="pill ${l.trainDay===t?'active':''}" onclick="
                  logs['${selectedDate}'].trainDay=(logs['${selectedDate}'].trainDay==='${t}'?'':'${t}');
                  logs['${selectedDate}'].trained=!!logs['${selectedDate}'].trainDay&&logs['${selectedDate}'].trainDay!=='Rest';
                  save(); render()">${t}</button>`).join("")}
            </div>
            
            ${(split && split !== 'Rest') ? `
              <div class="split-ex-list">
                ${exercises.map(ex => {
                  const safeEx = ex.replace(/'/g, "\\'").replace(/"/g, '&quot;');
                  return `
                  <div class="split-ex-item">
                    <span>${ex}</span>
                    <button type="button" class="split-ex-rm" onclick="removeExerciseFromSplit('${split}', '${safeEx}')">✕</button>
                  </div>
                `}).join("")}
              </div>
              <div class="ex-mgr-row">
                <input type="text" id="newExName" class="input-field ex-mgr-input" placeholder="Neue Übung für ${split}...">
                <button type="button" class="btn-primary ex-mgr-btn" onclick="addExerciseToSplit('${split}', document.getElementById('newExName').value)">+ ÜBUNG</button>
              </div>
            ` : ''}
          </div>

          ${todayWorkout.length > 0 ? `
            <p class="sec">HEUTIGES TRAINING</p>
            <div class="card" id="workoutCardList">
              ${todayWorkout.map((ex, exIdx) => {
                const prev = getPreviousSession(ex.name, selectedDate);
                const doneSets = ex.sets.filter(s => s.reps || s.weight);
                const setsChips = doneSets.length
                  ? doneSets.map((s,i) => `<span class="ex-summary-chip">S${i+1}: ${s.reps||'?'}×${s.weight||'?'}kg</span>`).join('')
                  : `<span class="ex-chip-empty">Tippen zum Eintragen →</span>`;
                const prevMaxW = prev ? Math.max(...prev.sets.map(s=>parseFloat(s.weight)||0)) : null;
                const safeExName = ex.name.replace(/&/g,'&amp;').replace(/"/g,'&quot;');

                return `
                  <div class="workout-ex-card-summary" data-exname="${safeExName}">
                    <div class="workout-ex-header">
                      <div style="display:flex;align-items:center;gap:8px">
                        <span class="workout-ex-name">${ex.name}</span>
                        ${doneSets.length ? `<span class="ex-sets-count-badge">${doneSets.length} SÄTZE</span>` : ''}
                      </div>
                      <div style="display:flex;align-items:center;gap:8px">
                        ${prevMaxW ? `<span style="font-size:8px;color:var(--muted2);letter-spacing:1px">PREV ${prevMaxW}kg</span>` : ''}
                        <button type="button" class="set-del-btn" data-delex="${exIdx}">✕</button>
                      </div>
                    </div>
                    <div class="ex-summary-chips">${setsChips}</div>
                    <div class="ex-open-hint">📝 SÄTZE EINTRAGEN</div>
                  </div>
                `;
              }).join("")}
            </div>
          ` : ''}

          <p class="sec">TRACKING & NOTIZEN</p>
          <div class="toggle-pair">
            <div class="toggle-card ${l.supps?'on-green':''}"
              onclick="logs['${selectedDate}'].supps=!logs['${selectedDate}'].supps; save(); render()">
              <span class="tc-icon">💊</span>
              <span class="tc-label">Supplements</span>
              <span class="tc-state" style="color:${l.supps?'var(--green)':'var(--muted)'}">${l.supps?'GENOMMEN':'NEIN'}</span>
            </div>
            <div class="toggle-card ${l.fastfood?'on-red':''}"
              onclick="logs['${selectedDate}'].fastfood=!logs['${selectedDate}'].fastfood; save(); render()">
              <span class="tc-icon">🍔</span>
              <span class="tc-label">Fast Food</span>
              <span class="tc-state" style="color:${l.fastfood?'var(--red)':'var(--muted)'}">${l.fastfood?'⚠ JA':'NEIN'}</span>
            </div>
          </div>
          <div class="card" style="margin-bottom:22px">
            <textarea class="input-field note-area" placeholder="Wie war der Tag? Besonderheiten…"
              onchange="logs['${selectedDate}'].note=this.value; save()">${l.note||''}</textarea>
          </div>`;
      }

    // ─ HISTORY ───────────────────────────────────────────────
    } else if (view === 'history') {
      const days = Object.keys(logs).sort().reverse();
      el.innerHTML = `
        <div style="margin:12px 13px 6px">
          <button class="btn-secondary" onclick="runMicroAnalysis()">🔬 KI-MIKRONÄHRSTOFF-CHECK</button>
        </div>
        <p class="sec">VERLAUF — ${days.length} TAGE</p>
        ${days.length ? days.map((day, idx) => {
          const e = logs[day], cals = (e.meals||[]).reduce((s,m)=>s+(m.cals||0),0);
          const b = calcBurn(day), def = b.totalBurn - cals;
          return `
          <div class="hist-card" style="animation-delay:${Math.min(idx,10)*.04}s"
            onclick="selectedDate='${day}'; switchView('diary')">
            <div class="hist-top-row">
              <span class="hist-date-lbl">${formatDate(day)}</span>
              <div class="tag-row">
                ${e.trainDay?`<span class="tag tag-b">${e.trainDay}</span>`:''}
                ${e.supps?'<span class="tag tag-p">SUPPS</span>':''}
                ${e.fastfood?'<span class="tag tag-r">FF</span>':''}
                ${(e.steps||0)>0?`<span class="tag tag-g">👟 ${(e.steps/1000).toFixed(1)}k</span>`:''}
              </div>
            </div>
            <div class="hist-body">
              <span class="hist-w-big">${e.weight||'--.-'}<small style="font-size:14px;color:var(--muted)"> kg</small></span>
              <div style="flex:1">
                <div>${ENERGY_EMOJI[e.energy||5]}</div>
                ${cals?`<div class="hist-meta">${cals} kcal gegessen</div>`:''}
                ${cals&&def!==0?`<div class="hist-meta" style="color:${def>=0?'var(--green)':'var(--red)'}">
                  ${def>=0?'Defizit −'+def:'Überschuss +'+Math.abs(def)} kcal</div>`:''}
              </div>
            </div>
          </div>`; }).join("")
        : `<div class="hist-card"><div class="empty"><span class="empty-icon">📅</span>Noch keine Einträge</div></div>`}`;

    // ─ STATS ─────────────────────────────────────────────────
    } else if (view === 'stats') {
      const wData   = Object.keys(logs).sort().filter(d=>logs[d].weight).map(d=>({d,w:parseFloat(logs[d].weight)}));
      const latestW = wData.length ? wData[wData.length-1].w : settings.startWeight;
      const mDays   = Object.keys(logs).filter(d=>(logs[d].meals||[]).length);
      const avgCals = mDays.length ? Math.round(mDays.reduce((a,d)=>a+(logs[d].meals||[]).reduce((s,m)=>s+(m.cals||0),0),0)/mDays.length) : 0;
      const allKeys = Object.keys(logs).sort();
      const avgBurn = allKeys.length ? Math.round(allKeys.reduce((a,k)=>a+calcBurn(k).totalBurn,0)/allKeys.length) : 0;
      const stepDays = allKeys.filter(k=>(logs[k].steps||0)>0);
      const avgSteps = stepDays.length ? Math.round(stepDays.reduce((a,k)=>a+(logs[k].steps||0),0)/stepDays.length) : 0;
      const kgToGo  = Math.max(0, latestW - settings.target);
      const avgDef  = avgBurn - avgCals;
      const weeksR  = (avgDef>50&&kgToGo>0) ? Math.ceil((kgToGo*7700)/(avgDef*7)) : "—";
      const pct     = Math.max(0,Math.min(100,((settings.startWeight-latestW)/(settings.startWeight-settings.target))*100));
      const streak  = calcStreak();

      el.innerHTML = `
        <p class="sec">FORTSCHRITT</p>
        <div class="stats-grid">
          <div class="stat-card"><span class="stat-label">Startgewicht</span><span class="stat-val" style="color:var(--muted)">${settings.startWeight.toFixed(1)}</span><span class="stat-unit">kg</span></div>
          <div class="stat-card"><span class="stat-label">Aktuell</span><span class="stat-val" style="color:var(--green)">${latestW.toFixed(1)}</span><span class="stat-unit">kg</span></div>
          <div class="stat-card"><span class="stat-label">Ziel</span><span class="stat-val" style="color:var(--amber)">${settings.target.toFixed(1)}</span><span class="stat-unit">kg</span></div>
          <div class="stat-card"><span class="stat-label">Noch</span><span class="stat-val" style="color:var(--red)">${kgToGo.toFixed(1)}</span><span class="stat-unit">kg</span></div>
          <div class="stat-card"><span class="stat-label">Ø Kcal/Tag</span><span class="stat-val" style="color:var(--amber)">${avgCals||'—'}</span><span class="stat-unit">gegessen</span></div>
          <div class="stat-card"><span class="stat-label">Ø Verbrauch</span><span class="stat-val" style="color:var(--blue)">${avgBurn||'—'}</span><span class="stat-unit">kcal/Tag</span></div>
          <div class="stat-card"><span class="stat-label">Ø Defizit</span><span class="stat-val" style="color:${avgDef>0?'var(--green)':'var(--red)'}">${avgDef||'—'}</span><span class="stat-unit">kcal/Tag</span></div>
          <div class="stat-card"><span class="stat-label">Prognose</span><span class="stat-val" style="color:var(--green)">${weeksR}</span><span class="stat-unit">Wochen</span></div>
          <div class="stat-card"><span class="stat-label">Workouts</span><span class="stat-val" style="color:var(--blue)">${Object.values(logs).filter(d=>d.trained).length}</span><span class="stat-unit">Sessions</span></div>
          ${streak>=2?`<div class="stat-card"><span class="stat-label">Streak</span><span class="stat-val" style="color:var(--amber)">🔥${streak}</span><span class="stat-unit">Tage</span></div>`:''}
          ${avgSteps?`<div class="stat-card"><span class="stat-label">Ø Schritte</span><span class="stat-val" style="color:var(--green)">${(avgSteps/1000).toFixed(1)}k</span><span class="stat-unit">pro Tag</span></div>`:''}
        </div>
        <div class="card">
          <span class="card-label">${pct.toFixed(1)}% ERREICHT — noch ${kgToGo.toFixed(1)} kg</span>
          <div class="prog-bg" style="margin-top:7px"><div class="prog-fill" style="width:${pct.toFixed(1)}%"></div></div>
          ${avgDef>0?`<p style="font-size:8px;color:var(--muted);margin-top:8px;text-align:center;letter-spacing:1px">Ø DEFIZIT ${avgDef} KCAL/TAG · PROGNOSE ${weeksR} WOCHEN</p>`:''}
        </div>
        <p class="sec">GEWICHTSVERLAUF</p>
        <div class="card" style="margin-bottom:22px">${buildChart(wData)}</div>`;

    // ─ SETTINGS ──────────────────────────────────────────────
    } else if (view === 'settings') {
      const sumM = (settings.macroP||0)+(settings.macroC||0)+(settings.macroF||0);
      const bmrPreview = Math.round(settings.gender==='f'
        ? (10*settings.startWeight)+(6.25*settings.height)-(5*settings.age)-161
        : (10*settings.startWeight)+(6.25*settings.height)-(5*settings.age)+5);
      el.innerHTML = `
        <p class="sec">KÖRPERPROFIL</p>
        <div class="card">
          <span class="setting-sec">PERSON</span>
          <div class="setting-row"><span class="setting-label">Geschlecht</span>
            <select class="setting-val-sel" onchange="settings.gender=this.value; save(); render()">
              <option value="m" ${settings.gender==='m'?'selected':''}>Männlich</option>
              <option value="f" ${settings.gender==='f'?'selected':''}>Weiblich</option>
            </select></div>
          <div class="setting-row"><span class="setting-label">Alter</span>
            <input type="number" class="setting-val" inputmode="numeric" value="${settings.age}"
              onchange="settings.age=parseInt(this.value)||19; save()"></div>
          <div class="setting-row"><span class="setting-label">Größe (cm)</span>
            <input type="number" class="setting-val" inputmode="numeric" value="${settings.height}"
              onchange="settings.height=parseInt(this.value)||183; save()"></div>

          <span class="setting-sec">GEWICHTSZIELE</span>
          <div class="setting-row"><span class="setting-label">Startgewicht (kg)</span>
            <input type="number" class="setting-val" inputmode="decimal" step="0.1" value="${settings.startWeight}"
              onchange="settings.startWeight=parseFloat(this.value)||settings.startWeight; save(); render()"></div>
          <div class="setting-row"><span class="setting-label">Startdatum</span>
            <input type="date" class="setting-val" style="width:140px;font-size:11px;text-align:left" value="${settings.startDate}"
              onchange="settings.startDate=this.value; save(); render()"></div>
          <div class="setting-row"><span class="setting-label">Zielgewicht (kg)</span>
            <input type="number" class="setting-val" inputmode="decimal" step="0.5" value="${settings.target}"
              onchange="settings.target=parseFloat(this.value)||settings.target; save(); render()"></div>

          <span class="setting-sec">KALORIEN & MAKROS</span>
          <div class="setting-row"><span class="setting-label">Kalorienbudget/Tag</span>
            <input type="number" class="setting-val" inputmode="numeric" step="50" value="${settings.calBudget}"
              onchange="settings.calBudget=parseInt(this.value)||2000; save()"></div>
          <div class="setting-row"><span class="setting-label">Protein-Ziel (%)</span>
            <input type="number" class="setting-val" inputmode="numeric" min="10" max="60" value="${settings.macroP}"
              onchange="settings.macroP=parseInt(this.value)||30; save()"></div>
          <div class="setting-row"><span class="setting-label">Carbs-Ziel (%)</span>
            <input type="number" class="setting-val" inputmode="numeric" min="10" max="70" value="${settings.macroC}"
              onchange="settings.macroC=parseInt(this.value)||40; save()"></div>
          <div class="setting-row"><span class="setting-label">Fett-Ziel (%)</span>
            <input type="number" class="setting-val" inputmode="numeric" min="10" max="50" value="${settings.macroF}"
              onchange="settings.macroF=parseInt(this.value)||30; save()"></div>
        </div>

        <div style="margin:0 13px 14px;padding:11px 14px;background:var(--bg2);border:1px solid var(--border);border-radius:var(--r-sm)">
          <p style="font-size:8px;color:${sumM===100?'var(--muted)':'var(--amber)'};text-align:center;letter-spacing:1px;line-height:2">
            ${sumM!==100?`⚠ MAKRO-SUMME: ${sumM}% (SOLL 100%)`:`✓ P${settings.macroP}% / C${settings.macroC}% / F${settings.macroF}%`}<br>
            Ø GRUNDUMSATZ ≈ ${bmrPreview} KCAL/TAG
          </p>
        </div>

        <p class="sec">KI-KONFIGURATION</p>
        <div class="card" style="margin-bottom:22px">
          <span class="card-label">GEMINI API KEY</span>
          <p style="font-size:10px;color:var(--muted);line-height:1.8">
            Trage deinen Key in <code style="color:var(--green)">index.html</code> in der Variable<br>
            <code style="color:var(--green)">GEMINI_API_KEY</code> ein.
          </p>
        </div>`;
    }
  } catch (err) {
    el.innerHTML = `<div class="card" style="color:var(--red); font-size:10px; padding:20px;">
      <p><b>Rendering Error:</b></p>
      <p>${err.message}</p>
      <button class="btn-primary" onclick="localStorage.clear(); location.reload()" style="margin-top:10px">App zurücksetzen</button>
    </div>`;
    console.error(err);
  }
  // Refresh exercise modal if currently open
  if (modalExName && document.getElementById('exModalOverlay') &&
      document.getElementById('exModalOverlay').classList.contains('open')) {
    renderExerciseModal();
  }
}

// ── INIT ─────────────────────────────────────────────────────
if ('serviceWorker' in navigator)
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(()=>{}));

// Delegated click handler — avoids all inline-onclick quoting issues
document.addEventListener('click', function(e) {
  // Workout exercise card → open modal
  const card = e.target.closest('.workout-ex-card-summary');
  if (card) {
    // Ignore clicks on the delete button
    if (e.target.closest('[data-delex]')) {
      const idx = parseInt(e.target.closest('[data-delex]').dataset.delex);
      removeWorkoutExercise(idx);
      return;
    }
    const name = card.dataset.exname;
    if (name) openExerciseModal(name);
  }
});

updateTopBar(); renderDateBar(); render();