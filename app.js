/* ============================================================
   LifePlanner — app.js
   100% static, zero dependencies. All data lives in localStorage.
   ============================================================ */
'use strict';

/* ---------------- tiny helpers ---------------- */
const $  = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const uid = () => 'id' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
const num = n => Math.round(n).toLocaleString('en-IN');
const pad2 = n => String(n).padStart(2, '0');
const dkey = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const todayKey = () => dkey(new Date());
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const prettyDate = k => { const d = fromKey(k); return DAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate(); };
const minsLabel = m => pad2(Math.floor(m / 60)) + ':' + pad2(m % 60);
const RM = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

/* seeded RNG so sample data looks organic but stable */
function mulberry32(seed){ return function(){ seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------------- safe storage (works even if localStorage is blocked) ---------------- */
const store = (() => {
  let ok = true;
  try { localStorage.setItem('__lp_test', '1'); localStorage.removeItem('__lp_test'); }
  catch (e) { ok = false; }
  const mem = {};
  return {
    ok,
    get(k){ try { return ok ? localStorage.getItem(k) : (mem[k] ?? null); } catch (e) { return mem[k] ?? null; } },
    set(k, v){ mem[k] = v; if (ok) { try { localStorage.setItem(k, v); } catch (e) {} } }
  };
})();
const LS_KEY = 'lifeplanner.v1';

/* ---------------- constants ---------------- */
const CATS = [
  { id:'Home',      color:'#a78bfa', emoji:'🏠' },
  { id:'Food',      color:'#ffb86b', emoji:'🍜' },
  { id:'Fun',       color:'#ff8fab', emoji:'🎉' },
  { id:'Shopping',  color:'#5bc8d6', emoji:'🛍️' },
  { id:'Transport', color:'#ffd166', emoji:'🚌' },
  { id:'Health',    color:'#7bd88f', emoji:'💊' },
];
const MOOD_LABEL = { 1:'Low', 2:'Okay', 3:'Good', 4:'Great' };
const MOOD_EMOJI = { 1:'🌧️', 2:'⛅', 3:'🌤️', 4:'🌈' };
const WHEEL_COLORS = ['#ff8fab','#ffd166','#7bd88f','#5bc8d6','#a78bfa','#ffb86b','#f4978e','#8ecae6'];
const BLOCK_COLORS = ['#ffd6e3','#fff0c2','#d3f2dc','#d4f1f6','#e6ddff','#ffe4c7'];
const FLOWER_PALETTES = [['#ff8fab','#ffd166'],['#a78bfa','#ffe08a'],['#f4978e','#fff3b0'],['#8ecae6','#ffd166'],['#ffb86b','#ff8fab'],['#e5989b','#ffe08a']];

/* ---------------- sample data ---------------- */
function sampleState(){
  const now = new Date();
  const TK = dkey(now);
  const rnd = mulberry32(20261220);
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const between = (a, b) => a + rnd() * (b - a);

  const history = {};
  const notes = ['Beach day! 🏖️','Deadline stress 😮‍💨','Great coffee & a long walk','Movie night with family','Felt slow but cozy','Cooked something new 🍝','Rainy day, good book','Called an old friend 💛','Slept badly, dragging','Little wins everywhere'];
  const start = new Date(now.getFullYear(), 0, 1);
  for (let d = new Date(start); dkey(d) < TK; d = addDays(d, 1)) {
    const k = dkey(d);
    const weekend = d.getDay() === 0 || d.getDay() === 6;
    history[k] = {
      water: Math.round(between(2, 8)),
      steps: Math.round(between(weekend ? 4000 : 2500, weekend ? 13000 : 10500) / 50) * 50,
      pages: rnd() < 0.24 ? 0 : Math.round(between(6, 52)),
      sleepH: Math.round(between(5.5, 8.6) * 2) / 2,
      sleepQ: Math.round(between(1.6, 4)),
      mood: rnd() < 0.08 ? null : clamp(Math.round(between(1, 4.4) + (weekend ? 0.4 : 0)), 1, 4),
      note: rnd() < 0.14 ? pick(notes) : '',
      focus: Math.round(between(0, 3.4)),
    };
  }
  history[TK] = { water:3, steps:4200, pages:12, sleepH:7.5, sleepQ:3, mood:null, note:'', focus:1 };

  /* spending for the current month */
  const spending = [];
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const catWeights = [['Food',.34],['Transport',.2],['Fun',.16],['Shopping',.12],['Home',.1],['Health',.8]];
  const catAmt = { Home:[300,2200], Food:[90,650], Fun:[180,950], Shopping:[350,2600], Transport:[40,320], Health:[150,900] };
  const catNotes = { Home:['Groceries','Electricity bill','Cleaning supplies'], Food:['Lunch out','Coffee & croissant','Dinner with Asha','Street food'], Fun:['Movie tickets','Board game night','Concert'], Shopping:['New kurta','Sneakers','Bookstore splurge'], Transport:['Auto rickshaw','Metro card top-up','Cab home'], Health:['Pharmacy','Yoga class','Dentist'] };
  for (let d = new Date(monthStart); dkey(d) < TK; d = addDays(d, 1)) {
    const n = rnd() < 0.25 ? 0 : (rnd() < 0.6 ? 1 : 2);
    for (let i = 0; i < n; i++) {
      let r = rnd() * catWeights.reduce((s, c) => s + c[1], 0), cat = 'Food';
      for (const [c, w] of catWeights) { r -= w; if (r <= 0) { cat = c; break; } }
      const [a, b] = catAmt[cat];
      spending.push({ id: uid(), cat, amount: Math.round(between(a, b) / 10) * 10, note: pick(catNotes[cat]), dateKey: dkey(d) });
    }
  }
  spending.push({ id: uid(), cat:'Food', amount:180, note:'Morning cappuccino', dateKey: TK });
  spending.push({ id: uid(), cat:'Transport', amount:120, note:'Auto to office', dateKey: TK });

  return {
    version: 1,
    settings: { name:'Maya', theme:'light', sounds:false, stepGoal:8000, waterGoal:8, dailyBudget:500, monthBudget:25000, lastTab:'today', skyPreview:'auto' },
    history,
    tasks: [
      { id: uid(), text:'Morning yoga + stretch', done:true,  star:false },
      { id: uid(), text:'Send design review to Asha', done:false, star:true },
      { id: uid(), text:'Book the Goa flights ✈️', done:false, star:true },
      { id: uid(), text:'30 min Spanish practice', done:false, star:false },
      { id: uid(), text:'Call Dad about birthday plans', done:true, star:false },
      { id: uid(), text:'Prep tomorrow\u2019s presentation', done:false, star:false },
    ],
    habits: [
      { id:uid(), name:'Drink water', doneDate:TK },
      { id:uid(), name:'Read for 20 minutes', doneDate:'' },
      { id:uid(), name:'Stretch', doneDate:'' },
    ],
    routines: [],
    exercises: [],
    workoutLogs: [],
    movies: [
      { id:uid(), title:'The Grand Budapest Hotel', watched:false },
      { id:uid(), title:'Spirited Away', watched:false },
      { id:uid(), title:'Knives Out', watched:false },
    ],
    timeline: [
      { id: uid(), label:'Deep work', start:540,  dur:120, color:0 },
      { id: uid(), label:'Lunch + walk', start:750, dur:45, color:2 },
      { id: uid(), label:'Design calls', start:900, dur:60, color:4 },
      { id: uid(), label:'Gym', start:1080, dur:60, color:1 },
      { id: uid(), label:'Reading', start:1290, dur:45, color:3 },
    ],
    goals: [
      { id:'g1', title:'Run a 10K 🏃‍♀️', color:'#ff8fab', subtasks:[
        { id:uid(), text:'Buy proper running shoes', done:true },
        { id:uid(), text:'Run 3× a week for a month', done:true },
        { id:uid(), text:'Finish a 5K non-stop', done:true },
        { id:uid(), text:'Register for the January 10K', done:false },
        { id:uid(), text:'Race day — just finish!', done:false },
      ]},
      { id:'g2', title:'Learn Spanish 🇪🇸', color:'#ffd166', subtasks:[
        { id:uid(), text:'30-day Duolingo streak', done:true },
        { id:uid(), text:'Learn 500 core words', done:true },
        { id:uid(), text:'First conversation class', done:false },
        { id:uid(), text:'Watch a show with ES subtitles', done:false },
        { id:uid(), text:'Plan the dream Mexico trip', done:false },
      ]},
      { id:'g3', title:'Read 12 books this year 📚', color:'#7bd88f', subtasks:[
        { id:uid(), text:'Finish 6 books', done:true },
        { id:uid(), text:'Finish 9 books', done:true },
        { id:uid(), text:'Finish book #11', done:false },
        { id:uid(), text:'Book #12 before Dec 31', done:false },
      ]},
    ],
    trips: [
      { id:'t1', dest:'Goa', emoji:'🏖️', dates:'Jan 15 – 19', start:addDays(now, 26).toISOString().slice(0,10), bg:['#ffe0b5','#ffadad'], packing:[
        { id:uid(), text:'Sunscreen SPF 50', packed:true },
        { id:uid(), text:'Swimwear', packed:false },
        { id:uid(), text:'Flip-flops', packed:true },
        { id:uid(), text:'Camera + charger', packed:false },
        { id:uid(), text:'Power bank', packed:false },
        { id:uid(), text:'Beach reads 📚', packed:true },
        { id:uid(), text:'Sunglasses', packed:false },
      ]},
      { id:'t2', dest:'Coorg weekend', emoji:'⛰️', dates:'Feb 6 – 8', start:addDays(now, 48).toISOString().slice(0,10), bg:['#c9f2d0','#9adbc5'], packing:[
        { id:uid(), text:'Trekking shoes', packed:false },
        { id:uid(), text:'Warm jacket', packed:true },
        { id:uid(), text:'Rain poncho', packed:false },
        { id:uid(), text:'Coffee money ☕', packed:true },
        { id:uid(), text:'Binoculars', packed:false },
      ]},
    ],
    jars: [
      { id:'j1', name:'Rainy-day fund ☔', target:50000,  saved:27500 },
      { id:'j2', name:'Japan 2027 🗾',    target:150000, saved:42000 },
      { id:'j3', name:'New laptop 💻',    target:80000,  saved:61600 },
    ],
    spending,
    birthdays: [
      { id:'b1', name:'Asha',   month:12, day:24, emoji:'👯‍♀️' },
      { id:'b2', name:'Dad',    month:1,  day:8,  emoji:'👨' },
      { id:'b3', name:'Grandma',month:2,  day:11, emoji:'👵' },
      { id:'b4', name:'Mom',    month:3,  day:2,  emoji:'👩' },
      { id:'b5', name:'Rohan',  month:4,  day:18, emoji:'🧑' },
    ],
    chores: ['Vacuum','Laundry','Dusting','Bathroom','Dishes','Trash','Groceries','Water plants'],
    lastChore: null,
    plants: [
      { id:'p1', name:'Monty', species:'Monstera', every:4,  last:addDays(now,-3), hue:140, leaves:4 },
      { id:'p2', name:'Basil', species:'Basil',    every:2,  last:addDays(now,-2), hue:110, leaves:6 },
      { id:'p3', name:'Spike', species:'Snake plant', every:10, last:addDays(now,-3), hue:150, leaves:3 },
      { id:'p4', name:'Fern',  species:'Fern',     every:3,  last:addDays(now,-4), hue:125, leaves:5 },
    ].map(p => ({ ...p, last: dkey(p.last) })),
    books: [
      { id:'bk1', title:'The Song of Achilles', author:'Madeline Miller', pages:378, read:214, color:'#e07a8b', status:'reading', h:178 },
      { id:'bk2', title:'Atomic Habits', author:'James Clear', pages:320, read:320, color:'#f2a65a', status:'finished', h:166 },
      { id:'bk3', title:'The Alchemist', author:'Paulo Coelho', pages:208, read:208, color:'#5bc8d6', status:'finished', h:150 },
      { id:'bk4', title:'Project Hail Mary', author:'Andy Weir', pages:496, read:0, color:'#a78bfa', status:'want', h:186 },
      { id:'bk5', title:'Pachinko', author:'Min Jin Lee', pages:496, read:0, color:'#6fce8e', status:'want', h:180 },
      { id:'bk6', title:'Ikigai', author:'García & Miralles', pages:208, read:208, color:'#ffd166', status:'finished', h:148 },
      { id:'bk7', title:'The Psychology of Money', author:'Morgan Housel', pages:256, read:96, color:'#f4978e', status:'reading', h:160 },
    ],
    currentBookId: 'bk1',
    garden: [
      { id:uid(), type:0, pal:0, seed:11 }, { id:uid(), type:1, pal:2, seed:23 },
      { id:uid(), type:2, pal:1, seed:37 }, { id:uid(), type:0, pal:3, seed:41 },
      { id:uid(), type:1, pal:4, seed:53 }, { id:uid(), type:2, pal:5, seed:67 },
    ],
    totalFocus: 27,
  };
}

function emptyState(){
  const s = sampleState();
  return {
    version:1,
    settings:{ ...s.settings, name:'Friend', lastTab:'today', skyPreview:'auto' },
    history:{}, tasks:[], timeline:[], goals:[], trips:[], habits:[], routines:[], exercises:[], workoutLogs:[], movies:[],
    jars:[{ id:uid(), name:'My first jar 🫙', target:50000, saved:0 }],
    spending:[], birthdays:[], chores:s.chores, lastChore:null, plants:[],
    books:[], currentBookId:null, garden:[], totalFocus:0,
  };
}

/* ---------------- state load / save ---------------- */
let firstRun = false;
let state;
try {
  const raw = store.get(LS_KEY);
  if (raw) { const p = JSON.parse(raw); state = (p && p.version === 1 && p.settings && p.history) ? p : null; }
} catch (e) { state = null; }
if (!state) { state = sampleState(); firstRun = true; }
function normalizeState(data){
  data.habits = Array.isArray(data.habits) ? data.habits : [];
  data.routines = Array.isArray(data.routines) ? data.routines : [];
  data.exercises = Array.isArray(data.exercises) ? data.exercises : [];
  data.workoutLogs = Array.isArray(data.workoutLogs) ? data.workoutLogs : [];
  data.movies = Array.isArray(data.movies) ? data.movies : [];
  data.movies = data.movies.map(m => typeof m === 'string' ? { id:uid(), title:m, watched:false } : m);
  data.chores = Array.isArray(data.chores) ? data.chores : [];
  return data;
}
state = normalizeState(state);

let TK = todayKey();
let saveTimer = null;
function save(){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => store.set(LS_KEY, JSON.stringify(state)), 120);
}
window.addEventListener('beforeunload', () => store.set(LS_KEY, JSON.stringify(state)));

function day(k){
  if (!state.history[k]) state.history[k] = { water:0, steps:0, pages:0, sleepH:null, sleepQ:null, mood:null, note:'', focus:0 };
  return state.history[k];
}
const D = () => day(TK);
const spentOn = k => state.spending.filter(e => e.dateKey === k).reduce((s, e) => s + e.amount, 0);
const goalPct = g => g.subtasks.length ? Math.round(100 * g.subtasks.filter(t => t.done).length / g.subtasks.length) : 0;

/* ---------------- UI helpers ---------------- */
function toast(msg){
  const box = $('#toasts');
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  box.appendChild(t);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 2600);
}

