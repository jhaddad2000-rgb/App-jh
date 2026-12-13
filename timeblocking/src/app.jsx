/* Ritmo · Time Blocking — React app (compiled to plain JS by build.mjs) */
const { useState, useEffect, useMemo, useRef, useCallback } = React;
const {
  Flame, Plus, Clock, Trash2, X, GripVertical, CalendarPlus, Layers, Sparkles, AlertTriangle,
  CheckCircle2, Lightbulb, FileText, Copy, RotateCcw, FastForward, Sun, Moon, Coffee, Users,
  Brain, Inbox, Shield, ChevronLeft, ChevronRight, Check, Pencil, Undo2, Zap, BarChart3, Target,
  Lock, Unlock, Bell, BellOff, BellRing, Volume2, VolumeX, Timer, PanelRight, ListTodo, CalendarDays, Info, Wand2, SquareStack,
} = LucideReact;

/* ---------------- constants ---------------- */
const DAY_START = 7 * 60;
const DAY_END = 21 * 60;
const DAY_LEN = DAY_END - DAY_START;
const SLOT = 30;
const SLOTS = DAY_LEN / SLOT;
const PX = 1.5; // pixels per minute → 45px per 30 min
const SNAP = 15;
const STORE_KEY = 'ritmo.timeblocking.v1';

const CATS = {
  deep: { label: 'Deep Work', short: 'Deep', icon: Brain, hint: 'Lavoro profondo, alta concentrazione' },
  admin: { label: 'Batching & Admin', short: 'Admin', icon: Inbox, hint: 'Email, call, burocrazia' },
  meeting: { label: 'Riunioni / Impegni fissi', short: 'Riunioni', icon: Users, hint: 'Orari non spostabili' },
  personal: { label: 'Pausa & Vita personale', short: 'Pausa', icon: Coffee, hint: 'Pause, pasti, sport, famiglia' },
  buffer: { label: 'Buffer', short: 'Buffer', icon: Shield, hint: 'Cuscinetto per gli imprevisti' },
};
const CAT_ORDER = ['deep', 'admin', 'meeting', 'personal', 'buffer'];
const DURS = [15, 30, 45, 60, 120];
const THEMES = ['Giornata Creativa', 'Focus Progetto X', 'Amministrazione', 'Giornata Riunioni', 'Recupero & Pianificazione'];

const TIPS = [
  { t: 'Pianifica la sera prima', d: 'Bastano 10 minuti a fine giornata per disegnare i blocchi di domani: al mattino parti senza decidere.' },
  { t: 'Proteggi il Deep Work', d: 'Blocchi da 60–120 minuti, notifiche spente, una sola attività. Trattali come un appuntamento con un cliente.' },
  { t: 'Metti il lavoro difficile nelle ore di energia', d: 'Segna le tue fasce 🔥 e riservale al Deep Work. Email e burocrazia vanno nelle ore più basse.' },
  { t: 'Raggruppa le micro-attività', d: 'Email, chiamate brevi e pratiche in un unico blocco Batch: cambiare contesto di continuo costa attenzione.' },
  { t: 'Lascia il 20% libero', d: 'Una giornata piena al 100% salta al primo imprevisto. Inserisci buffer da 15–30 minuti dopo gli impegni lunghi.' },
  { t: 'Un tema per ogni giornata', d: 'Dare un tema (es. "Giornata Creativa") riduce le decisioni e rende chiaro cosa dire di no.' },
  { t: 'Stima, poi correggi', d: 'Confronta durata stimata e reale. Dopo una settimana saprai quanto gonfiare le stime (di solito +25%).' },
  { t: 'Quando sei in ritardo, ricalcola', d: 'Non buttare il piano: usa "Ricalcola da ora" e sposta in avanti i blocchi flessibili. Le riunioni restano ferme.' },
  { t: 'Pause vere ogni 90 minuti', d: 'Il cervello lavora a cicli: dopo 90 minuti di concentrazione una pausa di 10–15 minuti fa risalire la qualità.' },
  { t: 'Chiudi la giornata', d: 'Un blocco finale di revisione: cosa hai fatto, cosa sposti a domani, cosa togli del tutto.' },
];

/* ---------------- helpers ---------------- */
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = (n) => String(n).padStart(2, '0');
const fmt = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const fmtDur = (m) => (m < 60 ? `${m}m` : m % 60 === 0 ? `${m / 60}h` : `${Math.floor(m / 60)}h ${m % 60}m`);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const snap = (m) => Math.round(m / SNAP) * SNAP;
const endOf = (b) => b.start + b.dur;
const overlaps = (a, b) => a.start < endOf(b) && b.start < endOf(a);
const isFixed = (b) => b.fixed || b.cat === 'meeting';
const sortBlocks = (bs) => [...bs].sort((a, b) => a.start - b.start || a.dur - b.dur);
const slotOf = (m) => Math.floor((m - DAY_START) / SLOT);
const nowMinutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const dkey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayKey = () => dkey(new Date());
const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return dkey(d); };
const dayLabel = (k) => parseKey(k).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
const shortLabel = (k) => parseKey(k).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
const weekOf = (k) => { const off = (parseKey(k).getDay() + 6) % 7; return Array.from({ length: 7 }, (_, i) => addDays(k, i - off)); };
const relLabel = (k) => { const t = todayKey(); return k === t ? 'Oggi' : k === addDays(t, 1) ? 'Domani' : k === addDays(t, -1) ? 'Ieri' : null; };

function energyRanges(energy) {
  const out = []; let s = null;
  energy.forEach((on, i) => {
    if (on && s === null) s = i;
    if ((!on || i === energy.length - 1) && s !== null) { const e = on ? i + 1 : i; out.push([DAY_START + s * SLOT, DAY_START + e * SLOT]); s = null; }
  });
  return out;
}
function energyShare(b, energy) {
  let hi = 0;
  for (let m = b.start; m < endOf(b); m += 5) { const i = slotOf(m); if (i >= 0 && i < SLOTS && energy[i]) hi += 5; }
  return hi / b.dur;
}
function isFree(blocks, start, dur, ignoreId) {
  if (start < DAY_START || start + dur > DAY_END) return false;
  return !blocks.some((b) => b.id !== ignoreId && start < endOf(b) && b.start < start + dur);
}
/* first free slot; Deep Work prefers high-energy slots */
function findSlot(blocks, dur, cat, energy, from) {
  const begin = Math.max(DAY_START, Math.ceil(from / SNAP) * SNAP);
  const free = [];
  for (let s = begin; s + dur <= DAY_END; s += SNAP) if (isFree(blocks, s, dur)) free.push(s);
  if (!free.length) return null;
  if (cat === 'deep') {
    const hot = free.find((s) => energyShare({ start: s, dur }, energy) >= 0.99) ?? free.find((s) => energyShare({ start: s, dur }, energy) >= 0.5);
    if (hot != null) return hot;
  }
  if (cat === 'admin' && energy.some(Boolean)) {
    const cool = free.find((s) => energyShare({ start: s, dur }, energy) === 0);
    if (cool != null) return cool;
  }
  return free[0];
}
/* push flexible blocks forward from `from`, keeping order, never moving fixed ones */
function cascade(blocks, from, opts = {}) {
  const fixed = blocks.filter((b) => isFixed(b) || b.done || endOf(b) <= from || (opts.keep && opts.keep.includes(b.id)));
  const flex = sortBlocks(blocks.filter((b) => !fixed.includes(b)));
  let cursor = from;
  const placed = [...fixed];
  const moved = [];
  for (const b of flex) {
    let s = Math.max(cursor, opts.compact ? cursor : b.start);
    if (opts.fromNow) s = Math.max(cursor, b.start < from ? from : b.start);
    s = Math.ceil(s / 5) * 5;
    let guard = 0;
    while (guard++ < 200) {
      const hit = placed.find((p) => s < endOf(p) && p.start < s + b.dur);
      if (!hit) break;
      s = endOf(hit);
    }
    if (s !== b.start) moved.push(b.id);
    const nb = { ...b, start: s };
    placed.push(nb);
    cursor = endOf(nb);
  }
  return { blocks: sortBlocks(placed), moved };
}
function layoutLanes(blocks) {
  const sorted = sortBlocks(blocks);
  const res = {}; let cluster = []; let clusterEnd = -1;
  const flush = () => {
    const lanes = [];
    for (const b of cluster) {
      let l = lanes.findIndex((end) => end <= b.start);
      if (l === -1) { l = lanes.length; lanes.push(0); }
      lanes[l] = endOf(b); res[b.id] = { lane: l };
    }
    for (const b of cluster) res[b.id].lanes = lanes.length;
    cluster = [];
  };
  for (const b of sorted) {
    if (b.start >= clusterEnd && cluster.length) flush();
    cluster.push(b); clusterEnd = Math.max(clusterEnd, endOf(b));
  }
  if (cluster.length) flush();
  return res;
}

/* ---------------- example day ---------------- */
function exampleDay() {
  const e = Array(SLOTS).fill(false);
  for (let m = 9 * 60; m < 12 * 60; m += SLOT) e[slotOf(m)] = true;
  for (let m = 15 * 60; m < 16 * 60 + 30; m += SLOT) e[slotOf(m)] = true;
  const B = (h, m, dur, cat, title, extra = {}) => ({ id: uid(), start: h * 60 + m, dur, cat, title, done: false, ...extra });
  const items = (...t) => t.map((title) => ({ id: uid(), title, done: false }));
  return {
    theme: 'Focus Progetto X',
    energy: e,
    blocks: [
      B(7, 30, 30, 'personal', 'Routine mattutina'),
      B(8, 0, 15, 'admin', 'Pianificazione della giornata'),
      B(8, 15, 45, 'admin', 'Batch: email e messaggi', { items: items('Rispondere email clienti', 'Slack del team', 'Confermare appuntamento') }),
      B(9, 0, 120, 'deep', 'Strategia Progetto X'),
      B(11, 0, 30, 'meeting', 'Daily con il team'),
      B(11, 30, 30, 'meeting', 'Call cliente Rossi'),
      B(12, 0, 60, 'personal', 'Pranzo e passeggiata'),
      B(13, 0, 60, 'admin', 'Batch: amministrazione', { items: items('Fatture di dicembre', 'Chiamata fornitore', 'Aggiornare CRM') }),
      B(14, 0, 60, 'meeting', 'Riunione avanzamento progetto'),
      B(15, 0, 90, 'deep', 'Prototipo nuova funzione'),
      B(16, 30, 30, 'buffer', 'Buffer'),
      B(17, 0, 30, 'admin', 'Revisione e chiusura giornata'),
      B(18, 0, 60, 'personal', 'Palestra'),
    ],
    tasks: [
      { id: uid(), title: 'Scrivere la proposta per il cliente', dur: 60, cat: 'deep' },
      { id: uid(), title: 'Rispondere alle email arretrate', dur: 15, cat: 'admin' },
      { id: uid(), title: 'Chiamata al commercialista', dur: 15, cat: 'admin' },
      { id: uid(), title: 'Prenotare il dentista', dur: 15, cat: 'personal' },
      { id: uid(), title: 'Leggere il report trimestrale', dur: 45, cat: 'deep' },
    ],
  };
}
const emptyDay = () => ({ theme: '', energy: Array(SLOTS).fill(false), blocks: [], tasks: [] });

/* ---------------- persistence (multi-day) ----------------
   store = { days: { 'YYYY-MM-DD': { theme, energy, blocks } }, tasks: [...], sample } */