let editorContext = null;
function openEditor(kind, id, title, fields){
  editorContext = { kind, id: id || null };
  $('#editTitle').textContent = title;
  $('#editDeleteBtn').hidden = !id || kind === 'workout-log';
  $('#editFields').innerHTML = fields.map(f => {
    const value = esc(f.value ?? '');
    const field = f.type === 'textarea'
      ? '<textarea data-editor-field="' + f.key + '" rows="4"' + (f.required ? ' required' : '') + '>' + value + '</textarea>'
      : '<input type="' + (f.type || 'text') + '" data-editor-field="' + f.key + '" value="' + value + '"' +
        (f.required ? ' required' : '') + (f.min !== undefined ? ' min="' + f.min + '"' : '') +
        (f.max !== undefined ? ' max="' + f.max + '"' : '') + '>';
    return '<label>' + esc(f.label) + field + '</label>';
  }).join('');
  $('#editModal').hidden = false;
  const first = $('#editFields').querySelector('input,textarea');
  if (first) first.focus();
}
function editorFields(kind, item){
  const f = (key, label, type, value, options = {}) => ({ key, label, type, value, ...options });
  if (kind === 'habit') return [f('name','Habit','text',item?.name || '',{required:true})];
  if (kind === 'goal') return [
    f('title','Goal','text',item?.title || '',{required:true}),
    f('color','Mountain flag color','color',item?.color || '#ff8fab')
  ];
  if (kind === 'trip') return [
    f('dest','Destination','text',item?.dest || '',{required:true}),
    f('emoji','Emoji','text',item?.emoji || '✈️'),
    f('dates','Dates label','text',item?.dates || ''),
    f('start','Start date','date',item?.start || TK,{required:true}),
    f('packing','Packing list (one item per line)','textarea',(item?.packing || []).map(p => p.text).join('\n'))
  ];
  if (kind === 'birthday') return [
    f('name','Name','text',item?.name || '',{required:true}),
    f('month','Month (1–12)','number',item?.month || 1,{min:1,max:12,required:true}),
    f('day','Day (1–31)','number',item?.day || 1,{min:1,max:31,required:true}),
    f('emoji','Emoji','text',item?.emoji || '🎂')
  ];
  if (kind === 'plant') return [
    f('name','Plant name','text',item?.name || '',{required:true}),
    f('species','Species','text',item?.species || ''),
    f('every','Water every (days)','number',item?.every || 7,{min:1,max:365,required:true})
  ];
  if (kind === 'book') return [
    f('title','Title','text',item?.title || '',{required:true}),
    f('author','Author','text',item?.author || ''),
    f('pages','Total pages','number',item?.pages || 1,{min:1,max:100000,required:true})
  ];
  if (kind === 'routine') return [
    f('name','Routine name','text',item?.name || '',{required:true}),
    f('moves','Exercises (one per line)','textarea',(item?.moves || []).join('\n'),{required:true})
  ];
  if (kind === 'exercise') return [
    f('name','Exercise','text',item?.name || '',{required:true}),
    f('minutes','Minutes','number',item?.minutes || 5,{min:1,max:240,required:true})
  ];
  if (kind === 'movie') return [f('title','Movie title','text',item?.title || '',{required:true})];
  if (kind === 'workout-log') return [
    f('minutes','Minutes','number',20,{min:1,max:600,required:true}),
    f('note','Workout notes','text','')
  ];
  return [];
}
function openEntityEditor(kind, id, title){
  const collections = { habit:'habits', goal:'goals', trip:'trips', birthday:'birthdays', plant:'plants', book:'books', routine:'routines', exercise:'exercises', movie:'movies' };
  const collection = collections[kind];
  const item = id && collection
    ? state[collection].find(x => x.id === id)
    : null;
  if (id && !item) return;
  openEditor(kind, id, title, editorFields(kind, item));
}
function closeEditor(){ editorContext = null; $('#editModal').hidden = true; }
function saveEditor(){
  if (!editorContext) return;
  const inputs = $$('#editFields [data-editor-field]');
  const invalid = inputs.find(input => !input.checkValidity());
  if (invalid) { invalid.reportValidity(); return; }
  const fields = Object.fromEntries(inputs.map(input => [input.dataset.editorField, input.value.trim()]));
  const { kind, id } = editorContext;
  const byId = (list, key = id) => list.find(x => x.id === key);
  if (kind === 'habit') {
    const item = id ? byId(state.habits) : { id:uid(), doneDate:'' };
    item.name = fields.name;
    if (!id) state.habits.push(item);
  } else if (kind === 'goal') {
    const item = id ? byId(state.goals) : { id:uid(), subtasks:[] };
    item.title = fields.title; item.color = fields.color;
    if (!id) state.goals.push(item);
    selectedGoalId = item.id;
  } else if (kind === 'trip') {
    const item = id ? byId(state.trips) : { id:uid(), bg:['#ffe0b5','#ffadad'], packing:[] };
    item.dest = fields.dest; item.emoji = fields.emoji || '✈️'; item.dates = fields.dates;
    item.start = fields.start;
    item.packing = fields.packing.split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(text => {
      const old = item.packing.find(p => p.text === text);
      return old || { id:uid(), text, packed:false };
    });
    if (!id) state.trips.push(item);
  } else if (kind === 'birthday') {
    const item = id ? byId(state.birthdays) : { id:uid() };
    item.name = fields.name; item.month = +fields.month; item.day = +fields.day; item.emoji = fields.emoji || '🎂';
    if (!id) state.birthdays.push(item);
  } else if (kind === 'plant') {
    const item = id ? byId(state.plants) : { id:uid(), last:TK, hue:130, leaves:4 };
    item.name = fields.name; item.species = fields.species; item.every = +fields.every;
    if (!id) state.plants.push(item);
  } else if (kind === 'book') {
    const item = id ? byId(state.books) : { id:uid(), read:0, status:'want', color:WHEEL_COLORS[Math.floor(Math.random()*WHEEL_COLORS.length)], h:170 };
    item.title = fields.title; item.author = fields.author; item.pages = +fields.pages;
    item.read = Math.min(item.read, item.pages);
    if (item.read >= item.pages) item.status = 'finished';
    else if (item.status === 'finished') item.status = item.read ? 'reading' : 'want';
    if (!id) state.books.push(item);
    selectedBookId = item.id;
  } else if (kind === 'routine') {
    const item = id ? byId(state.routines) : { id:uid() };
    item.name = fields.name; item.moves = fields.moves.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    if (!id) state.routines.push(item);
  } else if (kind === 'exercise') {
    const item = id ? byId(state.exercises) : { id:uid() };
    item.name = fields.name; item.minutes = +fields.minutes;
    if (!id) state.exercises.push(item);
  } else if (kind === 'movie') {
    if (id) state.movies[state.movies.findIndex(x => x.id === id)] = { ...byId(state.movies), title:fields.title };
    else state.movies.push({ id:uid(), title:fields.title, watched:false });
  } else if (kind === 'workout-log') {
    state.workoutLogs.push({ id:uid(), date:TK, minutes:+fields.minutes, note:fields.note });
  }
  save(); closeEditor(); renderAll();
}
function deleteEditorItem(){
  if (!editorContext?.id) return;
  const { kind, id } = editorContext;
  const collections = { habit:'habits', goal:'goals', trip:'trips', birthday:'birthdays', plant:'plants', book:'books', routine:'routines', exercise:'exercises', movie:'movies' };
  const collection = collections[kind];
  if (!collection) return;
  state[collection] = state[collection].filter(x => x.id !== id);
  if (kind === 'goal' && selectedGoalId === id) selectedGoalId = null;
  if (kind === 'book' && state.currentBookId === id) state.currentBookId = null;
  if (kind === 'book' && selectedBookId === id) selectedBookId = null;
  save(); closeEditor(); renderAll();
}

function confetti(n = 26){
  if (RM) return;
  const layer = $('#confettiLayer');
  const colors = ['#ff8fab','#ffd166','#7bd88f','#5bc8d6','#a78bfa','#ffb86b'];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.className = 'confetti-piece';
    p.style.left = (8 + Math.random() * 84) + 'vw';
    p.style.background = colors[i % colors.length];
    p.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px');
    p.style.animationDelay = (Math.random() * .25) + 's';
    p.style.transform = 'rotate(' + Math.random() * 360 + 'deg)';
    layer.appendChild(p);
    setTimeout(() => p.remove(), 1900);
  }
}

/* animated counters */
function setNum(el, value, fmt){
  if (!el) return;
  fmt = fmt || (v => num(v));
  const from = parseFloat(el.dataset.v || '0');
  el.dataset.v = value;
  if (RM || from === value) { el.textContent = fmt(value); return; }
  const t0 = performance.now(), dur = 450;
  (function step(t){
    const k = clamp((t - t0) / dur, 0, 1);
    const eased = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(from + (value - from) * eased);
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  })(t0);
}

/* gentle sounds (off by default) */
let audioCtx = null;
function beep(freq, dur = .06, type = 'sine', gain = .05){
  if (!state.settings.sounds) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(.0001, audioCtx.currentTime + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) {}
}
const chime = () => { beep(660, .12); setTimeout(() => beep(880, .16), 130); setTimeout(() => beep(1100, .22), 280); };

/* tooltip */
const tipEl = () => $('#tooltip');
document.addEventListener('mouseover', e => {
  const t = e.target.closest('[data-tip]');
  const tip = tipEl();
  if (t) {
    tip.textContent = t.dataset.tip;
    tip.hidden = false;
    const x = clamp(e.clientX + 14, 8, window.innerWidth - 250);
    const y = clamp(e.clientY + 16, 8, window.innerHeight - 60);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  } else if (!tip.hidden) tip.hidden = true;
});
document.addEventListener('mouseout', e => { if (e.target.closest && e.target.closest('[data-tip]')) tipEl().hidden = true; });

/* svg path positioning with graceful fallback */
function pathPos(pathEl, frac, fallback){
  frac = clamp(frac, 0, 1);
  try {
    const L = pathEl.getTotalLength();
    const p = pathEl.getPointAtLength(L * frac);
    return { x: p.x, y: p.y };
  } catch (e) { return fallback(frac); }
}

/* ---------------- theme & nav ---------------- */
function applyTheme(){
  document.documentElement.dataset.theme = state.settings.theme;
  const dark = state.settings.theme === 'dark';
  $('#themeLabel').textContent = dark ? 'Light mode' : 'Dark mode';
  $('#themeIcon').innerHTML = dark
    ? '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5 5l2.1 2.1M16.9 16.9L19 19M19 5l-2.1 2.1M7.1 16.9L5 19"/>'
    : '<path d="M20 14.5A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.5z"/>';
  $('#themeEmojiMobile').textContent = dark ? '☀️' : '🌙';
}
function nav(tab){
  state.settings.lastTab = tab; save();
  $$('.tab').forEach(s => s.classList.toggle('active', s.id === 'tab-' + tab));
  $$('.nav-btn[data-tab], .mnav-btn[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  window.scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' });
}