const STORE_KEY2 = 'ritmo.timeblocking.v2';
const validDay = (d) => d && Array.isArray(d.blocks) && Array.isArray(d.energy) && d.energy.length === SLOTS;
const pickDay = (d) => ({ theme: d.theme || '', energy: d.energy, blocks: d.blocks });
function loadStore() {
  try {
    const raw2 = localStorage.getItem(STORE_KEY2);
    if (raw2) {
      const s = JSON.parse(raw2);
      if (s && s.days && Array.isArray(s.tasks)) {
        const days = {}; for (const k in s.days) if (validDay(s.days[k])) days[k] = pickDay(s.days[k]);
        return { days, tasks: s.tasks, sample: !!s.sample };
      }
    }
    const raw = localStorage.getItem(STORE_KEY); // v1: single day → migrate onto today
    if (raw) {
      const s = JSON.parse(raw);
      if (validDay(s)) return { days: { [todayKey()]: pickDay(s) }, tasks: s.tasks || [], sample: !!s.sample };
    }
  } catch (e) { /* storage unavailable */ }
  return null;
}
function saveStore(s) {
  try { localStorage.setItem(STORE_KEY2, JSON.stringify(s)); return true; } catch (e) { return false; }
}
const sampleStore = () => { const ex = exampleDay(); return { days: { [todayKey()]: pickDay(ex) }, tasks: ex.tasks, sample: true }; };
/* a day never opened before inherits the energy bands of the closest earlier planned day */
function dayOf(store, k) {
  if (store.days[k]) return store.days[k];
  const prev = Object.keys(store.days).filter((x) => x < k && store.days[x].energy.some(Boolean)).sort().pop()
    || Object.keys(store.days).filter((x) => store.days[x].energy.some(Boolean)).sort()[0];
  return { theme: '', energy: prev ? [...store.days[prev].energy] : Array(SLOTS).fill(false), blocks: [] };
}
const plannedMin = (d) => (d ? d.blocks.filter((b) => b.cat !== 'buffer').reduce((s, b) => s + b.dur, 0) : 0);

/* ---------------- coach ---------------- */
function analyze(state, now) {
  const { blocks, energy, theme } = state;
  const out = [];
  const sorted = sortBlocks(blocks);
  const work = sorted.filter((b) => b.cat !== 'buffer');
  const planned = work.reduce((s, b) => s + b.dur, 0);
  const bufferMin = sorted.filter((b) => b.cat === 'buffer').reduce((s, b) => s + b.dur, 0);
  const hasEnergy = energy.some(Boolean);

  // overlaps
  for (let i = 0; i < sorted.length; i++) for (let j = i + 1; j < sorted.length; j++) {
    if (overlaps(sorted[i], sorted[j])) {
      out.push({ id: 'ov' + sorted[j].id, level: 'warn', icon: AlertTriangle, title: 'Blocchi sovrapposti',
        text: `"${sorted[i].title}" e "${sorted[j].title}" si accavallano alle ${fmt(sorted[j].start)}.`,
        action: { label: 'Risolvi spostando in avanti', kind: 'resolve', from: sorted[i].start, keep: [sorted[i].id] } });
      i = sorted.length; break;
    }
  }
  // overflow
  const over = sorted.filter((b) => endOf(b) > DAY_END);
  if (over.length) out.push({ id: 'overflow', level: 'warn', icon: AlertTriangle, title: 'Oltre le 21:00',
    text: `${over.length === 1 ? `"${over[0].title}" finisce` : `${over.length} blocchi finiscono`} dopo l'orario della giornata. Rimandali o accorciali.`,
    action: { label: 'Rimanda al backlog', kind: 'unschedule', ids: over.map((b) => b.id) } });

  // overload
  const load = planned / DAY_LEN;
  if (load > 0.8) out.push({ id: 'load', level: 'warn', icon: Timer, title: `Giornata piena al ${Math.round(load * 100)}%`,
    text: 'Oltre l\'80% pianificato non resta margine per gli imprevisti. Sposta qualcosa a domani o trasforma un blocco in buffer.' });
  else if (planned > 240 && bufferMin < planned * 0.08) out.push({ id: 'buf-total', level: 'info', icon: Shield, title: 'Pochi cuscinetti',
    text: `Hai ${fmtDur(bufferMin || 0)} di buffer su ${fmtDur(planned)} pianificati. Punta ad almeno il 10–15%.` });

  // buffer after long blocks / meetings
  const bufSugg = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i], b = sorted[i + 1];
    if (a.cat === 'buffer' || b.cat === 'buffer' || a.cat === 'personal' || b.cat === 'personal') continue;
    const gap = b.start - endOf(a);
    if (gap >= 0 && gap < 15 && (a.dur >= 60 || (a.cat === 'meeting' && b.cat === 'meeting'))) bufSugg.push([a, b]);
  }
  if (bufSugg.length) {
    const [a, b] = bufSugg[0];
    out.push({ id: 'buf' + a.id, level: 'tip', icon: Shield, title: 'Aggiungi un buffer',
      text: `Dopo "${a.title}" (${fmtDur(a.dur)}) parte subito "${b.title}". Un cuscinetto da 30 minuti assorbe sforamenti e imprevisti.${bufSugg.length > 1 ? ` Altri ${bufSugg.length - 1} punti simili.` : ''}`,
      action: { label: 'Inserisci buffer 30m', kind: 'buffer', after: a.id } });
  }

  // energy
  const deep = sorted.filter((b) => b.cat === 'deep');
  if (!hasEnergy && sorted.length) out.push({ id: 'energy-none', level: 'info', icon: Flame, title: 'Segna le tue ore migliori',
    text: 'Clicca o trascina sulla colonna 🔥 della timeline per indicare le fasce di alta energia. Il coach ti dirà dove mettere il Deep Work.' });
  if (hasEnergy) {
    const cold = deep.filter((b) => energyShare(b, energy) < 0.5);
    if (cold.length) {
      const b = cold[0];
      out.push({ id: 'en' + b.id, level: 'tip', icon: Flame, title: 'Deep Work in bassa energia',
        text: `"${b.title}" (${fmt(b.start)}) cade fuori dalle tue fasce 🔥. Spostalo dove sei più lucido.`,
        action: { label: 'Sposta in fascia 🔥', kind: 'toEnergy', id: b.id } });
    }
    const hotAdmin = sorted.filter((b) => b.cat === 'admin' && energyShare(b, energy) >= 0.5);
    if (hotAdmin.length && !cold.length) out.push({ id: 'en-admin', level: 'info', icon: Inbox, title: 'Admin nelle ore migliori',
      text: `"${hotAdmin[0].title}" occupa una fascia di alta energia. Meglio riservarla al Deep Work.` });
  }
  // long deep work
  const long = deep.find((b) => b.dur > 120);
  if (long) out.push({ id: 'long' + long.id, level: 'tip', icon: Coffee, title: 'Blocco molto lungo',
    text: `"${long.title}" dura ${fmtDur(long.dur)}. Dopo 90 minuti la concentrazione cala: spezzalo con una pausa di 10–15 minuti.` });
  // no break for 3h
  let chainStart = null, chainEnd = null;
  for (const b of sorted) {
    if (b.cat === 'personal' || b.cat === 'buffer') { chainStart = null; continue; }
    if (chainStart === null || b.start - chainEnd >= 15) { chainStart = b.start; }
    chainEnd = Math.max(chainEnd ?? 0, endOf(b));
    if (chainEnd - chainStart > 180) {
      out.push({ id: 'nobreak' + chainStart, level: 'tip', icon: Coffee, title: 'Nessuna pausa per più di 3 ore',
        text: `Dalle ${fmt(chainStart)} alle ${fmt(chainEnd)} non c'è respiro. Inserisci una pausa vera.` });
      break;
    }
  }
  if (sorted.length >= 3 && !deep.length) out.push({ id: 'nodeep', level: 'info', icon: Brain, title: 'Nessun blocco di Deep Work',
    text: 'Anche nelle giornate operative, proteggi almeno 60–90 minuti per il lavoro che conta davvero.' });
  if (!theme.trim() && sorted.length) out.push({ id: 'theme', level: 'info', icon: Target, title: 'Dai un tema alla giornata',
    text: 'Un tema (es. "Giornata Creativa") ti aiuta a scegliere cosa fare e a cosa dire di no.' });

  // late remaining
  const late = sorted.find((b) => !b.done && !isFixed(b) && b.start < now && endOf(b) > now - 0 && b.start + 5 < now && now < DAY_END && now > DAY_START);
  if (late && now - late.start > late.dur * 0.6) out.push({ id: 'late', level: 'info', icon: FastForward, title: 'In ritardo?',
    text: `Se "${late.title}" non è finito, usa "Ricalcola da ora": i blocchi flessibili scorrono in avanti, le riunioni restano ferme.`,
    action: { label: 'Ricalcola da ora', kind: 'reflow' } });

  if (sorted.length && !out.some((o) => o.level === 'warn' || o.level === 'tip')) out.unshift({ id: 'ok', level: 'ok', icon: CheckCircle2, title: 'Piano equilibrato',
    text: 'Deep Work protetto, margine per gli imprevisti e pause. Ottimo lavoro: ora rispetta i blocchi.' });
  if (!sorted.length) out.push({ id: 'empty', level: 'info', icon: Sparkles, title: 'Inizia dal backlog',
    text: 'Aggiungi le attività a sinistra e trascinale nella timeline, oppure carica la giornata d\'esempio.' });
  return out;
}

/* ---------------- small UI pieces ---------------- */
function CatDot({ cat, size = 8 }) {
  return <span className={`cat-${cat} inline-block shrink-0 rounded-full ${cat === 'buffer' ? 'border border-dashed border-[var(--c)]' : 'bg-[var(--c)]'}`} style={{ width: size, height: size }} />;
}
function IconBtn({ label, onClick, children, className = '', ...rest }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className={`inline-flex h-7 w-7 items-center justify-center rounded-md text-mute transition hover:bg-hover hover:text-ink ${className}`} {...rest}>
      {children}
    </button>
  );
}
function Chip({ active, onClick, children, className = '' }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`rounded-md border px-2 py-1 text-xs font-medium transition ${active ? 'border-ink bg-ink text-panel' : 'border-line bg-panel text-mute hover:border-mute hover:text-ink'} ${className}`}>
      {children}
    </button>
  );
}