/* ---------------- TODAY: sky ---------------- */
function skyPhase(){
  const p = state.settings.skyPreview;
  if (p && p !== 'auto') return p;
  const h = new Date().getHours();
  if (h >= 5 && h < 8) return 'dawn';
  if (h >= 8 && h < 17) return 'day';
  if (h >= 17 && h < 20) return 'dusk';
  return 'night';
}
let starsBuilt = false;
function renderSky(){
  const scene = $('#skyScene');
  const phase = skyPhase();
  scene.className = 'sky-scene sky-' + phase;
  $$('.skypill').forEach(b => b.classList.toggle('active', b.dataset.mode === state.settings.skyPreview));

  const now = new Date();
  const h = now.getHours() + now.getMinutes() / 60;
  const orb = $('#skyOrb');
  const isNight = phase === 'night';
  orb.className = 'sky-orb ' + (isNight ? 'moon' : 'sun');
  let frac;
  if (phase === 'dawn') frac = .12;
  else if (phase === 'dusk') frac = .88;
  else if (phase === 'night') frac = .5;
  else frac = clamp((h - 6) / 12, .06, .94);
  orb.style.left = 'calc(' + (6 + frac * 78) + '% - 28px)';
  orb.style.top = (34 - Math.sin(frac * Math.PI) * 22) + '%';

  if (!starsBuilt) {
    const rnd = mulberry32(7);
    let html = '';
    for (let i = 0; i < 42; i++) {
      const s = 1 + rnd() * 2.2;
      html += '<i class="star" style="left:' + (rnd() * 98) + '%;top:' + (rnd() * 62) + '%;width:' + s + 'px;height:' + s + 'px;animation-delay:' + (rnd() * 2.6) + 's"></i>';
    }
    $('#skyStars').innerHTML = html;
    starsBuilt = true;
  }

  const greet = h < 5 ? 'Night owl mode' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Burning the midnight oil';
  const emoji = h < 5 ? '🌙' : h < 12 ? '☀️' : h < 17 ? '🌤️' : h < 22 ? '🌇' : '✨';
  $('#greeting').textContent = greet + ', ' + (state.settings.name || 'friend') + ' ' + emoji;
  $('#profileName').textContent = state.settings.name || 'Friend';
  $('#skyDate').textContent = now.toLocaleDateString(undefined, { weekday:'long', month:'long', day:'numeric' });
  if ($('#skyQuote') && !$('#skyQuote').textContent) $('#skyQuote').textContent = 'Small steps still move you forward.';

  const done = state.tasks.filter(t => t.done).length, total = state.tasks.length;
  const C = 213.6;
  $('#taskRingFg').style.strokeDashoffset = total ? C * (1 - done / total) : C;
  $('#taskRingText').textContent = done + '/' + total;
}
/* ---------------- TODAY: quick logs ---------------- */
function renderQuick(){
  const d = D(), s = state.settings;
  setNum($('#qWaterNum'), d.water);
  $('#qWaterBar').style.width = clamp(d.water / s.waterGoal * 100, 0, 100) + '%';
  $('#qWaterSub').textContent = d.water >= s.waterGoal ? 'goal smashed! 💦' : 'tap for +1 glass · goal ' + s.waterGoal;

  setNum($('#qStepsNum'), d.steps);
  $('#qStepsBar').style.width = clamp(d.steps / s.stepGoal * 100, 0, 100) + '%';
  $('#qStepsSub').textContent = d.steps >= s.stepGoal ? 'goal reached! 🎉' : num(Math.max(0, s.stepGoal - d.steps)) + ' to goal';

  setNum($('#qPagesNum'), d.pages);
  $('#qPagesBar').style.width = clamp(d.pages / 30 * 100, 0, 100) + '%';
  const bk = state.books.find(b => b.id === state.currentBookId);
  $('#qPagesSub').textContent = bk ? 'reading: ' + bk.title : 'pick a book in Library';

  const left = s.dailyBudget - spentOn(TK);
  setNum($('#qBudgetNum'), left, v => inr(v));
  $('#qBudgetBar').style.width = clamp(left / Math.max(1, s.dailyBudget) * 100, 0, 100) + '%';
  $('#qBudgetSub').textContent = left < 0 ? 'over by ' + inr(-left) + ' 😅' : 'of ' + inr(s.dailyBudget) + ' daily budget';
}

/* ---------------- TODAY: timeline ---------------- */
const T_START = 360, T_END = 1440; /* 6:00 → 24:00 */
function renderTimeline(){
  const ruler = $('#timelineRuler');
  if (!ruler.children.length) {
    let html = '';
    for (let m = T_START; m <= T_END; m += 180) {
      html += '<span class="ruler-tick" style="left:' + ((m - T_START) / (T_END - T_START) * 100) + '%">' + (m === 1440 ? '24:00' : minsLabel(m)) + '</span>';
    }
    ruler.innerHTML = html;
  }
  const track = $('#timelineTrack');
  track.innerHTML = state.timeline.map(b => {
    const left = (b.start - T_START) / (T_END - T_START) * 100;
    const width = b.dur / (T_END - T_START) * 100;
    return '<div class="tblock" data-id="' + b.id + '" style="left:' + left + '%;width:' + width + '%;background:' + BLOCK_COLORS[b.color % BLOCK_COLORS.length] + '">' +
      '<button class="tblock-del" data-action="block-del" data-id="' + b.id + '" aria-label="Delete block">✕</button>' +
      '<span class="tblock-label" data-tip="Double-click to rename">' + esc(b.label) + '</span>' +
      '<span class="tblock-time">' + minsLabel(b.start) + '–' + minsLabel(b.start + b.dur) + '</span></div>';
  }).join('') || '<div class="empty-msg" style="position:absolute;inset:14px">No blocks yet — add one and drag it around!</div>';
  renderBusy();
}
function renderBusy(){
  const iv = state.timeline.map(b => [b.start, b.start + b.dur]).sort((a, b) => a[0] - b[0]);
  let busy = 0, curS = null, curE = null;
  for (const [s, e] of iv) {
    if (curS === null) { curS = s; curE = e; }
    else if (s <= curE) curE = Math.max(curE, e);
    else { busy += curE - curS; curS = s; curE = e; }
  }
  if (curS !== null) busy += curE - curS;
  const span = T_END - T_START;
  $('#busyFill').style.width = clamp(busy / span * 100, 0, 100) + '%';
  $('#busyText').textContent = (busy / 60).toFixed(1).replace('.0','') + 'h busy · ' + ((span - busy) / 60).toFixed(1).replace('.0','') + 'h free';
}
function initTimelineDrag(){
  const track = $('#timelineTrack');
  let drag = null;
  track.addEventListener('pointerdown', e => {
    const block = e.target.closest('.tblock');
    if (!block || e.target.closest('.tblock-del') || e.target.tagName === 'INPUT') return;
    const b = state.timeline.find(x => x.id === block.dataset.id);
    if (!b) return;
    const rect = track.getBoundingClientRect();
    drag = { b, block, rect, x0: e.clientX, start0: b.start, moved: false };
    block.classList.add('dragging');
    try { block.setPointerCapture(e.pointerId); } catch (err) {}
  });
  track.addEventListener('pointermove', e => {
    if (!drag) return;
    const minsPerPx = (T_END - T_START) / drag.rect.width;
    let ns = drag.start0 + (e.clientX - drag.x0) * minsPerPx;
    ns = Math.round(ns / 15) * 15;
    ns = clamp(ns, T_START, T_END - drag.b.dur);
    if (ns !== drag.b.start) drag.moved = true;
    drag.b.start = ns;
    drag.block.style.left = ((ns - T_START) / (T_END - T_START) * 100) + '%';
    $('.tblock-time', drag.block).textContent = minsLabel(ns) + '–' + minsLabel(ns + drag.b.dur);
  });
  const end = () => {
    if (!drag) return;
    drag.block.classList.remove('dragging');
    if (drag.moved) { save(); renderBusy(); toast('Moved “' + drag.b.label + '” to ' + minsLabel(drag.b.start) + ' 🗓️'); }
    drag = null;
  };
  track.addEventListener('pointerup', end);
  track.addEventListener('pointercancel', end);
  track.addEventListener('dblclick', e => {
    const label = e.target.closest('.tblock-label');
    if (!label) return;
    const block = label.closest('.tblock');
    const b = state.timeline.find(x => x.id === block.dataset.id);
    if (!b) return;
    const input = document.createElement('input');
    input.type = 'text'; input.value = b.label; input.maxLength = 30;
    label.replaceWith(input);
    input.focus(); input.select();
    const commit = () => { b.label = input.value.trim() || b.label; save(); renderTimeline(); };
    input.addEventListener('blur', commit);
    input.addEventListener('keydown', ev => { if (ev.key === 'Enter') input.blur(); if (ev.key === 'Escape') { input.value = b.label; input.blur(); } });
  });
}

/* ---------------- TODAY: tasks ---------------- */
function renderTasks(){
  const list = $('#taskList');
  const sorted = [...state.tasks].sort((a, b) => (b.star - a.star) || (a.done - b.done));
  list.innerHTML = sorted.map(t =>
    '<li class="task-item' + (t.done ? ' done' : '') + '" data-id="' + t.id + '">' +
    '<label class="task-check"><input type="checkbox" data-change="task-toggle" data-id="' + t.id + '"' + (t.done ? ' checked' : '') + '><i></i></label>' +
    '<span class="task-text">' + esc(t.text) + '</span>' +
    '<button class="star-btn' + (t.star ? ' starred' : '') + '" data-action="task-star" data-id="' + t.id + '" aria-label="Toggle priority">' + (t.star ? '★' : '☆') + '</button>' +
    '<button class="del-btn" data-action="task-del" data-id="' + t.id + '" aria-label="Delete task">✕</button></li>'
  ).join('') || '<div class="empty-msg">Nothing here — enjoy the calm or add a task 🌿</div>';
  const done = state.tasks.filter(t => t.done).length, total = state.tasks.length;
  $('#taskProgBar').style.width = total ? (done / total * 100) + '%' : '0%';
  $('#taskProgText').textContent = done + ' of ' + total;
  renderSky();
}

/* ---------------- TODAY: pomodoro ---------------- */
const timer = { mode:'focus', dur:1500, remaining:1500, running:false, endAt:0 };
function fmtClock(s){ s = Math.max(0, Math.ceil(s)); return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60); }
function renderTimer(){
  $('#timerTime').textContent = fmtClock(timer.remaining);
  const C = 552.9;
  $('#timerRingFg').style.strokeDashoffset = C * (1 - timer.remaining / timer.dur);
  $('#timerRingFg').style.stroke = timer.mode === 'focus' ? 'var(--accent2)' : 'var(--green)';
  $('#timerToggleBtn').textContent = timer.running ? '⏸ Pause' : '▶ Start';
  $('#timerState').textContent = timer.running ? (timer.mode === 'focus' ? 'focusing…' : 'recharging…') : (timer.mode === 'focus' ? 'ready to focus' : 'ready to rest');
  $('#timerCard').classList.toggle('running', timer.running);
  $$('#timerCard .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === timer.mode));
  $('#focusCount').textContent = '🌼 ' + (D().focus || 0) + ' focus session' + ((D().focus || 0) === 1 ? '' : 's') + ' today · ' + state.totalFocus + ' all-time';
}
function renderHabits(){
  const row = $('#habitRow');
  row.innerHTML = state.habits.map(h => {
    const done = h.doneDate === TK;
    return '<div class="habit-item' + (done ? ' done' : '') + '">' +
      '<button class="habit-toggle" data-action="habit-toggle" data-id="' + h.id + '">' + (done ? '✓' : '○') + ' ' + esc(h.name) + '</button>' +
      '<button class="iconbtn" data-action="habit-edit" data-id="' + h.id + '" aria-label="Edit habit">✎</button></div>';
  }).join('') || '<div class="empty-msg">Add a habit to start a gentle streak 🌱</div>';
  const done = state.habits.filter(h => h.doneDate === TK).length;
  $('#habitsTodayPill').textContent = done + ' / ' + state.habits.length + ' today';
}
function renderWorkout(){
  const todayLogs = state.workoutLogs.filter(x => x.date === TK);
  const weekStart = addDays(fromKey(TK), -6);
  const weekLogs = state.workoutLogs.filter(x => fromKey(x.date) >= weekStart && fromKey(x.date) <= fromKey(TK));
  $('#workoutStats').innerHTML = [
    ['💪', 'Sessions today', todayLogs.length],
    ['⏱️', 'Minutes today', todayLogs.reduce((s,x) => s + x.minutes,0)],
    ['📅', 'Sessions this week', weekLogs.length]
  ].map(x => '<div class="sum-card"><span class="sum-emoji">' + x[0] + '</span><small>' + x[1] + '</small><b>' + x[2] + '</b></div>').join('');
  $('#workoutWeek').innerHTML = weekLogs.slice(-5).reverse().map(x =>
    '<div class="workout-log"><span>' + esc(x.note || 'Workout') + '</span><b>' + x.minutes + ' min</b></div>'
  ).join('') || '<div class="empty-msg">Log a workout to see your activity here.</div>';
  $('#routineRow').innerHTML = state.routines.map(r =>
    '<div class="routine-card"><b>' + esc(r.name) + '</b><small>' + r.moves.length + ' move' + (r.moves.length === 1 ? '' : 's') + '</small>' +
    '<div class="btn-row"><button class="btn primary small" data-action="routine-play" data-id="' + r.id + '">▶ Play</button>' +
    '<button class="iconbtn" data-action="routine-edit" data-id="' + r.id + '" aria-label="Edit routine">✎</button></div></div>'
  ).join('') || '<div class="empty-msg">Add a routine to start a guided session.</div>';
  $('#exerciseRow').innerHTML = state.exercises.map(x =>
    '<div class="exercise-card"><span>' + esc(x.name) + '</span><small>' + x.minutes + ' min</small>' +
    '<button class="iconbtn" data-action="exercise-edit" data-id="' + x.id + '" aria-label="Edit exercise">✎</button></div>'
  ).join('') || '<div class="empty-msg">Your exercise library is ready for its first move.</div>';
}
function renderMovies(){
  $('#movieRow').innerHTML = state.movies.map(m => {
    const item = typeof m === 'string' ? { id:m, title:m, watched:false } : m;
    return '<div class="movie-card' + (item.watched ? ' watched' : '') + '">' +
      '<label><input type="checkbox" data-action="movie-toggle" data-id="' + item.id + '"' + (item.watched ? ' checked' : '') + '> ' + esc(item.title) + '</label>' +
      '<button class="iconbtn" data-action="movie-edit" data-id="' + item.id + '" aria-label="Edit movie">✎</button></div>';
  }).join('') || '<div class="empty-msg">Add a movie to your family watch list 🍿</div>';
}
function renderChoreChips(){
  $('#choreChips').innerHTML = state.chores.map((name, index) =>
    '<button class="chore-chip" data-action="chore-delete" data-index="' + index + '">' + esc(name) + ' <span aria-hidden="true">×</span></button>'
  ).join('') || '<div class="empty-msg">Add chores to fill the wheel.</div>';
}
let workoutSession = null;
function renderWorkoutStep(){
  if (!workoutSession) return;
  const s = workoutSession;
  $('#wpTitle').textContent = s.name;
  $('#wpEmoji').textContent = s.running ? '💪' : '⏸️';
  $('#wpPhase').textContent = s.running ? 'Move!' : 'Paused';
  $('#wpName').textContent = s.moves[s.index] || s.name;
  $('#wpTime').textContent = Math.ceil(s.remaining);
  $('#wpBar').style.width = ((30 - s.remaining) / 30 * 100) + '%';
  $('#wpNext').textContent = s.index + 1 < s.moves.length ? 'Next: ' + s.moves[s.index + 1] : 'Last move';
  $('#wpDots').textContent = s.moves.map((_, i) => i <= s.index ? '●' : '○').join(' ');
  $('#wpPauseBtn').textContent = s.running ? '⏸ Pause' : '▶ Resume';
}
function startRoutine(id){
  const routine = state.routines.find(x => x.id === id);
  if (!routine) return;
  workoutSession = { id, name:routine.name, moves:routine.moves.length ? routine.moves : [routine.name], index:0, remaining:30, running:true, started:Date.now(), resumedAt:Date.now(), elapsedMs:0 };
  $('#workoutModal').hidden = false;
  renderWorkoutStep();
}
function advanceWorkout(){
  if (!workoutSession) return;
  if (workoutSession.index + 1 < workoutSession.moves.length) {
    workoutSession.index++; workoutSession.remaining = 30; renderWorkoutStep();
  } else finishWorkout(true);
}
function tickWorkoutPlayer(){
  if (!workoutSession?.running) return;
  workoutSession.remaining -= .25;
  if (workoutSession.remaining <= 0) advanceWorkout();
  else renderWorkoutStep();
}
function finishWorkout(completed){
  if (!workoutSession) return;
  const session = workoutSession;
  const elapsedMs = session.elapsedMs + (session.running ? Date.now() - session.resumedAt : 0);
  const elapsed = Math.floor(elapsedMs / 1000);
  workoutSession = null;
  $('#workoutModal').hidden = true;
  if (completed || elapsed >= 5) {
    state.workoutLogs.push({ id:uid(), date:TK, minutes:Math.max(1,Math.ceil(elapsed/60)), note:session.name });
    save(); renderWorkout();
  }
}
const CALM_PHASES = ['Breathe in','Hold','Breathe out','Hold'];
let calmTimer = null, calmPhaseIndex = 0;
function toggleCalm(){
  const button = $('#calmBtn'), phase = $('#calmPhase'), circle = $('#calmCircle');
  if (calmTimer) {
    clearInterval(calmTimer); calmTimer = null;
    button.textContent = '🫧 Start breathing'; phase.textContent = 'ready?'; circle.classList.remove('breathing');
    return;
  }
  calmPhaseIndex = 0; button.textContent = '⏹ Stop breathing'; circle.classList.add('breathing');
  phase.textContent = CALM_PHASES[calmPhaseIndex];
  calmTimer = setInterval(() => {
    calmPhaseIndex = (calmPhaseIndex + 1) % CALM_PHASES.length;
    phase.textContent = CALM_PHASES[calmPhaseIndex];
    if (calmPhaseIndex === 0) $('#calmRounds').textContent = (parseInt($('#calmRounds').textContent,10) || 0) + 1 + ' rounds today';
  }, 4000);
}
function timerSetMode(mode){
  timer.mode = mode; timer.dur = mode === 'focus' ? 1500 : 300;
  timer.remaining = timer.dur; timer.running = false;
  renderTimer();
}
function timerTick(){
  if (!timer.running) return;
  timer.remaining = (timer.endAt - Date.now()) / 1000;
  if (timer.remaining <= 0) {
    timer.running = false;
    if (timer.mode === 'focus') {
      D().focus = (D().focus || 0) + 1;
      state.totalFocus++;
      addFlower();
      save();
      chime(); confetti(20);
      toast('🍅 Focus complete! A flower grew in your garden 🌸');
      timerSetMode('break');
    } else {
      chime();
      toast('Break over — ready for another round? 💪');
      timerSetMode('focus');
    }
    renderGarden(); renderQuick();
  }
  renderTimer();
}

/* ---------------- PLANS: mountain ---------------- */
let selectedGoalId = null;
function renderGoals(){
  if (!state.goals.length) {
    $('#goalChips').innerHTML = '';
    $('#goalTitle').textContent = 'No goals yet';
    $('#subtaskList').innerHTML = '<div class="empty-msg">Reset sample data in Settings to see the mountain in action ⛰️</div>';
    $('#goalPct').textContent = '—'; $('#goalProgBar').style.width = '0%';
    $('#flagLayer').innerHTML = ''; $('#goalCountPill').textContent = '0 goals';
    $('#goalEditBtn').hidden = true;
    return;
  }
  if (!selectedGoalId || !state.goals.find(g => g.id === selectedGoalId)) selectedGoalId = state.goals[0].id;
  const g = state.goals.find(x => x.id === selectedGoalId);
  $('#goalEditBtn').hidden = false;
  $('#goalCountPill').textContent = state.goals.length + ' goals';
  $('#goalChips').innerHTML = state.goals.map(x =>
    '<button class="goal-chip' + (x.id === selectedGoalId ? ' active' : '') + '" data-action="goal-select" data-id="' + x.id + '">' + esc(x.title) + ' · ' + goalPct(x) + '%</button>'
  ).join('');
  $('#goalTitle').textContent = g.title;
  const pct = goalPct(g);
  $('#goalPct').textContent = pct + '%';
  $('#goalProgBar').style.width = pct + '%';
  $('#subtaskList').innerHTML = g.subtasks.map(t =>
    '<li class="task-item' + (t.done ? ' done' : '') + '">' +
    '<label class="task-check"><input type="checkbox" data-change="subtask-toggle" data-goal="' + g.id + '" data-id="' + t.id + '"' + (t.done ? ' checked' : '') + '><i></i></label>' +
    '<span class="task-text">' + esc(t.text) + '</span></li>'
  ).join('');
  updateMountain();
}
function updateMountain(){
  const path = $('#climbPath');
  const flagLayer = $('#flagLayer');
  const fracs = [0.36, 0.66, 0.97];
  const fb = f => ({ x: 60 + 360 * f, y: 272 - 226 * f });
  flagLayer.innerHTML = state.goals.slice(0, 3).map((g, i) => {
    const p = pathPos(path, fracs[i] ?? 0.97, fb);
    const done = goalPct(g) === 100;
    const fill = done ? g.color : '#cfc3d6';
    return '<g class="flag" data-action="goal-select" data-id="' + g.id + '" transform="translate(' + p.x + ' ' + p.y + ')">' +
      '<line class="flag-pole" x1="0" y1="0" x2="0" y2="-30"/>' +
      '<path class="flag-pennant" d="M0 -30 L22 -24 L0 -17 Z" fill="' + fill + '"/>' +
      '<text class="flag-pct" x="4" y="12">' + goalPct(g) + '%</text></g>';
  }).join('');
  const g = state.goals.find(x => x.id === selectedGoalId);
  const frac = g ? goalPct(g) / 100 : 0;
  const p = pathPos(path, frac * 0.97, fb);
  $('#climber').style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)';
}

/* ---------------- PLANS: trips ---------------- */
function renderTrips(){
  const row = $('#tripRow');
  row.innerHTML = state.trips.map(t => {
    const packed = t.packing.filter(p => p.packed).length;
    const days = Math.max(0, Math.ceil((fromKey(t.start) - fromKey(TK)) / 86400000));
    return '<div class="trip-card" data-trip="' + t.id + '">' +
      '<div class="trip-inner">' +
      '<div class="trip-front" data-action="trip-flip" data-id="' + t.id + '" style="background:linear-gradient(160deg,' + t.bg[0] + ',' + t.bg[1] + ')">' +
        '<div class="trip-stamp">' + t.emoji + '</div>' +
        '<div class="trip-emoji">' + t.emoji + '</div>' +
        '<div class="trip-dest">' + esc(t.dest) + '</div>' +
        '<div class="trip-dates">' + esc(t.dates) + '</div>' +
        '<div class="trip-countdown">' + (days === 0 ? 'Today! 🎉' : 'in ' + days + ' days') + '</div>' +
        '<div class="pack-badge" data-packbadge="' + t.id + '">🧳 ' + packed + '/' + t.packing.length + ' packed — tap to flip</div>' +
      '</div>' +
      '<div class="trip-back">' +
        '<div class="trip-back-head"><h3>🧳 Pack for ' + esc(t.dest) + '</h3>' +
        '<button class="iconbtn" data-action="trip-edit" data-id="' + t.id + '" aria-label="Edit trip">✎</button>' +
        '<button class="iconbtn" data-action="trip-unflip" data-id="' + t.id + '" aria-label="Flip back">↩</button></div>' +
        '<ul class="pack-list">' + t.packing.map(p =>
          '<li><label class="pack-item' + (p.packed ? ' packed' : '') + '">' +
          '<input type="checkbox" data-change="pack-toggle" data-trip="' + t.id + '" data-id="' + p.id + '"' + (p.packed ? ' checked' : '') + '>' +
          '<span>' + esc(p.text) + '</span></label></li>').join('') + '</ul>' +
        '<div class="trip-progress"><i data-packbar="' + t.id + '" style="width:' + (t.packing.length ? packed / t.packing.length * 100 : 0) + '%"></i></div>' +
      '</div></div></div>';
  }).join('') || '<div class="empty-msg">No trips planned — the sample data has a Goa postcard waiting ✈️</div>';
}

/* ---------------- HEALTH: water ---------------- */
function renderWater(){
  const d = D(), goal = state.settings.waterGoal;
  const frac = clamp(d.water / goal, 0, 1);
  const surface = 232 - frac * (232 - 66);
  $('#waterBody').style.transform = 'translateY(' + surface + 'px)';
  setNum($('#waterCount'), d.water);
  $('#waterGoalText').textContent = 'of ' + goal + ' glasses';
  $('#waterCheer').textContent =
    d.water === 0 ? 'Let\u2019s get hydrated!' :
    d.water >= goal ? 'Fully hydrated — glowing! ✨' :
    d.water >= goal * .6 ? 'More than halfway there 💪' : 'Keep sipping!';
  renderQuick();
}
function spawnBubbles(){
  if (RM) return;
  const g = $('#bottleBubbles');
  const frac = clamp(D().water / state.settings.waterGoal, 0, 1);
  const surface = 232 - frac * (232 - 66);
  for (let i = 0; i < 5; i++) {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('class', 'bubble');
    c.setAttribute('cx', 34 + Math.random() * 52);
    c.setAttribute('cy', clamp(surface + 30 + Math.random() * 120, surface + 14, 228));
    c.setAttribute('r', 2 + Math.random() * 3.5);
    c.style.animationDelay = (Math.random() * .3) + 's';
    g.appendChild(c);
    setTimeout(() => c.remove(), 2000);
  }
}
function addWater(n){
  const d = D();
  const before = d.water;
  d.water = clamp(d.water + n, 0, 16);
  save();
  if (n > 0) {
    spawnBubbles();
    if (before < state.settings.waterGoal && d.water >= state.settings.waterGoal) { confetti(18); toast('💧 Water goal reached — your skin says thanks!'); }
    else toast(['Glug glug 💧','Hydration +1 🚰','One more glass down!'][Math.floor(Math.random() * 3)]);
  }
  renderWater();
}