/* ---------------- Backlog ---------------- */
function Backlog({ tasks, setTasks, onSchedule, onDragTask }) {
  const [title, setTitle] = useState('');
  const [dur, setDur] = useState(30);
  const [cat, setCat] = useState('deep');
  const [sel, setSel] = useState([]);
  const [open, setOpen] = useState({});
  const inputRef = useRef(null);

  const add = (e) => {
    e.preventDefault();
    const t = title.trim(); if (!t) { inputRef.current?.focus(); return; }
    setTasks((ts) => [{ id: uid(), title: t, dur, cat }, ...ts]);
    setTitle('');
  };
  const toggleSel = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const makeBatch = () => {
    const picked = tasks.filter((t) => sel.includes(t.id));
    if (picked.length < 2) return;
    const items = picked.flatMap((t) => (t.items ? t.items : [{ id: uid(), title: t.title, done: false }]));
    const total = Math.max(15, Math.ceil(picked.reduce((s, t) => s + t.dur, 0) / SNAP) * SNAP);
    const batch = { id: uid(), title: `Batch: ${picked.map((p) => p.title.split(' ')[0].toLowerCase()).slice(0, 3).join(', ')}`, dur: total, cat: 'admin', items };
    setTasks((ts) => [batch, ...ts.filter((t) => !sel.includes(t.id))]);
    setSel([]); setOpen((o) => ({ ...o, [batch.id]: true }));
  };
  const remove = (id) => { setTasks((ts) => ts.filter((t) => t.id !== id)); setSel((s) => s.filter((x) => x !== id)); };
  const totalMin = tasks.reduce((s, t) => s + t.dur, 0);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-baseline justify-between px-4 pb-2 pt-4">
        <h2 className="text-[13px] font-semibold text-ink">Da pianificare</h2>
        <span className="font-mono text-[11px] text-mute">{tasks.length} · {fmtDur(totalMin || 0)}</span>
      </div>

      <form onSubmit={add} className="mx-3 mb-3 rounded-xl border border-line bg-panel p-2.5 shadow-soft">
        <label htmlFor="new-task" className="sr-only">Nuova attività</label>
        <div className="flex items-center gap-2">
          <Plus size={16} className="shrink-0 text-mute" />
          <input id="new-task" ref={inputRef} value={title} onChange={(e) => setTitle(e.target.value)}
            placeholder="Nuova attività…" autoComplete="off"
            className="min-w-0 flex-1 bg-transparent py-1 text-sm text-ink outline-none placeholder:text-faint" />
        </div>
        <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Durata stimata">
          {DURS.map((d) => <Chip key={d} active={dur === d} onClick={() => setDur(d)}>{fmtDur(d)}</Chip>)}
        </div>
        <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Categoria">
          {CAT_ORDER.map((c) => (
            <button key={c} type="button" onClick={() => setCat(c)} aria-pressed={cat === c} title={CATS[c].hint}
              className={`cat-${c} inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition ${cat === c ? 'border-[var(--c)] bg-[var(--tint)] text-[var(--ctext)]' : 'border-line text-mute hover:text-ink'}`}>
              <CatDot cat={c} /> {CATS[c].short}
            </button>
          ))}
        </div>
        <button type="submit" className="mt-2.5 w-full rounded-lg bg-ink py-1.5 text-xs font-semibold text-panel transition hover:opacity-90">Aggiungi al backlog</button>
      </form>

      {sel.length > 0 && (
        <div className="anim-in mx-3 mb-2 flex items-center justify-between gap-2 rounded-lg border border-[var(--accent)] bg-accent-soft px-3 py-2 text-xs">
          <span className="text-ink"><b>{sel.length}</b> selezionate</span>
          <div className="flex gap-1.5">
            <button onClick={() => setSel([])} className="rounded-md px-2 py-1 text-mute hover:text-ink">Annulla</button>
            <button onClick={makeBatch} disabled={sel.length < 2}
              className="inline-flex items-center gap-1 rounded-md bg-accent px-2 py-1 font-semibold text-white disabled:opacity-40">
              <SquareStack size={13} /> Crea batch
            </button>
          </div>
        </div>
      )}

      <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-4">
        {tasks.length === 0 && (
          <li className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-xs leading-relaxed text-mute">
            Nessuna attività in attesa. Scrivi sopra cosa devi fare, poi trascinala nella giornata.
          </li>
        )}
        {tasks.map((t) => (
          <li key={t.id} draggable
            onDragStart={(e) => { e.dataTransfer.setData('text/plain', 'task:' + t.id); e.dataTransfer.effectAllowed = 'move'; onDragTask(t); }}
            onDragEnd={() => onDragTask(null)}
            className={`cat-${t.cat} group anim-in relative cursor-grab rounded-xl border bg-panel px-2.5 py-2 transition hover:shadow-soft active:cursor-grabbing ${sel.includes(t.id) ? 'border-[var(--accent)]' : 'border-line'}`}>
            <div className="flex items-start gap-2">
              <input type="checkbox" checked={sel.includes(t.id)} onChange={() => toggleSel(t.id)} aria-label={`Seleziona ${t.title} per il batch`}
                className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[var(--accent)]" />
              <span className="mt-[3px] h-3 w-[3px] shrink-0 rounded-full bg-[var(--c)]" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] leading-snug text-ink">{t.title}</p>
                <div className="mt-1 flex items-center gap-2 text-[11px] text-mute">
                  <span className="inline-flex items-center gap-1 font-mono"><Clock size={11} />{fmtDur(t.dur)}</span>
                  <span>{CATS[t.cat].short}</span>
                  {t.items && (
                    <button onClick={() => setOpen((o) => ({ ...o, [t.id]: !o[t.id] }))} className="inline-flex items-center gap-1 text-[var(--ctext)] hover:underline">
                      <Layers size={11} /> {t.items.length} micro-attività
                    </button>
                  )}
                </div>
                {t.items && open[t.id] && (
                  <ul className="mt-1.5 space-y-0.5 border-l border-line pl-2 text-[12px] text-mute">
                    {t.items.map((it) => <li key={it.id}>{it.title}</li>)}
                  </ul>
                )}
              </div>
              <div className="flex shrink-0 opacity-70 transition group-hover:opacity-100">
                <IconBtn label="Pianifica nel primo spazio libero" onClick={() => onSchedule(t)}><CalendarPlus size={15} /></IconBtn>
                <IconBtn label="Elimina" onClick={() => remove(t.id)}><Trash2 size={14} /></IconBtn>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <p className="hidden border-t border-line px-4 py-2.5 text-[11px] leading-relaxed text-mute md:block">
        <GripVertical size={11} className="-mt-0.5 inline" /> Trascina nella timeline o usa <CalendarPlus size={11} className="-mt-0.5 inline" />. Seleziona 2+ attività per creare un <b>Batch</b>.
      </p>
    </div>
  );
}

/* ---------------- Timeline ---------------- */
/* ---------------- reminders ---------------- */
const NOTIFY_KEY = 'ritmo.notify';
const NOTIFY_DEFAULT = { on: true, lead: 5, end: true, sound: true, system: false };
function loadNotify() { try { return { ...NOTIFY_DEFAULT, ...JSON.parse(localStorage.getItem(NOTIFY_KEY) || '{}') }; } catch (e) { return NOTIFY_DEFAULT; } }
const notifPerm = () => { try { return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission; } catch (e) { return 'unsupported'; } };
let audioCtx = null;
function chime() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audioCtx.currentTime;
    [[880, 0], [1318.5, 0.16]].forEach(([f, d]) => {
      const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(0.18, t0 + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.55);
      o.connect(g); g.connect(audioCtx.destination); o.start(t0 + d); o.stop(t0 + d + 0.6);
    });
  } catch (e) { /* audio unavailable */ }
}

function NotifyMenu({ cfg, setCfg, onClose, onTest }) {
  const [perm, setPerm] = useState(notifPerm());
  const ask = async () => {
    try { const r = await Notification.requestPermission(); setPerm(r); if (r === 'granted') setCfg((c) => ({ ...c, system: true })); } catch (e) { setPerm('unsupported'); }
  };
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  const Row = ({ label, hint, checked, onChange, disabled }) => (
    <label className={`flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 hover:bg-hover ${disabled ? 'pointer-events-none opacity-40' : ''}`}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-3.5 w-3.5 accent-[var(--accent)]" />
      <span><span className="block text-[12.5px] font-medium text-ink">{label}</span>{hint && <span className="block text-[11px] text-mute">{hint}</span>}</span>
    </label>
  );
  return (
    <div className="fixed inset-0 z-50" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label="Promemoria" className="anim-pop absolute right-3 top-14 w-[300px] max-w-[calc(100%-24px)] rounded-xl border border-line bg-panel p-3 shadow-lift">
        <div className="mb-1 flex items-center gap-2">
          <BellRing size={15} className="text-accent" />
          <span className="text-[13px] font-semibold text-ink">Promemoria</span>
          <IconBtn label="Chiudi" onClick={onClose} className="ml-auto"><X size={15} /></IconBtn>
        </div>
        <Row label="Avvisami quando inizia un blocco" checked={cfg.on} onChange={(v) => setCfg((c) => ({ ...c, on: v }))} />
        <div className={`mb-1 ml-8 flex items-center gap-1 ${cfg.on ? '' : 'pointer-events-none opacity-40'}`}>
          {[0, 5, 10, 15].map((m) => (
            <button key={m} onClick={() => setCfg((c) => ({ ...c, lead: m }))} aria-pressed={cfg.lead === m}
              className={`rounded-md px-2 py-1 font-mono text-[11px] ${cfg.lead === m ? 'bg-ink text-panel' : 'bg-hover text-mute hover:text-ink'}`}>{m === 0 ? 'all\'ora' : `-${m}m`}</button>
          ))}
        </div>
        <Row label="Avvisami a fine blocco" hint="Per segnarlo fatto o allungarlo di 15 minuti" checked={cfg.end} onChange={(v) => setCfg((c) => ({ ...c, end: v }))} />
        <Row label="Suono" checked={cfg.sound} onChange={(v) => setCfg((c) => ({ ...c, sound: v }))} />
        <div className="mt-1 rounded-lg border border-line bg-bg p-2">
          <div className="flex items-center gap-2">
            <span className="text-[12px] font-medium text-ink">Notifiche di sistema</span>
            {perm === 'granted' ? (
              <label className="ml-auto flex items-center gap-1.5 text-[11px] text-mute"><input type="checkbox" checked={cfg.system} onChange={(e) => setCfg((c) => ({ ...c, system: e.target.checked }))} className="h-3.5 w-3.5 accent-[var(--accent)]" /> attive</label>
            ) : perm === 'default' ? (
              <button onClick={ask} className="ml-auto rounded-md bg-ink px-2 py-1 text-[11px] font-semibold text-panel">Consenti</button>
            ) : <span className="ml-auto text-[11px] text-mute">{perm === 'denied' ? 'bloccate' : 'non disponibili'}</span>}
          </div>
          <p className="mt-1 text-[10.5px] leading-snug text-mute">
            {perm === 'denied' ? 'Le hai bloccate: riattivale dalle impostazioni del sito nel browser.' : perm === 'unsupported' ? 'Questo browser o questa finestra non le permette: restano l\'avviso nella pagina e il suono.' : 'Arrivano anche se la scheda è in secondo piano.'}
          </p>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <button onClick={onTest} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[11.5px] font-semibold text-ink hover:border-ink"><Bell size={13} /> Prova</button>
          <span className="text-[10.5px] leading-snug text-mute">Funzionano con Ritmo aperto in una scheda.</span>
        </div>
      </div>
    </div>
  );
}