/* ---------------- HEALTH: steps ---------------- */
function renderSteps(){
  const d = D(), goal = state.settings.stepGoal;
  setNum($('#stepsToday'), d.steps);
  $('#stepsGoalPill').textContent = 'goal ' + num(goal);
  const path = $('#walkPath');
  const frac = clamp(d.steps / goal, 0, 1);
  const p = pathPos(path, frac, f => ({ x: 30 + 548 * f, y: 140 - 60 * f }));
  $('#walker').style.transform = 'translate(' + p.x + 'px,' + (p.y - 12) + 'px)';
  $('#beam').classList.toggle('on', d.steps >= goal);
  /* 7-day chart */
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const k = dkey(addDays(new Date(), -i));
    days.push({ k, v: (state.history[k] || {}).steps || 0, lbl: i === 0 ? 'Today' : DAYS[fromKey(k).getDay()] });
  }
  const max = Math.max(goal, ...days.map(x => x.v));
  $('#stepsChart').innerHTML = days.map(x =>
    '<div class="bar-col' + (x.k === TK ? ' today' : '') + (x.v >= goal ? ' goal-met' : '') + '" data-tip="' + prettyDate(x.k) + ' · ' + num(x.v) + ' steps">' +
    '<span class="bar-val">' + (x.v >= 1000 ? (x.v / 1000).toFixed(1) + 'k' : x.v) + '</span>' +
    '<div class="bar-fill" style="height:' + clamp(x.v / max * 100, 3, 100) + '%"></div>' +
    '<span class="bar-lbl">' + x.lbl + '</span></div>'
  ).join('');
  renderQuick();
}
function addSteps(n){
  const d = D(), before = d.steps;
  d.steps = clamp(d.steps + n, 0, 200000);
  save();
  if (before < state.settings.stepGoal && d.steps >= state.settings.stepGoal) {
    confetti(24); chime();
    toast('🎉 Step goal reached! The lighthouse is beaming for you.');
  } else if (n > 0) {
    toast('+' + num(n) + ' steps — nice stroll! 👟');
  }
  renderSteps();
}

/* ---------------- HEALTH: sleep ---------------- */
let sleepQualityPick = 3;
function renderSleep(){
  const d = D();
  const h = d.sleepH ?? 7;
  $('#sleepSlider').value = h;
  $('#sleepVal').textContent = Number(h).toFixed(1) + 'h';
  sleepQualityPick = d.sleepQ ?? 3;
  $$('#sleepQuality .qbtn').forEach(b => b.classList.toggle('active', +b.dataset.q === sleepQualityPick));
  $('#sleepLastNight').textContent = d.sleepH != null ? 'logged: ' + Number(d.sleepH).toFixed(1) + 'h ' + (MOOD_EMOJI[d.sleepQ] || '') : 'not logged yet';
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const k = dkey(addDays(new Date(), -i));
    days.push({ k, v: (state.history[k] || {}).sleepH || 0, lbl: i === 0 ? 'Today' : DAYS[fromKey(k).getDay()] });
  }
  $('#sleepChart').innerHTML = days.map(x =>
    '<div class="bar-col' + (x.k === TK ? ' today' : '') + '" data-tip="' + prettyDate(x.k) + ' · ' + (x.v ? x.v + 'h' : 'no log') + '">' +
    '<span class="bar-val">' + (x.v ? x.v + 'h' : '·') + '</span>' +
    '<div class="bar-fill" style="height:' + clamp(x.v / 12 * 100, 3, 100) + '%;background:var(--purple-soft);border-color:var(--purple)' + (x.k === TK ? ';background:var(--purple)' : '') + '"></div>' +
    '<span class="bar-lbl">' + x.lbl + '</span></div>'
  ).join('');
}

/* ---------------- MONEY: donut & summaries ---------------- */
function monthEntries(){
  const prefix = TK.slice(0, 7);
  return state.spending.filter(e => e.dateKey.startsWith(prefix));
}
let hotCat = null;
function renderMoney(){
  const entries = monthEntries();
  const total = entries.reduce((s, e) => s + e.amount, 0);
  const byCat = {};
  entries.forEach(e => { byCat[e.cat] = (byCat[e.cat] || 0) + e.amount; });
  const C = 2 * Math.PI * 70;
  let acc = 0;
  const segs = CATS.filter(c => byCat[c.id] > 0).map(c => {
    const v = byCat[c.id], len = v / total * C;
    const el = '<circle class="donut-seg" data-cat="' + c.id + '" cx="100" cy="100" r="70" stroke="' + c.color + '" stroke-dasharray="' + len + ' ' + (C - len) + '" stroke-dashoffset="' + (-acc) + '"><title>' + c.id + '</title></circle>';
    acc += len;
    return el;
  });
  $('#donutSegs').innerHTML = segs.join('') || '<circle cx="100" cy="100" r="70" fill="none" stroke="var(--ring-track)" stroke-width="26"/>';
  $('#donutMonth').textContent = fromKey(TK).toLocaleDateString(undefined, { month:'long', year:'numeric' });
  if (!hotCat) {
    $('#donutCenterVal').textContent = inr(total);
    $('#donutCenterLbl').textContent = 'this month';
  }
  $('#donutLegend').innerHTML = CATS.map(c => {
    const v = byCat[c.id] || 0;
    const pct = total ? Math.round(v / total * 100) : 0;
    return '<li class="legend-item" data-cat="' + c.id + '"><i class="legend-dot" style="background:' + c.color + '"></i>' +
      '<span>' + c.emoji + ' ' + c.id + '</span><span class="legend-val">' + inr(v) + '</span><span class="legend-pct">' + pct + '%</span></li>';
  }).join('');

  const biggest = CATS.reduce((a, c) => (byCat[c.id] || 0) > (byCat[a.id] || 0) ? c : a, CATS[0]);
  $('#sumBiggest').textContent = total ? biggest.emoji + ' ' + biggest.id + ' · ' + inr(byCat[biggest.id] || 0) : '—';
  const left = state.settings.monthBudget - total;
  $('#sumLeft').textContent = inr(left);
  $('#sumLeft').style.color = left < 0 ? 'var(--danger)' : '';
  const dom = fromKey(TK).getDate();
  $('#sumAvg').textContent = inr(total / Math.max(1, dom)) + '/day';
  const catSel = $('#expCat');
  if (!catSel.options.length) catSel.innerHTML = CATS.map(c => '<option value="' + c.id + '">' + c.emoji + ' ' + c.id + '</option>').join('');
  $('#expToday').textContent = 'Spent today: ' + inr(spentOn(TK)) + ' · daily budget ' + inr(state.settings.dailyBudget);
  renderQuick();
}
function highlightCat(cat){
  hotCat = cat;
  const entries = monthEntries();
  const total = entries.reduce((s, e) => s + e.amount, 0);
  const v = entries.filter(e => e.cat === cat).reduce((s, e) => s + e.amount, 0);
  $$('.donut-seg').forEach(s => {
    s.classList.toggle('hot', s.dataset.cat === cat);
    s.classList.toggle('dim', s.dataset.cat !== cat);
  });
  $$('.legend-item').forEach(l => l.classList.toggle('hot', l.dataset.cat === cat));
  const c = CATS.find(x => x.id === cat);
  $('#donutCenterVal').textContent = inr(v);
  $('#donutCenterLbl').textContent = c.emoji + ' ' + cat + ' · ' + (total ? Math.round(v / total * 100) : 0) + '%';
}
function unhighlightCat(){
  if (!hotCat) return;
  hotCat = null;
  $$('.donut-seg').forEach(s => s.classList.remove('hot', 'dim'));
  $$('.legend-item').forEach(l => l.classList.remove('hot'));
  const total = monthEntries().reduce((s, e) => s + e.amount, 0);
  $('#donutCenterVal').textContent = inr(total);
  $('#donutCenterLbl').textContent = 'this month';
}
document.addEventListener('mouseover', e => {
  const c = e.target.closest('[data-cat]');
  if (c) highlightCat(c.dataset.cat);
  else unhighlightCat();
});

/* ---------------- MONEY: jars ---------------- */
function renderJars(){
  $('#jarRow').innerHTML = state.jars.map(j => {
    const pct = clamp(j.saved / j.target * 100, 0, 100);
    return '<div class="jar' + (pct >= 100 ? ' done' : '') + '" data-jar="' + j.id + '">' +
      '<div class="jar-lid"></div>' +
      '<div class="jar-glass"><div class="jar-fill" style="height:' + pct + '%"></div>' +
      '<div class="jar-pct">' + Math.round(pct) + '%</div></div>' +
      '<div class="jar-name">' + esc(j.name) + '</div>' +
      '<div class="jar-amt">' + inr(j.saved) + ' of ' + inr(j.target) + '</div>' +
      '<div class="jar-btns">' +
      '<button class="btn" data-action="jar-add" data-id="' + j.id + '" data-amt="500">+₹500</button>' +
      '<button class="btn" data-action="jar-add" data-id="' + j.id + '" data-amt="2000">+₹2k</button>' +
      '<button class="btn" data-action="jar-add" data-id="' + j.id + '" data-amt="5000">+₹5k</button>' +
      '</div></div>';
  }).join('') || '<div class="empty-msg">No jars yet — reset sample data to see them fill up 🫙</div>';
}
function jarAdd(id, amt){
  const j = state.jars.find(x => x.id === id);
  if (!j) return;
  const before = j.saved;
  j.saved = clamp(j.saved + amt, 0, j.target);
  save();
  const jarEl = $('.jar[data-jar="' + id + '"]');
  if (jarEl && !RM) {
    const glass = $('.jar-glass', jarEl);
    for (let i = 0; i < 3; i++) {
      const coin = document.createElement('span');
      coin.className = 'coin'; coin.textContent = '🪙';
      coin.style.left = (20 + Math.random() * 60) + '%';
      coin.style.animationDelay = (i * .12) + 's';
      glass.appendChild(coin);
      setTimeout(() => coin.remove(), 1300);
    }
  }
  beep(920, .05, 'triangle');
  setTimeout(() => {
    const pct = clamp(j.saved / j.target * 100, 0, 100);
    if (jarEl) {
      $('.jar-fill', jarEl).style.height = pct + '%';
      $('.jar-pct', jarEl).textContent = Math.round(pct) + '%';
      $('.jar-amt', jarEl).textContent = inr(j.saved) + ' of ' + inr(j.target);
      jarEl.classList.toggle('done', pct >= 100);
    }
    if (before < j.target && j.saved >= j.target) { confetti(30); chime(); toast('🫙 “' + j.name + '” is FULL! Amazing discipline 🎉'); }
    else toast('+' + inr(amt) + ' dropped into ' + j.name + ' 🪙');
  }, RM ? 0 : 350);
}

/* ---------------- FAMILY: birthdays ---------------- */
function cakeSVG(seed){
  const rnd = mulberry32(seed);
  const layer1 = ['#ff8fab','#a78bfa','#5bc8d6','#ffb86b'][Math.floor(rnd() * 4)];
  const layer2 = ['#ffd166','#7bd88f','#f4978e','#8ecae6'][Math.floor(rnd() * 4)];
  let sprinkles = '';
  for (let i = 0; i < 7; i++) {
    sprinkles += '<circle cx="' + (28 + rnd() * 64) + '" cy="' + (66 + rnd() * 18) + '" r="1.6" fill="rgba(255,255,255,.85)"/>';
  }
  const candles = [44, 58, 72].map((x, i) =>
    '<rect class="cake-candle" x="' + (x - 2) + '" y="26" width="4.5" height="15" rx="2"/>' +
    '<g class="flame f' + (i + 1) + '" style="transform-origin:' + x + 'px 24px">' +
    '<ellipse cx="' + x + '" cy="20" rx="4" ry="6.5" fill="#ffb347"/>' +
    '<ellipse class="flame-core" cx="' + x + '" cy="22" rx="2" ry="3.5"/>' +
    '</g>').join('');
  return '<svg class="cake" viewBox="0 0 120 110" aria-hidden="true">' +
    '<ellipse class="cake-plate" cx="60" cy="96" rx="48" ry="8"/>' +
    '<rect class="cake-layer1" x="20" y="62" width="80" height="32" rx="9" style="fill:' + layer1 + '"/>' +
    '<rect class="cake-layer2" x="32" y="42" width="56" height="26" rx="8" style="fill:' + layer2 + '"/>' +
    '<path class="cake-icing" d="M32 46 h56 v6 q-7 8 -14 0 q-7 8 -14 0 q-7 8 -14 0 q-7 8 -14 0 z"/>' +
    sprinkles + candles + '</svg>';
}
function renderBirthdays(){
  const now = fromKey(TK);
  const list = state.birthdays.map(b => {
    let next = new Date(now.getFullYear(), b.month - 1, b.day);
    if (next < now) next = new Date(now.getFullYear() + 1, b.month - 1, b.day);
    const days = Math.round((next - now) / 86400000);
    return { ...b, days };
  }).sort((a, b) => a.days - b.days);
  $('#bdayRow').innerHTML = list.map((b, i) =>
    '<div class="bday-card" data-tip="' + (b.days === 0 ? 'It\u2019s TODAY! Call them! 🎉' : b.days + ' days to go — plan something nice') + '">' +
    cakeSVG(i * 13 + 5) +
    '<div class="bday-name">' + b.emoji + ' ' + esc(b.name) + ' <button class="iconbtn" data-action="birthday-edit" data-id="' + b.id + '" aria-label="Edit birthday">✎</button></div>' +
    '<div class="bday-date">' + MONTHS[b.month - 1] + ' ' + b.day + '</div>' +
    '<span class="bday-days' + (b.days === 0 ? ' today' : b.days <= 7 ? ' soon' : '') + '">' +
    (b.days === 0 ? 'TODAY! 🎉' : 'in ' + b.days + ' day' + (b.days === 1 ? '' : 's')) + '</span></div>'
  ).join('') || '<div class="empty-msg">No birthdays saved yet 🎂</div>';
}

/* ---------------- FAMILY: chore wheel ---------------- */
let wheelAngle = 0, wheelSpinning = false;
function renderWheel(){
  const svg = $('#wheelSvg');
  const items = state.chores;
  const n = items.length, arc = 360 / n;
  const cx = 150, cy = 150, r = 140;
  let html = '';
  for (let i = 0; i < n; i++) {
    const a0 = (i * arc - 90) * Math.PI / 180, a1 = ((i + 1) * arc - 90) * Math.PI / 180;
    const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    html += '<path d="M150 150 L' + x0 + ' ' + y0 + ' A140 140 0 0 1 ' + x1 + ' ' + y1 + ' Z" fill="' + WHEEL_COLORS[i % WHEEL_COLORS.length] + '" stroke="var(--card)" stroke-width="2.5"/>';
    const mid = i * arc + arc / 2;
    html += '<text class="wheel-label" x="150" y="52" text-anchor="middle" transform="rotate(' + mid + ' 150 150)">' + esc(items[i]) + '</text>';
  }
  html += '<circle class="wheel-hub" cx="150" cy="150" r="30"/><text class="wheel-hub-emoji" x="150" y="158" text-anchor="middle">🧹</text>';
  svg.innerHTML = html;
  svg.style.transform = 'rotate(' + wheelAngle + 'deg)';
  $('#wheelResult').textContent = state.lastChore ? 'Last spin: ' + state.lastChore : 'Give it a spin!';
}
function spinWheel(){
  if (wheelSpinning || !state.chores.length) return;
  wheelSpinning = true;
  const btn = $('#spinBtn');
  btn.disabled = true; btn.textContent = '🌀 Spinning…';
  const n = state.chores.length, arc = 360 / n;
  const winner = Math.floor(Math.random() * n);
  const center = winner * arc + arc / 2;
  const current = ((wheelAngle % 360) + 360) % 360;
  const targetMod = (360 - center) % 360;
  const delta = ((targetMod - current) + 360) % 360;
  wheelAngle += 5 * 360 + delta;
  const svg = $('#wheelSvg');
  svg.classList.add('spinning');
  requestAnimationFrame(() => { svg.style.transform = 'rotate(' + wheelAngle + 'deg)'; });
  /* optional decelerating ticks */
  if (state.settings.sounds && !RM) {
    const N = 34;
    for (let i = 1; i <= N; i++) {
      const t = 4200 * (1 - Math.pow(1 - i / N, 3));
      setTimeout(() => { if (wheelSpinning) beep(760, .025, 'square', .025); }, t);
    }
  }
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    wheelSpinning = false;
    svg.classList.remove('spinning');
    btn.disabled = false; btn.textContent = '🎲 Spin the wheel';
    const chore = state.chores[winner];
    state.lastChore = chore; save();
    const res = $('#wheelResult');
    res.textContent = '🎉 ' + chore + '! No excuses 😄';
    res.classList.remove('winner'); void res.offsetWidth; res.classList.add('winner');
    chime(); confetti(16);
    toast('The wheel has spoken: ' + chore + ' 🧹');
  };
  svg.addEventListener('transitionend', finish, { once:true });
  setTimeout(finish, 4600); /* safety net if transitionend never fires */
}

/* ---------------- FAMILY: plants ---------------- */
function plantSVG(p){
  const rnd = mulberry32(p.id.length * 31 + p.leaves * 7);
  let leaves = '';
  for (let i = 0; i < p.leaves; i++) {
    const ang = -70 + (140 / Math.max(1, p.leaves - 1)) * i;
    const len = 26 + rnd() * 12;
    const hue = p.hue + Math.round(rnd() * 16 - 8);
    leaves += '<ellipse cx="60" cy="' + (84 - len) + '" rx="8.5" ry="' + len + '" fill="hsl(' + hue + ' 45% 46%)" transform="rotate(' + ang + ' 60 84)"/>';
  }
  return '<svg class="plant-svg" viewBox="0 0 120 130" aria-hidden="true">' +
    '<g class="leaves"><path class="plant-stem" d="M60 84 L60 62"/>' + leaves + '</g>' +
    '<path class="plant-pot" d="M36 84 L84 84 L78 122 L42 122 Z"/>' +
    '<rect class="plant-pot-rim" x="32" y="80" width="56" height="10" rx="5"/>' +
    '<circle cx="52" cy="102" r="2.2" fill="rgba(0,0,0,.18)"/><circle cx="68" cy="102" r="2.2" fill="rgba(0,0,0,.18)"/>' +
    '<path d="M54 110 q6 5 12 0" stroke="rgba(0,0,0,.25)" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
}
function plantDue(p){
  const since = Math.round((fromKey(TK) - fromKey(p.last)) / 86400000);
  return p.every - since; /* <= 0 means thirsty */
}
function renderPlants(){
  $('#plantRow').innerHTML = state.plants.map(p => {
    const due = plantDue(p);
    const status = due <= 0 ? (due === 0 ? 'Thirsty today! 💧' : 'Thirsty! ' + (-due) + 'd overdue 😢') : 'Water in ' + due + ' day' + (due === 1 ? '' : 's');
    return '<div class="plant-card' + (due <= 0 ? ' thirsty' : '') + '" data-action="plant-water" data-id="' + p.id + '" role="button" tabindex="0">' +
      plantSVG(p) +
      '<div class="plant-name">' + esc(p.name) + ' <button class="iconbtn" data-action="plant-edit" data-id="' + p.id + '" aria-label="Edit plant">✎</button></div>' +
      '<div class="plant-status">' + status + '</div>' +
      '<div class="plant-status" style="opacity:.7">' + esc(p.species) + ' · every ' + p.every + 'd</div></div>';
  }).join('') || '<div class="empty-msg">No plants yet — sample data has some leafy friends 🪴</div>';
}
function waterPlant(id){
  const p = state.plants.find(x => x.id === id);
  if (!p) return;
  const wasThirsty = plantDue(p) <= 0;
  p.last = TK; save();
  renderPlants();
  const card = $('.plant-card[data-id="' + id + '"]');
  if (card) { card.classList.add('happy'); setTimeout(() => card.classList.remove('happy'), 800); }
  beep(700, .07, 'triangle');
  const lines = wasThirsty
    ? [p.name + ' says THANKS! 💧', p.name + ' goes glug glug glug 🥤', 'Crisp! ' + p.name + ' perks right up 🌿']
    : [p.name + ' wasn\u2019t even thirsty, but loves the attention 🥰', p.name + ' sips politely. “See you in ' + p.every + ' days!”', 'Bonus water! ' + p.name + ' feels spoiled ✨'];
  toast(lines[Math.floor(Math.random() * lines.length)]);
}

/* ---------------- LIBRARY ---------------- */
let selectedBookId = null;
function currentBook(){ return state.books.find(b => b.id === state.currentBookId) || null; }
function statusChip(s){ return '<span class="status-chip status-' + s + '">' + (s === 'want' ? 'want to read' : s) + '</span>'; }
function renderCurrent(){
  const b = currentBook();
  const box = $('#currentBook');
  if (!b) {
    box.innerHTML = '<div class="empty-msg">No current book — click a spine on the shelf and press “Make current” 📖</div>';
    return;
  }
  const pct = Math.round(b.read / b.pages * 100);
  const avg = 20; /* gentle estimate */
  const leftPages = b.pages - b.read;
  box.innerHTML = '<div class="current-wrap">' +
    '<div class="current-cover" style="background:linear-gradient(150deg,' + b.color + ',' + b.color + 'cc)">📖</div>' +
    '<div class="current-info"><h3>' + esc(b.title) + '</h3>' +
    '<div class="current-author">by ' + esc(b.author) + '</div>' +
    '<div class="book-prog"><i style="width:' + pct + '%"></i></div>' +
    '<div class="book-meta">' + b.read + ' / ' + b.pages + ' pages · ' + pct + '%' +
    (leftPages > 0 ? ' · ≈ ' + Math.max(1, Math.ceil(leftPages / avg)) + ' days left at 20 pages/day' : ' · finished! 🎉') + '</div>' +
    '<div class="btn-row" style="margin-top:12px">' +
    '<button class="btn primary" data-action="pages-quick">+10 pages</button>' +
    '<button class="btn" data-action="book-open" data-id="' + b.id + '">Details</button>' +
    '</div></div></div>';
}
function renderShelf(){
  $('#shelfRow').innerHTML = state.books.map((b, i) =>
    '<div class="book-spine' + (i === state.books.length - 2 ? ' lean' : '') + (b.id === selectedBookId ? ' active' : '') + '" data-action="book-open" data-id="' + b.id + '" ' +
    'style="height:' + b.h + 'px;background:linear-gradient(90deg,' + b.color + ',' + b.color + 'dd)" data-tip="' + esc(b.title) + ' · ' + Math.round(b.read / b.pages * 100) + '%">' +
    '<span class="spine-title">' + esc(b.title) + '</span>' +
    (b.status === 'finished' ? '<span class="spine-dot"></span>' : '') + '</div>'
  ).join('') || '<div class="empty-msg" style="align-self:center">Shelf is empty — sample data stocks it 📚</div>';
  renderBookDetail();
}
function renderBookDetail(){
  const box = $('#bookDetail');
  const b = state.books.find(x => x.id === selectedBookId);
  if (!b) { box.innerHTML = ''; return; }
  const pct = Math.round(b.read / b.pages * 100);
  box.innerHTML = '<div class="detail-card">' +
    '<div class="detail-head"><div><h3>' + esc(b.title) + '</h3>' +
    '<div class="current-author">by ' + esc(b.author) + ' · ' + b.pages + ' pages</div></div>' + statusChip(b.status) + '</div>' +
    '<button class="iconbtn" data-action="book-edit" data-id="' + b.id + '" aria-label="Edit book">✎</button>' +
    '<div class="book-prog"><i style="width:' + pct + '%"></i></div>' +
    '<div class="book-meta" data-bookmeta="' + b.id + '">' + b.read + ' / ' + b.pages + ' pages · ' + pct + '%</div>' +
    '<div class="detail-controls">' +
    '<input type="range" min="0" max="' + b.pages + '" value="' + b.read + '" data-change="book-slider" data-id="' + b.id + '" aria-label="Pages read">' +
    '<button class="btn" data-action="book-pages" data-id="' + b.id + '">+10</button>' +
    '<button class="btn" data-action="book-finish" data-id="' + b.id + '">✓ Finished</button>' +
    (b.id !== state.currentBookId ? '<button class="btn primary" data-action="book-current" data-id="' + b.id + '">Make current</button>' : '<span class="pill">currently reading</span>') +
    '</div></div>';
}
function logPages(n, bookId){
  const b = state.books.find(x => x.id === bookId) || currentBook();
  D().pages += n;
  let finishedNow = false;
  if (b) {
    const before = b.read;
    b.read = clamp(b.read + n, 0, b.pages);
    if (b.read >= b.pages && before < b.pages) { b.status = 'finished'; finishedNow = true; }
    else if (b.read > 0 && b.status === 'want') b.status = 'reading';
  }
  save();
  if (finishedNow) { confetti(28); chime(); toast('📚 You finished “' + b.title + '”! Take a bow 🎉'); }
  else toast('+' + n + ' pages' + (b ? ' of “' + b.title + '”' : '') + ' 📖');
  renderQuick(); renderCurrent(); renderShelf(); renderHeatmap();
}
function renderHeatmap(){
  const grid = $('#heatmap');
  const today = fromKey(TK);
  const dow = (today.getDay() + 6) % 7; /* Mon=0 */
  const end = addDays(today, 6 - dow); /* end of this week (Sun) */
  const start = addDays(end, -83);
  let html = '', best = { v:0, k:null }, daysRead = 0, totalPages = 0;
  for (let i = 0; i < 84; i++) {
    const d = addDays(start, i), k = dkey(d);
    const future = k > TK;
    const v = future ? 0 : ((state.history[k] || {}).pages || 0);
    const lvl = v === 0 ? 0 : v < 15 ? 1 : v < 30 ? 2 : v < 45 ? 3 : 4;
    if (!future) {
      totalPages += v;
      if (v > 0) daysRead++;
      if (v > best.v) best = { v, k };
    }
    html += '<div class="heat-cell l' + lvl + (future ? ' future' : '') + '" data-tip="' + prettyDate(k) + (future ? ' · upcoming' : ' · ' + v + ' pages') + '"></div>';
  }
  grid.innerHTML = html;
  $('#heatBest').textContent = best.k ? best.v + ' pages · ' + MONTHS[fromKey(best.k).getMonth()] + ' ' + fromKey(best.k).getDate() : '—';
  $('#heatDays').textContent = daysRead + ' of 84';
  $('#heatAvg').textContent = (totalPages / 84).toFixed(1) + ' pages';
}