function AlertStack({ alerts, onDismiss, onDone, onExtend, onOpen }) {
  if (!alerts.length) return null;
  return (
    <div className="pointer-events-none fixed right-3 top-16 z-[55] flex w-[330px] max-w-[calc(100%-24px)] flex-col gap-2" aria-live="assertive">
      {alerts.slice(-3).map((a) => {
        const C = CATS[a.cat] || CATS.deep; const I = C.icon;
        return (
          <div key={a.key} role="alert" className={`cat-${a.cat} anim-slide pointer-events-auto overflow-hidden rounded-xl border border-line bg-panel shadow-lift`}>
            <div className="flex gap-2.5 border-l-4 border-[var(--c)] p-3">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--tint)] text-[var(--ctext)]"><I size={15} /></span>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-mute">{a.kind === 'end' ? 'Blocco terminato' : a.lead > 0 ? `Tra ${a.lead} minuti` : 'Inizia ora'}</div>
                <div className="truncate text-[13.5px] font-semibold text-ink">{a.title}</div>
                <div className="font-mono text-[11px] text-mute">{fmt(a.start)}–{fmt(a.end)} · {C.short}</div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {a.kind === 'end' ? (
                    <>
                      <button onClick={() => onDone(a)} className="inline-flex items-center gap-1 rounded-md bg-ink px-2.5 py-1 text-[11.5px] font-semibold text-panel"><Check size={12} /> Fatto</button>
                      <button onClick={() => onExtend(a)} className="rounded-md border border-line px-2.5 py-1 text-[11.5px] font-semibold text-ink hover:border-ink">+15 min</button>
                    </>
                  ) : (
                    <button onClick={() => onOpen(a)} className="rounded-md bg-ink px-2.5 py-1 text-[11.5px] font-semibold text-panel">Apri blocco</button>
                  )}
                  <button onClick={() => onDismiss(a)} className="rounded-md px-2.5 py-1 text-[11.5px] font-semibold text-mute hover:bg-hover hover:text-ink">OK</button>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- day navigation ---------------- */
function DayNav({ date, setDate, store, dragTask, onDropOnDay }) {
  const today = todayKey();
  const week = weekOf(date);
  const pickRef = useRef(null);
  const [over, setOver] = useState(null);
  const openPicker = () => { const el = pickRef.current; if (!el) return; try { el.showPicker(); } catch (e) { el.focus(); el.click(); } };
  const rel = relLabel(date);
  return (
    <div className="border-b border-line bg-panel px-3 pb-2 pt-2.5 sm:px-4">
      <div className="mb-2 flex items-center gap-1">
        <IconBtn label="Giorno precedente" onClick={() => setDate(addDays(date, -1))} className="h-8 w-8"><ChevronLeft size={16} /></IconBtn>
        <button onClick={openPicker} className="relative inline-flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 text-[13.5px] hover:bg-hover" title="Scegli una data">
          <CalendarDays size={15} className="shrink-0 text-mute" />
          <span className="truncate font-semibold capitalize text-ink">{dayLabel(date)}</span>
          {rel && <span className={`rounded px-1.5 py-[1px] text-[10.5px] font-semibold ${rel === 'Oggi' ? 'bg-now text-white' : 'bg-hover text-mute'}`}>{rel}</span>}
          <input ref={pickRef} type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Data" tabIndex={-1}
            className="pointer-events-none absolute bottom-0 left-0 h-0 w-0 opacity-0" />
        </button>
        <IconBtn label="Giorno successivo" onClick={() => setDate(addDays(date, 1))} className="h-8 w-8"><ChevronRight size={16} /></IconBtn>
        {date !== today && (
          <button onClick={() => setDate(today)} className="anim-in ml-1 rounded-lg border border-line px-2.5 py-1 text-xs font-semibold text-ink hover:border-ink">Oggi</button>
        )}
        <div className="ml-auto hidden items-center gap-0.5 sm:flex">
          <IconBtn label="Settimana precedente" onClick={() => setDate(addDays(date, -7))} className="h-7 w-7"><ChevronLeft size={14} /><ChevronLeft size={14} className="-ml-2.5" /></IconBtn>
          <IconBtn label="Settimana successiva" onClick={() => setDate(addDays(date, 7))} className="h-7 w-7"><ChevronRight size={14} /><ChevronRight size={14} className="-ml-2.5" /></IconBtn>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1" role="tablist" aria-label="Settimana">
        {week.map((k) => {
          const d = store.days[k];
          const load = Math.min(1, plannedMin(d) / DAY_LEN);
          const sel = k === date; const isT = k === today; const past = k < today;
          const pd = parseKey(k);
          return (
            <button key={k} role="tab" aria-selected={sel} onClick={() => setDate(k)}
              onDragOver={(e) => { if (dragTask) { e.preventDefault(); setOver(k); } }} onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); setOver(null); if (dragTask) onDropOnDay(dragTask, k); }}
              title={`${dayLabel(k)}${d && d.theme ? ' · ' + d.theme : ''}${d ? ' · ' + fmtDur(plannedMin(d) || 0) + ' pianificati' : ''}`}
              className={`group flex flex-col items-center rounded-lg border px-0.5 py-1.5 transition ${sel ? 'border-ink bg-ink text-panel' : over === k ? 'border-accent bg-accent-soft' : 'border-transparent hover:bg-hover'} ${past && !sel ? 'opacity-60' : ''}`}>
              <span className={`text-[10px] font-semibold uppercase tracking-wide ${sel ? 'text-panel/70' : 'text-mute'}`}>{pd.toLocaleDateString('it-IT', { weekday: 'short' }).replace('.', '')}</span>
              <span className={`mt-0.5 flex h-6 w-6 items-center justify-center rounded-full font-mono text-[12.5px] font-semibold ${isT && !sel ? 'bg-now text-white' : ''}`}>{pd.getDate()}</span>
              <span className={`mt-1 h-1 w-7 overflow-hidden rounded-full ${sel ? 'bg-panel/25' : 'bg-line'}`}>
                <span className={`block h-full rounded-full ${sel ? 'bg-panel' : load > 0.8 ? 'bg-[var(--warn)]' : 'bg-accent'}`} style={{ width: `${load * 100}%` }} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Timeline({ state, setBlocks, setEnergy, now, nowLive, dragTask, onDropTask, onEdit, onReflow, sim, setSim, checkpoint, isToday = true, dateText }) {
  const { blocks, energy } = state;
  const gridRef = useRef(null);
  const scrollRef = useRef(null);
  const [ghost, setGhost] = useState(null);
  const [drag, setDrag] = useState(null);
  const paintRef = useRef(null);
  const lanes = useMemo(() => layoutLanes(blocks), [blocks]);
  const H = DAY_LEN * PX;

  useEffect(() => {
    const el = scrollRef.current; if (!el) return;
    const target = now >= DAY_START && now <= DAY_END ? now : 9 * 60;
    el.scrollTop = Math.max(0, (target - DAY_START - 60) * PX);
  }, []);

  const minuteAt = (clientY) => {
    const r = gridRef.current.getBoundingClientRect();
    return DAY_START + (clientY - r.top) / PX;
  };

  /* drop from backlog */
  const onDragOver = (e) => {
    if (!dragTask) return;
    e.preventDefault();
    const s = clamp(snap(minuteAt(e.clientY) - dragTask.dur / 2 + 7), DAY_START, DAY_END - Math.min(dragTask.dur, DAY_LEN));
    setGhost({ start: s, dur: dragTask.dur, cat: dragTask.cat });
  };
  const onDrop = (e) => {
    e.preventDefault();
    const data = e.dataTransfer.getData('text/plain');
    if (ghost && data.startsWith('task:')) onDropTask(data.slice(5), ghost.start);
    setGhost(null);
  };

  /* move / resize blocks with pointer */
  const startDrag = (e, b, mode) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ id: b.id, mode, y0: e.clientY, start0: b.start, dur0: b.dur, moved: false });
  };
  const onPointerMove = (e) => {
    if (!drag) return;
    const dy = e.clientY - drag.y0;
    if (!drag.moved && Math.abs(dy) < 4) return;
    const dm = Math.round(dy / PX / SNAP) * SNAP;
    setBlocks((bs) => bs.map((b) => {
      if (b.id !== drag.id) return b;
      if (drag.mode === 'move') return { ...b, start: clamp(drag.start0 + dm, DAY_START, DAY_END - b.dur) };
      return { ...b, dur: clamp(drag.dur0 + dm, 15, DAY_END - b.start) };
    }), true);
    if (!drag.moved) { checkpoint(); setDrag((d) => ({ ...d, moved: true })); }
  };
  const endDrag = (b) => {
    if (drag && !drag.moved && drag.mode === 'move') onEdit(b.id);
    setDrag(null);
  };

  /* energy painting */
  const paint = (i, value) => setEnergy((en) => en.map((v, k) => (k === i ? value : v)));
  const onEnergyDown = (e, i) => { e.preventDefault(); const v = !energy[i]; paintRef.current = v; paint(i, v); };
  useEffect(() => { const up = () => (paintRef.current = null); window.addEventListener('pointerup', up); return () => window.removeEventListener('pointerup', up); }, []);

  const onKey = (e, b) => {
    const step = e.shiftKey ? 'dur' : 'start';
    if (e.key === 'Enter') { e.preventDefault(); onEdit(b.id); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); setBlocks((bs) => bs.filter((x) => x.id !== b.id)); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault(); const d = e.key === 'ArrowUp' ? -SNAP : SNAP;
      setBlocks((bs) => bs.map((x) => (x.id !== b.id ? x : step === 'start' ? { ...x, start: clamp(x.start + d, DAY_START, DAY_END - x.dur) } : { ...x, dur: clamp(x.dur + d, 15, DAY_END - x.start) })));
    }
  };

  const nowIn = now >= DAY_START && now <= DAY_END;
  const hours = [];
  for (let m = DAY_START; m <= DAY_END; m += 60) hours.push(m);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div className="flex items-center gap-2 text-[12px] text-mute">
          <Clock size={14} />
          <span className="font-mono">07:00 – 21:00</span>
          {state.theme && <span className="hidden max-w-[220px] truncate rounded bg-hover px-1.5 py-[1px] text-[11px] font-medium text-ink sm:inline">{state.theme}</span>}
        </div>
        {!isToday ? (
          <span className="py-1 text-[11.5px] text-mute">{dateText}</span>
        ) : (
        <div className="flex flex-wrap items-center gap-1.5">
          <div className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs ${sim.on ? 'border-now text-now' : 'border-line text-mute'}`}>
            <label className="flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" checked={sim.on} onChange={(e) => setSim({ ...sim, on: e.target.checked, time: sim.time || clamp(snap(nowLive), DAY_START, DAY_END) })} className="h-3 w-3 accent-[var(--now)]" />
              Simula ora
            </label>
            {sim.on && (
              <>
                <input type="range" min={DAY_START} max={DAY_END} step={5} value={sim.time} aria-label="Ora simulata"
                  onChange={(e) => setSim({ ...sim, time: +e.target.value })} className="w-24 accent-[var(--now)]" />
                <span className="w-10 font-mono text-[11px]">{fmt(sim.time)}</span>
              </>
            )}
          </div>
          <button onClick={onReflow} title="Sposta in avanti i blocchi flessibili non ancora completati"
            className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-2.5 py-1.5 text-xs font-semibold text-panel transition hover:opacity-90">
            <FastForward size={13} /> Ricalcola da ora
          </button>
        </div>
        )}
      </div>

      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden" onPointerMove={onPointerMove}>
        <div className="relative mx-auto flex max-w-[860px] px-2 pb-10 pt-4 sm:px-4">
          {/* hour labels */}
          <div className="relative w-12 shrink-0" style={{ height: H }}>
            {hours.map((m) => (
              <div key={m} className="absolute right-2 -translate-y-1/2 font-mono text-[11px] text-mute" style={{ top: (m - DAY_START) * PX }}>{fmt(m)}</div>
            ))}
          </div>
          {/* energy gutter */}
          <div className="relative w-7 shrink-0 select-none" style={{ height: H }} aria-label="Fasce di energia: clicca o trascina per segnare l'alta energia">
            {energy.map((on, i) => (
              <button key={i} type="button" aria-pressed={on} aria-label={`Alta energia ${fmt(DAY_START + i * SLOT)}`}
                onPointerDown={(e) => onEnergyDown(e, i)}
                onPointerEnter={() => paintRef.current !== null && paint(i, paintRef.current)}
                className={`energy-cell absolute left-0 right-1 flex items-center justify-center rounded-[5px] transition ${on ? 'bg-energy text-energy-ink' : 'text-transparent hover:bg-hover hover:text-faint'}`}
                style={{ top: i * SLOT * PX + 1, height: SLOT * PX - 2 }}>
                <Flame size={12} />
              </button>
            ))}
          </div>
          {/* grid */}
          <div ref={gridRef} className="relative min-w-0 flex-1 rounded-xl" style={{ height: H }}
            onDragOver={onDragOver} onDragLeave={() => setGhost(null)} onDrop={onDrop}>
            {energy.map((on, i) => on && (
              <div key={'e' + i} className="pointer-events-none absolute inset-x-0 bg-energy-soft" style={{ top: i * SLOT * PX, height: SLOT * PX }} />
            ))}
            {Array.from({ length: SLOTS + 1 }).map((_, i) => (
              <div key={i} className={`pointer-events-none absolute inset-x-0 border-t ${i % 2 === 0 ? 'border-line' : 'border-dashed border-line-soft'}`} style={{ top: i * SLOT * PX }} />
            ))}
            {nowIn && <div className="pointer-events-none absolute inset-x-0 top-0 bg-past" style={{ height: (now - DAY_START) * PX }} />}

            {ghost && (
              <div className={`cat-${ghost.cat} pointer-events-none absolute inset-x-1 z-20 rounded-lg border-2 border-dashed border-[var(--c)] bg-[var(--tint)] opacity-80`}
                style={{ top: (ghost.start - DAY_START) * PX, height: ghost.dur * PX }}>
                <span className="absolute left-2 top-1 font-mono text-[11px] text-[var(--ctext)]">{fmt(ghost.start)} – {fmt(ghost.start + ghost.dur)}</span>
              </div>
            )}

            {blocks.map((b) => {
              const L = lanes[b.id] || { lane: 0, lanes: 1 };
              const top = (b.start - DAY_START) * PX, h = Math.max(b.dur * PX - 3, 18);
              const Icon = CATS[b.cat].icon;
              const past = endOf(b) <= now;
              const compact = b.dur <= 15, small = b.dur <= 30;
              const late = endOf(b) > DAY_END;
              const lowEnergy = b.cat === 'deep' && energy.some(Boolean) && energyShare(b, energy) < 0.5;
              const dragging = drag && drag.id === b.id && drag.moved;
              return (
                <div key={b.id} role="button" tabIndex={0}
                  aria-label={`${b.title}, ${fmt(b.start)}–${fmt(endOf(b))}, ${CATS[b.cat].label}. Invio per modificare, frecce per spostare.`}
                  onPointerDown={(e) => startDrag(e, b, 'move')} onPointerUp={() => endDrag(b)} onKeyDown={(e) => onKey(e, b)}
                  className={`block-card cat-${b.cat} group absolute z-10 touch-none select-none overflow-hidden rounded-lg border px-2.5 text-left transition-[box-shadow,opacity,transform] duration-150
                    ${b.cat === 'buffer' ? 'buffer-fill border-dashed border-[var(--c)]' : 'border-[var(--edge)] bg-[var(--tint)]'}
                    ${dragging ? 'z-30 scale-[1.01] cursor-grabbing shadow-lift' : 'cursor-grab hover:shadow-soft'}
                    ${past && !dragging ? 'opacity-60' : ''} ${b.done ? 'is-done' : ''} ${late ? 'ring-2 ring-[var(--warn)]' : ''}`}
                  style={{ top: top + 1, height: h, left: `calc(${(L.lane / L.lanes) * 100}% + 4px)`, width: `calc(${100 / L.lanes}% - 8px)` }}>
                  {b.cat !== 'buffer' && <span className="absolute inset-y-0 left-0 w-[3px] bg-[var(--c)]" />}
                  <div className={`flex h-full flex-col ${compact ? 'justify-center' : 'pt-1.5'}`}>
                    <div className="flex min-w-0 items-center gap-1.5">
                      <button type="button" aria-label={b.done ? 'Segna come da fare' : 'Segna come completato'}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => { e.stopPropagation(); setBlocks((bs) => bs.map((x) => (x.id === b.id ? { ...x, done: !x.done } : x))); }}
                        className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border ${b.done ? 'border-[var(--c)] bg-[var(--c)] text-white' : 'border-[var(--c)] text-transparent hover:text-[var(--c)]'}`}>
                        <Check size={9} strokeWidth={3} />
                      </button>
                      <span className={`truncate text-[12.5px] font-semibold text-[var(--ctext)] ${b.done ? 'line-through opacity-70' : ''}`}>{b.title}</span>
                      {isFixed(b) && <Lock size={11} className="shrink-0 text-[var(--ctext)] opacity-60" />}
                      {lowEnergy && <span title="Deep Work fuori dalle fasce di alta energia" className="shrink-0 text-[11px]">⚠️</span>}
                      {compact && <span className="ml-auto shrink-0 font-mono text-[10.5px] text-[var(--ctext)] opacity-70">{fmt(b.start)}</span>}
                    </div>
                    {!compact && (
                      <div className="mt-0.5 flex items-center gap-1.5 pl-5 font-mono text-[10.5px] text-[var(--ctext)] opacity-75">
                        <span>{fmt(b.start)}–{fmt(endOf(b))}</span><span>·</span><span>{fmtDur(b.dur)}</span>
                        {!small && <span className="ml-1 inline-flex items-center gap-1 font-sans"><Icon size={11} />{CATS[b.cat].short}</span>}
                      </div>
                    )}
                    {b.items && !small && (
                      <ul className="mt-1 space-y-0.5 overflow-hidden pl-5">
                        {b.items.slice(0, Math.max(0, Math.floor((h - 44) / 18))).map((it) => (
                          <li key={it.id} className="flex items-center gap-1.5 text-[11.5px] text-[var(--ctext)]">
                            <button type="button" onPointerDown={(e) => e.stopPropagation()} aria-label={`Completa ${it.title}`}
                              onClick={(e) => { e.stopPropagation(); setBlocks((bs) => bs.map((x) => (x.id !== b.id ? x : { ...x, items: x.items.map((y) => (y.id === it.id ? { ...y, done: !y.done } : y)) }))); }}
                              className={`flex h-3 w-3 shrink-0 items-center justify-center rounded-[3px] border border-[var(--c)] ${it.done ? 'bg-[var(--c)] text-white' : 'text-transparent'}`}>
                              <Check size={8} strokeWidth={3} />
                            </button>
                            <span className={`truncate ${it.done ? 'line-through opacity-60' : ''}`}>{it.title}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="absolute right-1 top-1 hidden gap-0.5 rounded-md bg-panel shadow-soft group-hover:flex group-focus-within:flex">
                    <IconBtn label="Modifica" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onEdit(b.id); }} className="h-6 w-6"><Pencil size={12} /></IconBtn>
                    <IconBtn label="Elimina" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); setBlocks((bs) => bs.filter((x) => x.id !== b.id)); }} className="h-6 w-6"><Trash2 size={12} /></IconBtn>
                  </div>
                  <div aria-hidden="true" onPointerDown={(e) => startDrag(e, b, 'resize')} onPointerUp={() => endDrag(b)}
                    className="absolute inset-x-0 bottom-0 flex h-2.5 cursor-ns-resize items-end justify-center opacity-0 transition group-hover:opacity-100">
                    <span className="mb-[3px] h-[3px] w-8 rounded-full bg-[var(--c)] opacity-60" />
                  </div>
                </div>
              );
            })}

            {nowIn && (
              <div className="pointer-events-none absolute -left-1 right-0 z-40 flex items-center" style={{ top: (now - DAY_START) * PX }}>
                <span className="h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-now ring-2 ring-panel" />
                <span className="h-[2px] flex-1 bg-now" />
                <span className="absolute -top-2.5 right-1 rounded bg-now px-1.5 py-[1px] font-mono text-[10.5px] font-semibold text-white">{fmt(now)}{sim.on ? ' · sim' : ''}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Coach / stats ---------------- */
function Stats({ blocks }) {
  const by = Object.fromEntries(CAT_ORDER.map((c) => [c, 0]));
  blocks.forEach((b) => { by[b.cat] += Math.min(endOf(b), DAY_END) - Math.max(b.start, DAY_START); });
  const used = Object.values(by).reduce((a, b) => a + b, 0);
  const free = Math.max(0, DAY_LEN - used);
  const pct = (m) => Math.round((m / DAY_LEN) * 100);
  return (
    <section className="rounded-xl border border-line bg-panel p-3.5">
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink"><BarChart3 size={14} /> Bilancio della giornata</h3>
        <span className="font-mono text-[11px] text-mute">{fmtDur(used)} / 14h</span>
      </div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-hover" role="img" aria-label="Ripartizione del tempo per categoria">
        {CAT_ORDER.map((c) => by[c] > 0 && <span key={c} className={`cat-${c} h-full transition-all duration-500 ${c === 'buffer' ? 'buffer-bar' : 'bg-[var(--c)]'}`} style={{ width: `${(by[c] / DAY_LEN) * 100}%` }} />)}
      </div>
      <ul className="mt-3 space-y-1.5">
        {CAT_ORDER.map((c) => (
          <li key={c} className="flex items-center gap-2 text-[12px]">
            <CatDot cat={c} />
            <span className="flex-1 text-ink">{CATS[c].label}</span>
            <span className="w-12 text-right font-mono text-mute">{by[c] ? fmtDur(by[c]) : '–'}</span>
            <span className="w-9 text-right font-mono font-semibold text-ink">{pct(by[c])}%</span>
          </li>
        ))}
        <li className="flex items-center gap-2 border-t border-line pt-1.5 text-[12px]">
          <span className="inline-block h-2 w-2 rounded-full border border-line" />
          <span className="flex-1 text-mute">Libero</span>
          <span className="w-12 text-right font-mono text-mute">{fmtDur(free)}</span>
          <span className="w-9 text-right font-mono font-semibold text-mute">{pct(free)}%</span>
        </li>
      </ul>
    </section>
  );
}

const LEVEL = {
  warn: 'border-[var(--warn)] bg-warn-soft',
  tip: 'border-[var(--accent)] bg-accent-soft',
  info: 'border-line bg-panel',
  ok: 'border-[var(--ok)] bg-ok-soft',
};
const LEVEL_ICON = { warn: 'text-[var(--warn)]', tip: 'text-accent', info: 'text-mute', ok: 'text-[var(--ok)]' };

function Coach({ advice, onAction }) {
  return (
    <section>
      <h3 className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-ink"><Wand2 size={14} /> Smart Coach
        <span className="ml-auto rounded-full bg-hover px-1.5 font-mono text-[10.5px] text-mute">{advice.filter((a) => a.level === 'warn' || a.level === 'tip').length} da rivedere</span>
      </h3>
      <ul className="space-y-2" aria-live="polite">
        {advice.map((a) => {
          const I = a.icon;
          return (
            <li key={a.id} className={`anim-in rounded-xl border p-3 ${LEVEL[a.level]}`}>
              <div className="flex gap-2.5">
                <I size={15} className={`mt-0.5 shrink-0 ${LEVEL_ICON[a.level]}`} />
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold text-ink">{a.title}</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-mute">{a.text}</p>
                  {a.action && (
                    <button onClick={() => onAction(a.action)} className="mt-2 inline-flex items-center gap-1 rounded-md border border-line bg-panel px-2 py-1 text-[11.5px] font-semibold text-ink transition hover:border-ink">
                      {a.action.label} <ChevronRight size={12} />
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function TipCard() {
  const [i, setI] = useState(() => new Date().getDate() % TIPS.length);
  const t = TIPS[i];
  return (
    <section className="rounded-xl border border-line bg-panel p-3.5">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink"><Lightbulb size={14} /> Tip del metodo</h3>
        <div className="flex items-center">
          <IconBtn label="Tip precedente" onClick={() => setI((i - 1 + TIPS.length) % TIPS.length)}><ChevronLeft size={14} /></IconBtn>
          <span className="font-mono text-[10.5px] text-mute">{i + 1}/{TIPS.length}</span>
          <IconBtn label="Tip successiva" onClick={() => setI((i + 1) % TIPS.length)}><ChevronRight size={14} /></IconBtn>
        </div>
      </div>
      <p key={i} className="anim-in mt-1.5 text-[12.5px] font-semibold text-ink">{t.t}</p>
      <p key={'d' + i} className="anim-in mt-0.5 text-[12px] leading-relaxed text-mute">{t.d}</p>
    </section>
  );
}

/* ---------------- Editor dialog ---------------- */
function Editor({ block, onSave, onClose, onDelete, onUnschedule, onMove, date }) {
  const [b, setB] = useState(block);
  const [item, setItem] = useState('');
  const titleRef = useRef(null);
  useEffect(() => { titleRef.current?.focus(); const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  const starts = []; for (let m = DAY_START; m < DAY_END; m += SNAP) starts.push(m);
  const set = (p) => setB((x) => ({ ...x, ...p }));
  const addItem = () => { const t = item.trim(); if (!t) return; set({ items: [...(b.items || []), { id: uid(), title: t, done: false }] }); setItem(''); };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--scrim)] p-0 sm:items-center sm:p-4" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <form role="dialog" aria-modal="true" aria-label="Modifica blocco" onSubmit={(e) => { e.preventDefault(); onSave(b); }}
        className={`cat-${b.cat} anim-pop max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-line bg-panel p-5 shadow-lift sm:rounded-2xl`}>
        <div className="mb-4 flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-[var(--c)]" />
          <h3 className="text-sm font-semibold text-ink">Modifica blocco</h3>
          <IconBtn label="Chiudi" onClick={onClose} className="ml-auto"><X size={16} /></IconBtn>
        </div>
        <label className="text-[11px] font-semibold uppercase tracking-wide text-mute" htmlFor="ed-title">Titolo</label>
        <input id="ed-title" ref={titleRef} value={b.title} onChange={(e) => set({ title: e.target.value })}
          className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-ink" />

        <p className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-mute">Categoria</p>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          {CAT_ORDER.map((c) => (
            <button key={c} type="button" onClick={() => set({ cat: c })} aria-pressed={b.cat === c}
              className={`cat-${c} flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition ${b.cat === c ? 'border-[var(--c)] bg-[var(--tint)] text-[var(--ctext)]' : 'border-line text-mute hover:text-ink'}`}>
              <CatDot cat={c} /> {CATS[c].label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wide text-mute" htmlFor="ed-start">Inizio</label>
            <select id="ed-start" value={b.start} onChange={(e) => set({ start: +e.target.value })}
              className="mt-1 w-full rounded-lg border border-line bg-bg px-2 py-2 font-mono text-sm text-ink outline-none focus:border-ink">
              {starts.map((m) => <option key={m} value={m}>{fmt(m)}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wide text-mute" htmlFor="ed-dur">Durata</label>
            <div className="mt-1 flex items-center rounded-lg border border-line bg-bg">
              <button type="button" onClick={() => set({ dur: Math.max(15, b.dur - 15) })} className="px-3 py-2 text-mute hover:text-ink" aria-label="Riduci di 15 minuti">−</button>
              <span id="ed-dur" className="flex-1 text-center font-mono text-sm text-ink">{fmtDur(b.dur)}</span>
              <button type="button" onClick={() => set({ dur: Math.min(DAY_LEN, b.dur + 15) })} className="px-3 py-2 text-mute hover:text-ink" aria-label="Aumenta di 15 minuti">+</button>
            </div>
          </div>
        </div>
        <p className="mt-1.5 font-mono text-[11px] text-mute">{fmt(b.start)} → {fmt(b.start + b.dur)}{b.start + b.dur > DAY_END ? ' · oltre le 21:00' : ''}</p>

        <label className="mt-4 flex cursor-pointer items-center gap-2 text-[12.5px] text-ink">
          <input type="checkbox" checked={isFixed(b)} disabled={b.cat === 'meeting'} onChange={(e) => set({ fixed: e.target.checked })} className="h-3.5 w-3.5 accent-[var(--accent)]" />
          Orario fisso {b.cat === 'meeting' ? '(le riunioni lo sono sempre)' : '(non si sposta con "Ricalcola")'}
        </label>
        <label className="mt-2 flex cursor-pointer items-center gap-2 text-[12.5px] text-ink">
          <input type="checkbox" checked={!!b.done} onChange={(e) => set({ done: e.target.checked })} className="h-3.5 w-3.5 accent-[var(--accent)]" />
          Completato
        </label>

        <p className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-mute">Micro-attività (batch)</p>
        <ul className="mt-1.5 space-y-1">
          {(b.items || []).map((it) => (
            <li key={it.id} className="flex items-center gap-2 rounded-md bg-bg px-2 py-1 text-[12.5px] text-ink">
              <input type="checkbox" checked={it.done} onChange={() => set({ items: b.items.map((y) => (y.id === it.id ? { ...y, done: !y.done } : y)) })} className="h-3 w-3 accent-[var(--accent)]" aria-label={`Completa ${it.title}`} />
              <span className={`flex-1 truncate ${it.done ? 'text-mute line-through' : ''}`}>{it.title}</span>
              <IconBtn label="Rimuovi" onClick={() => set({ items: b.items.filter((y) => y.id !== it.id) })} className="h-6 w-6"><X size={12} /></IconBtn>
            </li>
          ))}
        </ul>
        <div className="mt-1.5 flex gap-1.5">
          <input value={item} onChange={(e) => setItem(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addItem(); } }}
            placeholder="Aggiungi micro-attività…" aria-label="Nuova micro-attività" className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-2.5 py-1.5 text-[12.5px] text-ink outline-none focus:border-ink" />
          <button type="button" onClick={addItem} className="rounded-lg border border-line px-2.5 text-mute hover:text-ink" aria-label="Aggiungi"><Plus size={14} /></button>
        </div>

        <div className="mt-4 rounded-xl border border-line bg-bg p-2.5">
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-mute">Sposta su un altro giorno</div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => onMove(b, addDays(date, 1))} className="inline-flex items-center gap-1 rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-ink"><ChevronRight size={13} /> Giorno dopo</button>
            <button type="button" onClick={() => onMove(b, addDays(date, 7))} className="inline-flex items-center gap-1 rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-ink">+1 settimana</button>
            <input type="date" aria-label="Sposta al giorno" defaultValue="" min={todayKey()}
              onChange={(e) => e.target.value && e.target.value !== date && onMove(b, e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-line bg-panel px-2 py-1.5 text-xs text-ink outline-none focus:border-ink" />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => onDelete(b.id)} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--warn)] hover:bg-warn-soft"><Trash2 size={13} /> Elimina</button>
          <button type="button" onClick={() => onUnschedule(b.id)} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-mute hover:bg-hover hover:text-ink"><Undo2 size={13} /> Al backlog</button>
          <button type="submit" className="ml-auto rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-panel hover:opacity-90">Salva</button>
        </div>
      </form>
    </div>
  );
}

/* ---------------- Export / confirm dialogs ---------------- */
function toMarkdown(state, date) {
  const { blocks, theme, energy, tasks } = state;
  const lines = [`# Piano della giornata — ${dayLabel(date)}`, ''];
  if (theme) lines.push(`**Tema:** ${theme}`);
  const er = energyRanges(energy);
  if (er.length) lines.push(`**Alta energia 🔥:** ${er.map(([a, b]) => `${fmt(a)}–${fmt(b)}`).join(', ')}`);
  lines.push('', '| Orario | Blocco | Categoria | Durata |', '|---|---|---|---|');
  for (const b of sortBlocks(blocks)) {
    lines.push(`| ${fmt(b.start)}–${fmt(endOf(b))} | ${b.done ? '~~' + b.title + '~~ ✓' : b.title}${isFixed(b) ? ' 🔒' : ''} | ${CATS[b.cat].label} | ${fmtDur(b.dur)} |`);
  }
  const withItems = sortBlocks(blocks).filter((b) => b.items && b.items.length);
  if (withItems.length) {
    lines.push('', '## Batch');
    for (const b of withItems) { lines.push(`**${b.title}** (${fmt(b.start)})`); b.items.forEach((it) => lines.push(`- [${it.done ? 'x' : ' '}] ${it.title}`)); lines.push(''); }
  }
  const by = {}; blocks.forEach((b) => (by[b.cat] = (by[b.cat] || 0) + b.dur));
  lines.push('', '## Bilancio');
  CAT_ORDER.forEach((c) => by[c] && lines.push(`- ${CATS[c].label}: ${fmtDur(by[c])} (${Math.round((by[c] / DAY_LEN) * 100)}%)`));
  if (tasks.length) { lines.push('', '## Ancora da pianificare'); tasks.forEach((t) => lines.push(`- [ ] ${t.title} — ${fmtDur(t.dur)} · ${CATS[t.cat].short}`)); }
  return lines.join('\n');
}
function ExportDialog({ text, onClose }) {
  const ref = useRef(null);
  const [copied, setCopied] = useState(false);
  const copy = () => {
    const done = () => { setCopied(true); setTimeout(() => setCopied(false), 1800); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => { ref.current.select(); });
    else ref.current.select();
  };
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--scrim)] sm:items-center sm:p-4" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Esporta piano" className="anim-pop flex max-h-[90vh] w-full max-w-xl flex-col rounded-t-2xl border border-line bg-panel p-5 shadow-lift sm:rounded-2xl">
        <div className="mb-3 flex items-center gap-2">
          <FileText size={16} className="text-mute" />
          <h3 className="text-sm font-semibold text-ink">Esporta piano in Markdown</h3>
          <IconBtn label="Chiudi" onClick={onClose} className="ml-auto"><X size={16} /></IconBtn>
        </div>
        <textarea ref={ref} readOnly value={text} aria-label="Piano in Markdown" className="min-h-[300px] flex-1 resize-none rounded-lg border border-line bg-bg p-3 font-mono text-[12px] leading-relaxed text-ink outline-none" />
        <div className="mt-3 flex items-center justify-between gap-2">
          <p className="text-[11.5px] text-mute">Incolla in Notion, Obsidian, email o Slack.</p>
          <button onClick={copy} className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-xs font-semibold text-panel hover:opacity-90">
            {copied ? <><Check size={13} /> Copiato</> : <><Copy size={13} /> Copia testo</>}
          </button>
        </div>
      </div>
    </div>
  );
}
function Confirm({ title, text, confirm, onYes, onNo }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim)] p-4" onPointerDown={(e) => e.target === e.currentTarget && onNo()}>
      <div role="alertdialog" aria-modal="true" aria-label={title} className="anim-pop w-full max-w-sm rounded-2xl border border-line bg-panel p-5 shadow-lift">
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-mute">{text}</p>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onNo} className="rounded-lg px-3 py-2 text-xs font-semibold text-mute hover:bg-hover hover:text-ink">Annulla</button>
          <button autoFocus onClick={onYes} className="rounded-lg bg-ink px-3 py-2 text-xs font-semibold text-panel hover:opacity-90">{confirm}</button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- App ---------------- */
function App() {
  const [store, setStore] = useState(() => loadStore() || sampleStore());
  const [date, setDateRaw] = useState(todayKey);
  const [history, setHistory] = useState([]);
  const state = useMemo(() => ({ ...dayOf(store, date), tasks: store.tasks, sample: store.sample }), [store, date]);
  const [sim, setSim] = useState({ on: false, time: 0 });
  const [nowLive, setNowLive] = useState(nowMinutes());
  const [dragTask, setDragTask] = useState(null);
  const [editId, setEditId] = useState(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [toast, setToast] = useState(null);
  const [saved, setSaved] = useState(true);
  const [tab, setTab] = useState('day');
  const [coachOpen, setCoachOpen] = useState(false);
  const [themeFocus, setThemeFocus] = useState(false);
  const [notify, setNotify] = useState(loadNotify);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const firedRef = useRef(new Set());
  const storeRef = useRef(null);
  const [dark, setDark] = useState(() => { try { return localStorage.getItem('ritmo.theme'); } catch (e) { return null; } });

  const today = todayKey();
  const isToday = date === today;
  // on other days there is no "now": past days count as fully elapsed, future days as not started
  const now = isToday ? (sim.on ? sim.time : nowLive) : date < today ? DAY_END + 1 : DAY_START - 1;
  const setDate = (k) => { setDateRaw(k); setEditId(null); };

  useEffect(() => { const t = setInterval(() => setNowLive(nowMinutes()), 30000); return () => clearInterval(t); }, []);
  useEffect(() => { const t = setTimeout(() => setSaved(saveStore(store)), 250); return () => clearTimeout(t); }, [store]);
  useEffect(() => { try { localStorage.setItem(NOTIFY_KEY, JSON.stringify(notify)); } catch (e) { /* ignore */ } }, [notify]);
  storeRef.current = store;

  /* reminder engine: checks today's blocks every 15s (simulated time counts too, handy for trying it) */
  const fire = (a) => {
    setAlerts((l) => [...l.filter((x) => x.key !== a.key), a]);
    if (notify.sound) chime();
    if (notify.system && notifPerm() === 'granted') {
      try {
        const head = a.kind === 'end' ? 'Blocco terminato' : a.lead > 0 ? `Tra ${a.lead} min` : 'Inizia ora';
        const n = new Notification(`${head}: ${a.title}`, { body: `${fmt(a.start)}–${fmt(a.end)} · ${(CATS[a.cat] || CATS.deep).label}`, tag: a.key, silent: !notify.sound });
        n.onclick = () => { window.focus(); n.close(); };
      } catch (e) { /* not allowed here */ }
    }
  };
  const simRef = useRef(sim); simRef.current = sim;
  useEffect(() => {
    if (!notify.on && !notify.end) return;
    const tick = () => {
      const k = todayKey(); const d = storeRef.current.days[k]; if (!d) return;
      const dnow = new Date();
      const t = simRef.current.on ? simRef.current.time : dnow.getHours() * 60 + dnow.getMinutes() + dnow.getSeconds() / 60;
      for (const b of d.blocks) {
        if (b.cat === 'buffer' || b.done) continue;
        const base = { id: b.id, title: b.title, cat: b.cat, start: b.start, end: endOf(b), date: k };
        if (notify.on) {
          const at = b.start - notify.lead; const key = `${k}:${b.id}:${b.start}:s${notify.lead}`;
          if (t >= at && t < at + 3 && !firedRef.current.has(key)) { firedRef.current.add(key); fire({ ...base, key, kind: 'start', lead: notify.lead }); }
        }
        if (notify.end) {
          const key = `${k}:${b.id}:${endOf(b)}:e`;
          if (t >= endOf(b) && t < endOf(b) + 3 && !firedRef.current.has(key)) { firedRef.current.add(key); fire({ ...base, key, kind: 'end' }); }
        }
      }
    };
    tick();
    const iv = setInterval(tick, 15000);
    const vis = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', vis); };
  }, [notify, sim.on, sim.time]);
  // tab title shows pending reminders, useful when the tab is in the background
  useEffect(() => {
    const base = 'Ritmo Time Blocking';
    document.title = alerts.length ? `🔔 ${alerts[alerts.length - 1].title} · Ritmo` : base;
  }, [alerts]);
  const dismissAlert = (a) => setAlerts((l) => l.filter((x) => x.key !== a.key));
  const alertDone = (a) => {
    commitOn(a.date, (s) => ({ ...s, blocks: s.blocks.map((x) => (x.id === a.id ? { ...x, done: true } : x)) }));
    dismissAlert(a); flash(`"${a.title}" completato ✓`);
  };
  const alertExtend = (a) => {
    commitOn(a.date, (s) => {
      const ext = s.blocks.map((x) => (x.id === a.id ? { ...x, dur: x.dur + 15 } : x));
      const b = ext.find((x) => x.id === a.id); if (!b) return s;
      return { ...s, blocks: cascade(ext, b.start, { keep: [b.id] }).blocks };
    });
    dismissAlert(a); flash(`"${a.title}" allungato di 15 minuti, i blocchi flessibili successivi scorrono in avanti`);
  };
  const alertOpen = (a) => { setDateRaw(a.date); setTab('day'); setEditId(a.id); dismissAlert(a); };
  const testAlert = () => {
    const d = dayOf(store, todayKey());
    const b = sortBlocks(d.blocks).find((x) => x.cat !== 'buffer' && !x.done) || { id: 'demo', title: 'Esempio di promemoria', cat: 'deep', start: 9 * 60, dur: 60 };
    fire({ key: 'test:' + Date.now(), id: b.id, title: b.title, cat: b.cat, start: b.start, end: endOf(b), date: todayKey(), kind: 'start', lead: notify.lead });
  };
  useEffect(() => {
    if (dark) document.documentElement.dataset.theme = dark; else delete document.documentElement.dataset.theme;
    try { dark ? localStorage.setItem('ritmo.theme', dark) : localStorage.removeItem('ritmo.theme'); } catch (e) { /* ignore */ }
  }, [dark]);

  const flash = (msg) => { setToast({ msg, k: Date.now() }); };
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3200); return () => clearTimeout(t); }, [toast]);

  // every edit works on the "view" of the selected day and is written back into the store
  const commitOn = (k, fn, skipHistory) => setStore((s) => {
    if (!skipHistory) setHistory((h) => [...h.slice(-30), s]);
    const n = fn({ ...dayOf(s, k), tasks: s.tasks });
    return { days: { ...s.days, [k]: pickDay(n) }, tasks: n.tasks, sample: false };
  });
  const commit = (fn, skipHistory) => commitOn(date, fn, skipHistory);
  const placeOn = (blocks, energy, b, prefer) => {
    if (prefer != null && prefer >= DAY_START && prefer + b.dur <= DAY_END && isFree(blocks, prefer, b.dur)) return prefer;
    return findSlot(blocks, b.dur, b.cat, energy, DAY_START);
  };
  const moveToDay = (b, k) => {
    const target = dayOf(store, k);
    const s = placeOn(target.blocks, target.energy, b, b.start);
    setHistory((h) => [...h.slice(-30), store]);
    setStore((st) => {
      const from = dayOf(st, date); const to = dayOf(st, k);
      const nb = s == null ? null : { ...b, start: s, done: false };
      const days = { ...st.days, [date]: { ...from, blocks: from.blocks.filter((x) => x.id !== b.id) } };
      days[k] = nb ? { ...to, blocks: sortBlocks([...to.blocks, nb]) } : to;
      const tasks = nb ? st.tasks : [{ id: uid(), title: b.title, dur: b.dur, cat: b.cat, ...(b.items ? { items: b.items } : {}) }, ...st.tasks];
      return { days, tasks, sample: false };
    });
    setEditId(null);
    flash(s == null ? `${shortLabel(k)} è pieno: "${b.title}" è tornato nel backlog` : `"${b.title}" spostato a ${relLabel(k)?.toLowerCase() || shortLabel(k)} alle ${fmt(s)}`);
  };
  const scheduleOnDay = (t, k) => {
    const target = dayOf(store, k);
    const s = findSlot(target.blocks, t.dur, t.cat, target.energy, k === today ? clamp(nowLive, DAY_START, DAY_END) : DAY_START);
    setDragTask(null);
    if (s == null) { flash(`Nessuno spazio libero ${shortLabel(k)}`); return; }
    commitOn(k, (st) => ({ ...st, tasks: st.tasks.filter((x) => x.id !== t.id), blocks: sortBlocks([...st.blocks, taskToBlock(t, s)]) }));
    flash(`"${t.title}" pianificato ${relLabel(k)?.toLowerCase() || shortLabel(k)} alle ${fmt(s)}`);
  };
  const rollover = () => {
    const left = state.blocks.filter((b) => !b.done && b.cat !== 'buffer' && b.cat !== 'meeting');
    if (!left.length) { flash('Nessun blocco da rimandare: tutto fatto 🎉'); return; }
    const k = addDays(date, 1);
    const from = dayOf(store, date); const to = dayOf(store, k);
    const ids = new Set(left.map((b) => b.id));
    const tb = [...to.blocks]; let tasks = store.tasks; let back = 0;
    for (const b of sortBlocks(left)) {
      const s = placeOn(tb, to.energy, b, b.start);
      if (s == null) { tasks = [{ id: uid(), title: b.title, dur: b.dur, cat: b.cat, ...(b.items ? { items: b.items } : {}) }, ...tasks]; back++; } else tb.push({ ...b, start: s });
    }
    setHistory((h) => [...h.slice(-30), store]);
    setStore({ days: { ...store.days, [date]: { ...from, blocks: from.blocks.filter((x) => !ids.has(x.id)) }, [k]: { ...to, blocks: sortBlocks(tb) } }, tasks, sample: false });
    flash(`${left.length} blocch${left.length === 1 ? 'o rimandato' : 'i rimandati'} a ${relLabel(k)?.toLowerCase() || shortLabel(k)}${back ? ` · ${back} nel backlog (giorno pieno)` : ''}`);
  };
  const copyEnergyFrom = () => {
    const prev = addDays(date, -1); const p = store.days[prev];
    if (!p || !p.energy.some(Boolean)) { flash('Il giorno prima non ha fasce di energia da copiare'); return; }
    commit((s) => ({ ...s, energy: [...p.energy] })); flash('Fasce 🔥 copiate dal giorno prima');
  };
  const setBlocks = (fn, live) => commit((s) => ({ ...s, blocks: typeof fn === 'function' ? fn(s.blocks) : fn }), live);
  const setTasks = (fn) => commit((s) => ({ ...s, tasks: typeof fn === 'function' ? fn(s.tasks) : fn }));
  const setEnergy = (fn) => commit((s) => ({ ...s, energy: fn(s.energy) }), true);
  const checkpoint = () => setHistory((h) => [...h.slice(-30), store]);
  const undo = () => setHistory((h) => { if (!h.length) return h; setStore(h[h.length - 1]); flash('Modifica annullata'); return h.slice(0, -1); });

  useEffect(() => {
    const k = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !/input|textarea|select/i.test(e.target.tagName)) { e.preventDefault(); undo(); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);

  const startFrom = () => (now > DAY_START && now < DAY_END ? now : DAY_START);
  const taskToBlock = (t, start) => ({ id: uid(), title: t.title, start, dur: t.dur, cat: t.cat, done: false, ...(t.items ? { items: t.items.map((i) => ({ ...i, done: false })) } : {}) });

  const schedule = (t) => {
    const s = findSlot(state.blocks, t.dur, t.cat, state.energy, startFrom());
    if (s == null) { flash('Nessuno spazio libero abbastanza lungo: accorcia l\'attività o libera un blocco.'); return; }
    commit((st) => ({ ...st, tasks: st.tasks.filter((x) => x.id !== t.id), blocks: sortBlocks([...st.blocks, taskToBlock(t, s)]) }));
    flash(`"${t.title}" pianificato alle ${fmt(s)}${t.cat === 'deep' && energyShare({ start: s, dur: t.dur }, state.energy) > 0.5 ? ' in fascia 🔥' : ''}`);
  };
  const dropTask = (id, start) => {
    const t = state.tasks.find((x) => x.id === id); if (!t) return;
    commit((st) => ({ ...st, tasks: st.tasks.filter((x) => x.id !== id), blocks: sortBlocks([...st.blocks, taskToBlock(t, start)]) }));
    setDragTask(null);
  };
  const reflow = () => {
    const from = Math.ceil(clamp(now, DAY_START, DAY_END) / 5) * 5;
    const { blocks, moved } = cascade(state.blocks, from, { fromNow: true });
    if (!moved.length) { flash('Niente da spostare: sei in linea con il piano.'); return; }
    commit((s) => ({ ...s, blocks }));
    const over = blocks.filter((b) => endOf(b) > DAY_END).length;
    flash(`${moved.length} blocch${moved.length === 1 ? 'o spostato' : 'i spostati'} in avanti${over ? ` · ${over} oltre le 21:00` : ''}. Le riunioni restano ferme.`);
  };
  const toEnergy = (id) => {
    const b = state.blocks.find((x) => x.id === id); if (!b) return;
    const others = state.blocks.filter((x) => x.id !== id);
    let best = null;
    for (let s = DAY_START; s + b.dur <= DAY_END; s += SNAP) {
      if (!isFree(others, s, b.dur)) continue;
      const sh = energyShare({ start: s, dur: b.dur }, state.energy);
      if (sh >= 0.99) { best = s; break; }
      if (sh >= 0.5 && best == null) best = s;
    }
    if (best == null) { flash('Nessuna fascia 🔥 libera abbastanza lunga. Libera spazio o allarga le fasce.'); return; }
    setBlocks((bs) => sortBlocks(bs.map((x) => (x.id === id ? { ...x, start: best } : x))));
    flash(`"${b.title}" spostato alle ${fmt(best)} 🔥`);
  };
  const onAction = (a) => {
    if (a.kind === 'reflow') return reflow();
    if (a.kind === 'toEnergy') return toEnergy(a.id);
    if (a.kind === 'resolve') { const { blocks } = cascade(state.blocks, a.from, { keep: a.keep }); commit((s) => ({ ...s, blocks })); flash('Sovrapposizione risolta'); return; }
    if (a.kind === 'unschedule') { a.ids.forEach((id) => unschedule(id, true)); flash('Rimandati al backlog'); return; }
    if (a.kind === 'buffer') {
      const src = state.blocks.find((x) => x.id === a.after); if (!src) return;
      const buf = { id: uid(), title: 'Buffer', start: endOf(src), dur: 30, cat: 'buffer', done: false, fixed: true };
      const { blocks } = cascade([...state.blocks, buf], endOf(src), { keep: [buf.id] });
      commit((s) => ({ ...s, blocks: blocks.map((x) => (x.id === buf.id ? { ...x, fixed: false } : x)) }));
      flash(`Buffer da 30m inserito alle ${fmt(endOf(src))}`);
    }
  };
  const unschedule = (id, quiet) => {
    commit((s) => {
      const b = s.blocks.find((x) => x.id === id); if (!b) return s;
      const t = { id: uid(), title: b.title, dur: b.dur, cat: b.cat, ...(b.items ? { items: b.items } : {}) };
      return { ...s, blocks: s.blocks.filter((x) => x.id !== id), tasks: [t, ...s.tasks] };
    });
    if (!quiet) flash('Riportato nel backlog');
    setEditId(null);
  };

  const advice = useMemo(() => analyze(state, now), [state, now]);
  const reviewCount = advice.filter((a) => a.level === 'warn' || a.level === 'tip').length;
  const editing = state.blocks.find((b) => b.id === editId);
  const er = energyRanges(state.energy);

  const loadExample = () => setConfirm({
    title: 'Caricare la giornata d\'esempio?', text: 'Sostituisce i blocchi, il backlog e le fasce di energia attuali. Puoi annullare con Ctrl+Z.', confirm: 'Carica esempio',
    onYes: () => { commit(() => exampleDay()); setConfirm(null); flash('Giornata d\'esempio caricata'); },
  });
  const clearDay = () => setConfirm({
    title: `Svuotare ${dayLabel(date)}?`, text: 'Rimuove blocchi e fasce di energia di questo giorno. Gli altri giorni non cambiano e le attività non completate tornano nel backlog.', confirm: 'Svuota giornata',
    onYes: () => { commit((s) => ({ ...emptyDay(), tasks: [...s.tasks, ...s.blocks.filter((b) => !b.done && b.cat !== 'buffer').map((b) => ({ id: uid(), title: b.title, dur: b.dur, cat: b.cat, ...(b.items ? { items: b.items } : {}) }))] })); setConfirm(null); flash('Giornata svuotata, attività non completate nel backlog'); },
  });

  const CoachPanel = (
    <div className="space-y-3 p-3 sm:p-4">
      <Stats blocks={state.blocks} />
      <Coach advice={advice} onAction={onAction} />
      <TipCard />
      <section className="rounded-xl border border-line bg-panel p-3.5">
        <h3 className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-ink"><Zap size={14} /> Azioni rapide</h3>
        <div className="grid grid-cols-2 gap-1.5">
          <button onClick={loadExample} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-2 py-2 text-[11.5px] font-semibold text-ink hover:border-ink"><Sparkles size={13} /> Giornata esempio</button>
          <button onClick={() => setExportOpen(true)} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-2 py-2 text-[11.5px] font-semibold text-ink hover:border-ink"><FileText size={13} /> Esporta piano</button>
          <button onClick={clearDay} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-2 py-2 text-[11.5px] font-semibold text-ink hover:border-ink"><RotateCcw size={13} /> Nuova giornata</button>
          <button onClick={undo} disabled={!history.length} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-2 py-2 text-[11.5px] font-semibold text-ink hover:border-ink disabled:opacity-40"><Undo2 size={13} /> Annulla</button>
          <button onClick={rollover} title="Sposta al giorno dopo i blocchi non completati (riunioni e buffer esclusi)" className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-2 py-2 text-[11.5px] font-semibold text-ink hover:border-ink"><ChevronRight size={13} /> Rimanda a domani</button>
          <button onClick={copyEnergyFrom} title="Copia le fasce di alta energia dal giorno precedente" className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-2 py-2 text-[11.5px] font-semibold text-ink hover:border-ink"><Flame size={13} /> Fasce di ieri</button>
        </div>
        <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-mute">
          <span className={`h-1.5 w-1.5 rounded-full ${saved ? 'bg-[var(--ok)]' : 'bg-[var(--warn)]'}`} />
          {saved ? 'Salvato automaticamente in questo browser' : 'Salvataggio non disponibile in questa finestra'}
        </p>
      </section>
    </div>
  );

  return (
    <div className="flex h-full flex-col bg-bg text-ink">
      {/* top bar */}
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-panel px-4 py-2.5 sm:px-5">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-ink text-panel"><Timer size={15} /></span>
          <span className="text-[15px] font-semibold tracking-tight">Ritmo</span>
          <span className="hidden text-xs text-mute lg:inline">Time Blocking</span>
        </div>
        <div className="relative order-3 w-full min-w-0 sm:order-none sm:w-auto sm:flex-1 sm:max-w-md">
          <Target size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
          <label htmlFor="day-theme" className="sr-only">Tema della giornata</label>
          <input id="day-theme" value={state.theme} onChange={(e) => commit((s) => ({ ...s, theme: e.target.value }), true)}
            onFocus={() => setThemeFocus(true)} onBlur={() => setTimeout(() => setThemeFocus(false), 150)}
            placeholder="Tema della giornata…" autoComplete="off"
            className="w-full rounded-lg border border-line bg-bg py-1.5 pl-8 pr-3 text-[13px] font-medium text-ink outline-none transition placeholder:font-normal placeholder:text-faint focus:border-ink" />
          {themeFocus && (
            <div className="anim-in absolute left-0 right-0 top-full z-40 mt-1 flex flex-wrap gap-1 rounded-lg border border-line bg-panel p-2 shadow-lift">
              {THEMES.map((t) => <button key={t} onMouseDown={(e) => e.preventDefault()} onClick={() => { commit((s) => ({ ...s, theme: t })); setThemeFocus(false); }} className="rounded-md bg-hover px-2 py-1 text-xs text-ink hover:bg-line">{t}</button>)}
            </div>
          )}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden items-center gap-1.5 rounded-lg bg-energy-soft px-2.5 py-1.5 text-xs text-energy-ink md:flex" title="Clicca o trascina sulla colonna 🔥 della timeline">
            <Flame size={13} />
            <span className="font-medium">{er.length ? er.map(([a, b]) => `${fmt(a)}–${fmt(b)}`).join(' · ') : 'Segna le ore di alta energia'}</span>
          </div>
          <button onClick={() => setCoachOpen(true)} className="relative inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-ink xl:hidden max-md:hidden">
            <PanelRight size={14} /> Coach
            {reviewCount > 0 && <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-mono text-[10px] text-white">{reviewCount}</span>}
          </button>
          <IconBtn label="Promemoria" onClick={() => setNotifyOpen(true)} className="relative h-8 w-8">
            {notify.on || notify.end ? <Bell size={16} /> : <BellOff size={16} />}
            {(notify.on || notify.end) && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent" />}
          </IconBtn>
          <IconBtn label={dark === 'dark' || (!dark && matchMedia('(prefers-color-scheme: dark)').matches) ? 'Tema chiaro' : 'Tema scuro'}
            onClick={() => setDark((d) => ((d === 'dark' || (!d && matchMedia('(prefers-color-scheme: dark)').matches)) ? 'light' : 'dark'))} className="h-8 w-8">
            {dark === 'dark' || (!dark && matchMedia('(prefers-color-scheme: dark)').matches) ? <Sun size={16} /> : <Moon size={16} />}
          </IconBtn>
        </div>
      </header>
      {state.sample && (
        <div className="flex items-center gap-2 border-b border-line bg-accent-soft px-5 py-1.5 text-[12px] text-ink">
          <Info size={13} className="text-accent" /> Stai vedendo una giornata d'esempio. Modificala liberamente, parti da zero con "Nuova giornata" o usa le frecce in alto per pianificare altri giorni.
        </div>
      )}

      {/* body */}
      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[300px_1fr] xl:grid-cols-[300px_1fr_340px]">
        <aside className={`min-h-0 border-r border-line bg-side ${tab === 'backlog' ? 'block' : 'hidden'} md:block`}>
          <Backlog tasks={state.tasks} setTasks={setTasks} onSchedule={(t) => { schedule(t); setTab('day'); }} onDragTask={setDragTask} />
        </aside>
        <main className={`min-h-0 min-w-0 flex-col ${tab === 'day' ? 'flex' : 'hidden'} md:flex`}>
          <DayNav date={date} setDate={setDate} store={store} dragTask={dragTask} onDropOnDay={scheduleOnDay} />
          <Timeline key={date} isToday={isToday} dateText={date < today ? 'Giornata passata · consultazione e revisione' : 'Pianificazione futura'} state={state} setBlocks={setBlocks} setEnergy={setEnergy} now={now} nowLive={nowLive}
            dragTask={dragTask} onDropTask={dropTask} onEdit={setEditId} onReflow={reflow} sim={sim} setSim={setSim} checkpoint={checkpoint} />
        </main>
        <aside className={`min-h-0 overflow-y-auto border-l border-line bg-side ${tab === 'coach' ? 'block' : 'hidden'} xl:block`}>
          {CoachPanel}
        </aside>
      </div>

      {/* phone tabs */}
      <nav className="grid grid-cols-3 border-t border-line bg-panel md:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        {[['backlog', 'Da pianificare', ListTodo, state.tasks.length], ['day', 'Giornata', CalendarDays, 0], ['coach', 'Coach', Wand2, reviewCount]].map(([k, l, I, n]) => (
          <button key={k} onClick={() => setTab(k)} aria-pressed={tab === k} className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${tab === k ? 'text-ink' : 'text-mute'}`}>
            <I size={18} />{l}
            {n > 0 && <span className="absolute right-[calc(50%-22px)] top-1 rounded-full bg-accent px-1 font-mono text-[9.5px] text-white">{n}</span>}
          </button>
        ))}
      </nav>

      {/* coach drawer (md–xl) */}
      {coachOpen && (
        <div className="fixed inset-0 z-40 hidden bg-[var(--scrim)] md:block xl:hidden" onPointerDown={(e) => e.target === e.currentTarget && setCoachOpen(false)}>
          <div className="anim-slide absolute inset-y-0 right-0 w-[360px] max-w-full overflow-y-auto border-l border-line bg-side shadow-lift">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <span className="text-[13px] font-semibold">Coach & bilancio</span>
              <IconBtn label="Chiudi" onClick={() => setCoachOpen(false)}><X size={16} /></IconBtn>
            </div>
            {CoachPanel}
          </div>
        </div>
      )}

      {editing && <Editor key={editing.id} block={editing} onClose={() => setEditId(null)}
        onSave={(b) => { setBlocks((bs) => sortBlocks(bs.map((x) => (x.id === b.id ? { ...b, title: b.title.trim() || 'Senza titolo' } : x)))); setEditId(null); }}
        onDelete={(id) => { setBlocks((bs) => bs.filter((x) => x.id !== id)); setEditId(null); flash('Blocco eliminato · Ctrl+Z per annullare'); }}
        onUnschedule={(id) => unschedule(id)} onMove={moveToDay} date={date} />}
      {exportOpen && <ExportDialog text={toMarkdown(state, date)} onClose={() => setExportOpen(false)} />}
      {confirm && <Confirm {...confirm} onNo={() => setConfirm(null)} />}
      {notifyOpen && <NotifyMenu cfg={notify} setCfg={setNotify} onClose={() => setNotifyOpen(false)} onTest={testAlert} />}
      <AlertStack alerts={alerts} onDismiss={dismissAlert} onDone={alertDone} onExtend={alertExtend} onOpen={alertOpen} />
      {toast && (
        <div key={toast.k} role="status" className="anim-toast fixed bottom-20 left-1/2 z-[60] max-w-[calc(100%-32px)] -translate-x-1/2 rounded-xl bg-ink px-4 py-2.5 text-[12.5px] font-medium text-panel shadow-lift md:bottom-6">
          {toast.msg}
        </div>
      )}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
window.__ready = true;