/* ---------------- JOURNAL: mood grid ---------------- */
let moodEditDate = null, moodPickLevel = null;
function renderMoodGrid(){
  const year = fromKey(TK).getFullYear();
  $('#moodYear').textContent = year;
  const grid = $('#moodGrid');
  let html = '';
  for (let m = 0; m < 12; m++) {
    html += '<div class="mood-row"><span class="mood-month">' + MONTHS[m] + '</span>';
    for (let d = 1; d <= 31; d++) {
      const dt = new Date(year, m, d);
      if (dt.getMonth() !== m) { html += '<span class="mood-cell blank"></span>'; continue; }
      const k = dkey(dt);
      const future = k > TK;
      const h = state.history[k] || {};
      const mood = h.mood;
      const tip = prettyDate(k) + (future ? ' · upcoming' : mood ? ' · ' + MOOD_EMOJI[mood] + ' ' + MOOD_LABEL[mood] + (h.note ? ' — ' + h.note : '') : ' · no entry yet');
      html += '<button class="mood-cell' + (mood ? ' m' + mood : '') + (future ? ' future' : '') + (k === TK ? ' today' : '') + '"' +
        (future ? ' disabled' : ' data-action="mood-open" data-date="' + k + '"') + ' data-tip="' + esc(tip) + '" aria-label="' + esc(tip) + '"></button>';
    }
    html += '</div>';
  }
  grid.innerHTML = html;
  const h = D();
  $('#moodTodayRow').innerHTML = '<span>Today feels…</span>' + [1,2,3,4].map(l =>
    '<button class="mood-quick m' + l + (h.mood === l ? ' active' : '') + '" data-action="mood-today" data-level="' + l + '">' + MOOD_EMOJI[l] + ' ' + MOOD_LABEL[l] + '</button>'
  ).join('');
}
function openMoodModal(k){
  moodEditDate = k;
  const h = state.history[k] || {};
  moodPickLevel = h.mood || null;
  $('#moodModalDate').textContent = prettyDate(k) + (k === TK ? ' (today)' : '');
  $('#moodNote').value = h.note || '';
  $$('#moodPick .mood-btn').forEach(b => b.classList.toggle('selected', +b.dataset.level === moodPickLevel));
  $('#moodModal').hidden = false;
}
function saveMood(){
  if (!moodEditDate) return;
  if (!moodPickLevel) { toast('Pick a mood first 🙂'); return; }
  const d = day(moodEditDate);
  d.mood = moodPickLevel;
  d.note = $('#moodNote').value.trim();
  save();
  $('#moodModal').hidden = true;
  renderMoodGrid();
  toast(MOOD_EMOJI[moodPickLevel] + ' Logged a “' + MOOD_LABEL[moodPickLevel] + '” day');
}

/* ---------------- JOURNAL: garden ---------------- */
function flowerSVG(f){
  const [petal, core] = FLOWER_PALETTES[f.pal % FLOWER_PALETTES.length];
  const rnd = mulberry32(f.seed);
  const h = 58 + rnd() * 26;
  const cy = 104 - h;
  let head = '';
  if (f.type % 3 === 0) { /* daisy */
    for (let i = 0; i < 8; i++) {
      head += '<ellipse cx="22" cy="' + (cy - 9) + '" rx="4.5" ry="10" fill="' + petal + '" transform="rotate(' + i * 45 + ' 22 ' + cy + ')"/>';
    }
    head += '<circle cx="22" cy="' + cy + '" r="5.5" fill="' + core + '"/>';
  } else if (f.type % 3 === 1) { /* tulip */
    head = '<path d="M12 ' + cy + ' Q12 ' + (cy - 16) + ' 17 ' + (cy - 13) + ' Q22 ' + (cy - 20) + ' 27 ' + (cy - 13) + ' Q32 ' + (cy - 16) + ' 32 ' + cy + ' Q32 ' + (cy + 9) + ' 22 ' + (cy + 10) + ' Q12 ' + (cy + 9) + ' 12 ' + cy + ' Z" fill="' + petal + '"/>' +
      '<path d="M22 ' + (cy - 14) + ' L22 ' + (cy + 6) + '" stroke="' + core + '" stroke-width="2.5" stroke-linecap="round"/>';
  } else { /* sunflower-ish */
    for (let i = 0; i < 10; i++) {
      head += '<ellipse cx="22" cy="' + (cy - 8) + '" rx="3.4" ry="9" fill="' + petal + '" transform="rotate(' + i * 36 + ' 22 ' + cy + ')"/>';
    }
    head += '<circle cx="22" cy="' + cy + '" r="6.5" fill="#8a6d3b"/><circle cx="22" cy="' + cy + '" r="3.5" fill="' + core + '"/>';
  }
  const leafY = 104 - h * .45;
  return '<svg class="flower" viewBox="0 0 44 110" style="animation-delay:' + (rnd() * 2).toFixed(2) + 's" aria-hidden="true">' +
    '<path d="M22 108 L22 ' + (cy + 4) + '" stroke="#5da46e" stroke-width="3.5" stroke-linecap="round" fill="none"/>' +
    '<ellipse cx="14" cy="' + leafY + '" rx="7" ry="3.5" fill="#6fce8e" transform="rotate(-28 14 ' + leafY + ')"/>' +
    '<ellipse cx="30" cy="' + (leafY + 12) + '" rx="7" ry="3.5" fill="#6fce8e" transform="rotate(28 30 ' + (leafY + 12) + ')"/>' +
    head + '</svg>';
}
function renderGarden(newId){
  const strip = $('#gardenStrip');
  const flowers = state.garden.slice(-42);
  strip.innerHTML = flowers.map(f => flowerSVG(f).replace('class="flower"', 'class="flower' + (f.id === newId ? ' new' : '') + '"')).join('') + '<div class="garden-soil"></div>';
  $('#gardenCount').textContent = state.garden.length + ' flower' + (state.garden.length === 1 ? '' : 's') + (state.garden.length > 42 ? ' (showing latest 42)' : '');
}
function addFlower(){
  const f = { id: uid(), type: Math.floor(Math.random() * 3), pal: Math.floor(Math.random() * FLOWER_PALETTES.length), seed: Math.floor(Math.random() * 1000) };
  state.garden.push(f);
  save();
  renderGarden(f.id);
  return f;
}

/* ---------------- settings / export / import ---------------- */
function fillSettings(){
  $('#setName').value = state.settings.name;
  $('#setStepGoal').value = state.settings.stepGoal;
  $('#setWaterGoal').value = state.settings.waterGoal;
  $('#setDailyBudget').value = state.settings.dailyBudget;
  $('#setMonthBudget').value = state.settings.monthBudget;
  $('#setSounds').checked = !!state.settings.sounds;
}
function exportData(){
  store.set(LS_KEY, JSON.stringify(state));
  const blob = new Blob([JSON.stringify(state, null, 2)], { type:'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'lifeplanner-backup-' + TK + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Backup downloaded — keep it somewhere safe 💾');
}
function importData(file){
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const p = JSON.parse(reader.result);
      if (!p || p.version !== 1 || !p.settings || !p.history || !Array.isArray(p.tasks)) throw new Error('bad file');
      state = normalizeState(p);
      store.set(LS_KEY, JSON.stringify(state));
      TK = todayKey();
      selectedGoalId = null; selectedBookId = null; wheelAngle = 0;
      applyTheme(); renderAll(); nav(state.settings.lastTab || 'today');
      $('#settingsModal').hidden = true;
      toast('Welcome back! Data imported 🎉');
    } catch (e) {
      toast('Hmm, that file doesn\u2019t look like a LifePlanner backup 😅');
    }
  };
  reader.readAsText(file);
}

/* ---------------- render everything ---------------- */
function renderAll(){
  renderSky(); renderQuick(); renderTimeline(); renderTasks(); renderTimer(); renderHabits(); renderWorkout();
  renderGoals(); renderTrips();
  renderWater(); renderSteps(); renderSleep();
  renderMoney(); renderJars();
  renderBirthdays(); renderWheel(); renderChoreChips(); renderPlants(); renderMovies();
  renderCurrent(); renderShelf(); renderHeatmap();
  renderMoodGrid(); renderGarden();
}

/* ---------------- day rollover ---------------- */
function checkRollover(){
  const k = todayKey();
  if (k === TK) return;
  const carried = state.tasks.filter(t => !t.done);
  const dropped = state.tasks.length - carried.length;
  TK = k;
  state.tasks = carried;
  save();
  renderAll();
  toast('🌅 A new day! ' + (dropped ? dropped + ' done tasks cleared, ' : '') + carried.length + ' carried over.');
}

/* ---------------- global event delegation ---------------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  switch (a) {
    case 'nav': nav(el.dataset.tab); break;
    case 'theme':
      state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
      save(); applyTheme(); break;
    case 'sky-preview':
      state.settings.skyPreview = el.dataset.mode; save(); renderSky(); break;

    case 'water-add': addWater(1); break;
    case 'water-sub': addWater(-1); break;
    case 'steps-quick': addSteps(500); break;
    case 'walk-quick': addSteps(+el.dataset.amt); break;
    case 'pages-quick': logPages(10); break;

    case 'task-star': {
      const t = state.tasks.find(x => x.id === el.dataset.id);
      if (t) { t.star = !t.star; save(); renderTasks(); }
      break;
    }
    case 'task-del':
      state.tasks = state.tasks.filter(x => x.id !== el.dataset.id);
      save(); renderTasks(); break;
    case 'block-add': {
      const start = clamp(1200, T_START, T_END - 60);
      state.timeline.push({ id: uid(), label:'New block', start, dur:60, color: state.timeline.length % BLOCK_COLORS.length });
      save(); renderTimeline(); toast('Block added at 20:00 — drag it anywhere!');
      break;
    }
    case 'block-del':
      state.timeline = state.timeline.filter(x => x.id !== el.dataset.id);
      save(); renderTimeline(); break;

    case 'timer-toggle':
      if (timer.running) { timer.running = false; timer.remaining = Math.max(0, (timer.endAt - Date.now()) / 1000); }
      else { timer.endAt = Date.now() + timer.remaining * 1000; timer.running = true; beep(880, .05); }
      renderTimer(); break;
    case 'timer-reset':
      timer.running = false; timer.remaining = timer.dur; renderTimer(); break;
    case 'timer-mode': timerSetMode(el.dataset.mode); break;

    case 'goal-select':
      selectedGoalId = el.dataset.id; renderGoals(); break;
    case 'goal-add': openEntityEditor('goal', null, 'Add a goal'); break;
    case 'goal-edit': openEntityEditor('goal', selectedGoalId, 'Edit goal'); break;
    case 'habit-add': openEntityEditor('habit', null, 'Add a habit'); break;
    case 'habit-edit': openEntityEditor('habit', el.dataset.id, 'Edit habit'); break;
    case 'habit-toggle': {
      const habit = state.habits.find(x => x.id === el.dataset.id);
      if (habit) { habit.doneDate = habit.doneDate === TK ? '' : TK; save(); renderHabits(); }
      break;
    }
    case 'trip-add': openEntityEditor('trip', null, 'Plan a trip'); break;
    case 'trip-edit': openEntityEditor('trip', el.dataset.id, 'Edit trip'); break;
    case 'birthday-add': case 'bday-add': openEntityEditor('birthday', null, 'Add a birthday'); break;
    case 'birthday-edit': openEntityEditor('birthday', el.dataset.id, 'Edit birthday'); break;
    case 'plant-add': openEntityEditor('plant', null, 'Add a plant'); break;
    case 'plant-edit': openEntityEditor('plant', el.dataset.id, 'Edit plant'); break;
    case 'book-add': openEntityEditor('book', null, 'Add a book'); break;
    case 'book-edit': openEntityEditor('book', el.dataset.id, 'Edit book'); break;
    case 'routine-add': openEntityEditor('routine', null, 'Add a routine'); break;
    case 'routine-edit': openEntityEditor('routine', el.dataset.id, 'Edit routine'); break;
    case 'routine-play': startRoutine(el.dataset.id); break;
    case 'exercise-add': openEntityEditor('exercise', null, 'Add an exercise'); break;
    case 'exercise-edit': openEntityEditor('exercise', el.dataset.id, 'Edit exercise'); break;
    case 'workout-quicklog': openEditor('workout-log', null, 'Log a workout', editorFields('workout-log')); break;
    case 'movie-add': openEntityEditor('movie', null, 'Add a movie'); break;
    case 'movie-edit': openEntityEditor('movie', el.dataset.id, 'Edit movie'); break;
    case 'movie-toggle': {
      const movie = state.movies.find(x => x.id === el.dataset.id);
      if (movie) { movie.watched = el.checked; save(); renderMovies(); }
      break;
    }
    case 'movie-pick': {
      const unwatched = state.movies.filter(x => !x.watched);
      const pick = unwatched[Math.floor(Math.random() * unwatched.length)];
      toast(pick ? '🍿 Tonight: ' + pick.title : 'Add an unwatched movie first 🍿');
      break;
    }
    case 'chore-delete':
      state.chores.splice(+el.dataset.index, 1); save(); renderWheel(); renderChoreChips(); break;
    case 'edit-save': saveEditor(); break;
    case 'edit-delete':
      if (confirm('Delete this item? This cannot be undone.')) deleteEditorItem();
      break;
    case 'edit-close': closeEditor(); break;
    case 'profiles-open':
      $('#profileNameInput').value = state.settings.name || '';
      $('#profileList').innerHTML = '<div class="profile-item">Current profile: <b>' + esc(state.settings.name || 'Friend') + '</b></div>';
      $('#profileModal').hidden = false; break;
    case 'profiles-close': $('#profileModal').hidden = true; break;
    case 'quote-shuffle': {
      const quotes = ['Small steps still move you forward.','Make room for what matters.','Progress is a practice, not a finish line.','You are allowed to begin again.'];
      const current = $('#skyQuote').textContent;
      const choices = quotes.filter(q => q !== current);
      $('#skyQuote').textContent = choices[Math.floor(Math.random() * choices.length)];
      break;
    }
    case 'calm-toggle': toggleCalm(); break;
    case 'wp-pause':
      if (workoutSession) {
        if (workoutSession.running) {
          workoutSession.elapsedMs += Date.now() - workoutSession.resumedAt;
          workoutSession.running = false;
        } else {
          workoutSession.resumedAt = Date.now();
          workoutSession.running = true;
        }
        renderWorkoutStep();
      }
      break;
    case 'wp-skip': advanceWorkout(); break;
    case 'wp-end': finishWorkout(false); break;

    case 'trip-flip': {
      const card = el.closest('.trip-card');
      if (card) card.classList.add('flipped');
      break;
    }
    case 'trip-unflip': {
      const card = el.closest('.trip-card');
      if (card) card.classList.remove('flipped');
      break;
    }

    case 'sleep-quality':
      sleepQualityPick = +el.dataset.q;
      $$('#sleepQuality .qbtn').forEach(b => b.classList.toggle('active', +b.dataset.q === sleepQualityPick));
      break;
    case 'sleep-save': {
      const d = D();
      d.sleepH = parseFloat($('#sleepSlider').value);
      d.sleepQ = sleepQualityPick;
      save(); renderSleep();
      toast('😴 Logged ' + d.sleepH.toFixed(1) + 'h of ' + ['','rough','okay','good','amazing'][d.sleepQ] + ' sleep');
      break;
    }

    case 'jar-add': jarAdd(el.dataset.id, +el.dataset.amt); break;
    case 'chore-spin': spinWheel(); break;
    case 'plant-water': waterPlant(el.dataset.id); break;

    case 'book-open':
      selectedBookId = el.dataset.id;
      if (el.closest('#currentCard')) nav('library');
      renderShelf(); break;
    case 'book-pages': logPages(10, el.dataset.id); break;
    case 'book-finish': {
      const b = state.books.find(x => x.id === el.dataset.id);
      if (b) {
        const remaining = b.pages - b.read;
        if (remaining > 0) D().pages += remaining;
        b.read = b.pages; b.status = 'finished';
        save(); confetti(28); chime();
        toast('📚 “' + b.title + '” finished — nicely done!');
        renderQuick(); renderCurrent(); renderShelf(); renderHeatmap();
      }
      break;
    }
    case 'book-current':
      state.currentBookId = el.dataset.id;
      { const b = currentBook(); if (b && b.status === 'want') b.status = 'reading'; }
      save(); renderCurrent(); renderShelf(); renderQuick();
      toast('Now reading “' + currentBook().title + '” 📖');
      break;

    case 'mood-open': openMoodModal(el.dataset.date); break;
    case 'mood-today': {
      const d = D();
      d.mood = +el.dataset.level; save(); renderMoodGrid();
      toast(MOOD_EMOJI[d.mood] + ' Today is a “' + MOOD_LABEL[d.mood] + '” day');
      break;
    }
    case 'mood-set':
      moodPickLevel = +el.dataset.level;
      $$('#moodPick .mood-btn').forEach(b => b.classList.toggle('selected', +b.dataset.level === moodPickLevel));
      break;
    case 'mood-save': saveMood(); break;
    case 'mood-clear':
      if (moodEditDate && state.history[moodEditDate]) {
        state.history[moodEditDate].mood = null;
        state.history[moodEditDate].note = '';
        save(); renderMoodGrid();
      }
      $('#moodModal').hidden = true; break;
    case 'mood-close': $('#moodModal').hidden = true; break;
    case 'garden-plant':
      addFlower(); beep(760, .06, 'triangle');
      toast('🌱 A new flower joins the garden!');
      break;

    case 'settings-open': fillSettings(); $('#settingsModal').hidden = false; break;
    case 'settings-close': $('#settingsModal').hidden = true; break;
    case 'export': exportData(); break;
    case 'import': $('#importFile').click(); break;
    case 'reset-sample':
      if (confirm('Replace everything with fresh sample data? Your current entries will be lost (export a backup first if unsure).')) {
        state = sampleState(); save();
        selectedGoalId = null; selectedBookId = null; wheelAngle = 0;
        applyTheme(); renderAll(); fillSettings();
        toast('✨ Fresh sample data loaded — make it yours!');
      }
      break;
    case 'clear-all':
      if (confirm('Start completely empty? ALL current data will be erased. Export a backup first if unsure!')) {
        const theme = state.settings.theme, sounds = state.settings.sounds, name = state.settings.name;
        state = emptyState();
        state.settings.theme = theme; state.settings.sounds = sounds; state.settings.name = name || 'Friend';
        save();
        selectedGoalId = null; selectedBookId = null; wheelAngle = 0;
        renderAll(); fillSettings();
        toast('🌿 A blank canvas. Lovely.');
      }
      break;
  }
});

/* change events (checkboxes, sliders, settings, import) */
document.addEventListener('change', e => {
  const el = e.target.closest('[data-change]');
  if (el) {
    const c = el.dataset.change;
    if (c === 'task-toggle') {
      const t = state.tasks.find(x => x.id === el.dataset.id);
      if (t) {
        t.done = el.checked; save(); renderTasks();
        if (t.done && state.tasks.length && state.tasks.every(x => x.done)) { confetti(30); chime(); toast('🎯 Every task done — superstar!'); }
      }
    } else if (c === 'subtask-toggle') {
      const g = state.goals.find(x => x.id === el.dataset.goal);
      const t = g && g.subtasks.find(x => x.id === el.dataset.id);
      if (t) {
        const before = goalPct(g);
        t.done = el.checked; save(); renderGoals();
        if (before < 100 && goalPct(g) === 100) { confetti(30); chime(); toast('🚩 Goal reached: ' + g.title + ' — flag planted!'); }
      }
    } else if (c === 'pack-toggle') {
      const trip = state.trips.find(x => x.id === el.dataset.trip);
      const p = trip && trip.packing.find(x => x.id === el.dataset.id);
      if (p) {
        p.packed = el.checked; save();
        el.closest('.pack-item').classList.toggle('packed', p.packed);
        const packed = trip.packing.filter(x => x.packed).length;
        const badge = $('[data-packbadge="' + trip.id + '"]');
        if (badge) badge.textContent = '🧳 ' + packed + '/' + trip.packing.length + ' packed — tap to flip';
        const bar = $('[data-packbar="' + trip.id + '"]');
        if (bar) bar.style.width = (packed / trip.packing.length * 100) + '%';
        if (packed === trip.packing.length) { confetti(20); toast('🧳 ' + trip.dest + ' bag fully packed. Bon voyage!'); }
      }
    } else if (c === 'sleep-slider') {
      $('#sleepVal').textContent = parseFloat(el.value).toFixed(1) + 'h';
    } else if (c === 'book-slider') {
      const b = state.books.find(x => x.id === el.dataset.id);
      if (b) {
        const newRead = +el.value;
        const diff = newRead - b.read;
        if (diff > 0) D().pages += diff;
        b.read = newRead;
        if (b.read >= b.pages) b.status = 'finished';
        else if (b.read > 0 && b.status === 'want') b.status = 'reading';
        else if (b.read < b.pages && b.status === 'finished') b.status = 'reading';
        save();
        const pct = Math.round(b.read / b.pages * 100);
        const meta = $('[data-bookmeta="' + b.id + '"]');
        if (meta) meta.textContent = b.read + ' / ' + b.pages + ' pages · ' + pct + '%';
        const prog = el.closest('.detail-card').querySelector('.book-prog i');
        if (prog) prog.style.width = pct + '%';
        renderQuick(); renderCurrent(); renderHeatmap();
        $$('.book-spine').forEach(s => { if (s.dataset.id === b.id) s.dataset.tip = b.title + ' · ' + pct + '%'; });
      }
    } else if (c.startsWith('set-')) {
      const key = c.slice(4);
      if (key === 'sounds') state.settings.sounds = el.checked;
      else if (key === 'name') state.settings.name = el.value.trim() || 'Friend';
      else {
        const mins = { stepGoal:1000, waterGoal:1, dailyBudget:0, monthBudget:0 };
        const v = parseFloat(el.value);
        if (!isNaN(v)) state.settings[key] = Math.max(mins[key] ?? 0, v);
        el.value = state.settings[key];
      }
      save(); renderAll();
      if (key === 'sounds' && el.checked) beep(880, .08);
    }
  }
  if (e.target.id === 'importFile' && e.target.files && e.target.files[0]) {
    importData(e.target.files[0]);
    e.target.value = '';
  }
});

/* forms */
document.addEventListener('submit', e => {
  e.preventDefault();
  const id = e.target.id;
  if (id === 'taskForm') {
    const input = $('#taskInput');
    const text = input.value.trim();
    if (!text) return;
    state.tasks.push({ id: uid(), text, done:false, star:false });
    input.value = '';
    save(); renderTasks();
  } else if (id === 'walkForm') {
    const input = $('#walkInput');
    const v = parseInt(input.value, 10);
    if (!v || v <= 0) { toast('Type a step count first 🙂'); return; }
    input.value = '';
    addSteps(v);
  } else if (id === 'expenseForm') {
    const amt = parseFloat($('#expAmt').value);
    if (!amt || amt <= 0) return;
    state.spending.push({ id: uid(), cat: $('#expCat').value, amount: Math.round(amt), note: $('#expNote').value.trim(), dateKey: TK });
    $('#expAmt').value = ''; $('#expNote').value = '';
    save(); renderMoney();
    toast('Logged ' + inr(amt) + ' · ' + $('#expCat').value + ' 💸');
  } else if (id === 'subtaskForm') {
    const goal = state.goals.find(x => x.id === selectedGoalId);
    const input = $('#subtaskInput'), text = input.value.trim();
    if (!goal || !text) return;
    goal.subtasks.push({ id:uid(), text, done:false });
    input.value = ''; save(); renderGoals();
  } else if (id === 'choreForm') {
    const input = $('#choreInput'), text = input.value.trim();
    if (!text) return;
    if (!state.chores.some(x => x.toLowerCase() === text.toLowerCase())) state.chores.push(text);
    input.value = ''; save(); renderWheel(); renderChoreChips();
  } else if (id === 'profileForm') {
    const name = $('#profileNameInput').value.trim();
    if (!name) { $('#profileNameInput').focus(); return; }
    state.settings.name = name;
    save(); $('#profileModal').hidden = true; renderSky();
    toast('Profile name saved');
  }
});

/* modal backdrop + Escape */
$$('.modal-backdrop').forEach(m => m.addEventListener('click', e => { if (e.target === m) m.hidden = true; }));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') $$('.modal-backdrop').forEach(m => m.hidden = true);
  /* keyboard support for role=button cards */
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role="button"][data-action]')) {
    e.preventDefault(); e.target.click();
  }
});

/* ---------------- init ---------------- */
function init(){
  applyTheme();
  renderAll();
  initTimelineDrag();
  nav(state.settings.lastTab || 'today');
  setInterval(() => { timerTick(); tickWorkoutPlayer(); }, 250);
  setInterval(() => { checkRollover(); renderSky(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkRollover(); renderSky(); timerTick(); } });
  if (firstRun) {
    save();
    setTimeout(() => toast('👋 Welcome! Sample data loaded so you can explore — reset or edit anything in Settings.'), 700);
  }
  if (!store.ok) {
    setTimeout(() => toast('⚠️ Storage is blocked in this preview — data won\u2019t persist here, but it will on GitHub Pages.'), 1600);
  }
}
init();
