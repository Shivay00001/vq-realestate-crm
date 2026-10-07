'use strict';
/* =====================================================================
   PropDesk — Real Estate CRM (offline, single-file SPA, localStorage)
   Sections: utils · constants · store · CRM ops · queries · UI
   ===================================================================== */

/* ---------------- utils ---------------- */
const $ = (sel, el) => (el || document).querySelector(sel);
const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
const uid = () => 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const nowISO = () => new Date().toISOString();
const pad2 = (n) => String(n).padStart(2, '0');
const dayKey = (d) => { d = d instanceof Date ? d : new Date(d); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
const todayKey = () => dayKey(new Date());
const addDays = (isoOrDate, n) => { const d = new Date(isoOrDate); d.setDate(d.getDate() + n); return d; };
const fmtINR = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
const fmtDateTime = (iso) => fmtDate(iso) + ', ' + fmtTime(iso);
function relTime(iso) {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + 'm';
  const h = Math.floor(m / 60);
  if (h < 24) return h + 'h';
  const d = Math.floor(h / 24);
  if (d < 30) return d + 'd';
  return Math.floor(d / 30) + 'mo';
}
function ageClass(iso) {
  const ms = Date.now() - new Date(iso).getTime();
  if (ms > 24 * 3600e3) return 'age-hot';
  if (ms > 4 * 3600e3) return 'age-warm';
  return 'age-fresh';
}
const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();

/* ---------------- constants ---------------- */
const STAGES = [
  { key: 'new',             label: 'New',                  color: '#3b82f6' },
  { key: 'contacted',       label: 'Contacted',            color: '#8b5cf6' },
  { key: 'visit_scheduled', label: 'Site Visit Scheduled', color: '#f59e0b' },
  { key: 'visit_done',      label: 'Site Visit Done',      color: '#06b6d4' },
  { key: 'negotiation',     label: 'Negotiation',          color: '#ec4899' },
  { key: 'closed',          label: 'Closed',               color: '#22c55e' },
  { key: 'lost',            label: 'Lost',                 color: '#64748b' },
];
const stageOf = (k) => STAGES.find(s => s.key === k) || STAGES[0];
const OPEN_STAGES = STAGES.filter(s => !['closed', 'lost'].includes(s.key)).map(s => s.key);

const SOURCES = ['99acres', 'MagicBricks', 'Housing.com', 'NoBroker', 'Facebook Ads', 'Instagram Ads', 'Google Ads', 'Walk-in', 'Referral', 'WhatsApp', 'OLX', 'Other'];
const CHANNELS = ['call', 'whatsapp', 'email', 'visit'];
const PROP_STATUS = ['Available', 'Sold', 'Rented', 'Off-market'];

const DEFAULT_SEQUENCES = {
  new: [
    { dayOffset: 0, title: 'Call the lead NOW — speed to lead (target < 5 min)', channel: 'call' },
    { dayOffset: 1, title: 'WhatsApp: send property photos + video tour', channel: 'whatsapp' },
    { dayOffset: 3, title: 'Follow-up call — gauge interest & budget', channel: 'call' },
  ],
  contacted: [
    { dayOffset: 1, title: 'WhatsApp: share 2–3 similar listings', channel: 'whatsapp' },
    { dayOffset: 4, title: 'Call: invite for a site visit this weekend', channel: 'call' },
  ],
  visit_scheduled: [
    { dayOffset: 0, title: 'WhatsApp: confirm visit time + share location pin', channel: 'whatsapp' },
    { dayOffset: 1, title: 'Call: reminder 2 hours before the visit', channel: 'call' },
  ],
  visit_done: [
    { dayOffset: 1, title: 'Call: collect feedback on the property', channel: 'call' },
    { dayOffset: 3, title: 'WhatsApp: share price breakup & payment plan', channel: 'whatsapp' },
  ],
  negotiation: [
    { dayOffset: 1, title: 'Call: discuss offer terms', channel: 'call' },
    { dayOffset: 3, title: 'WhatsApp: share final offer sheet', channel: 'whatsapp' },
    { dayOffset: 7, title: 'Call: close — create urgency, ask for the decision', channel: 'call' },
  ],
  closed: [
    { dayOffset: 2, title: 'Send thank-you note + ask for a referral', channel: 'whatsapp' },
    { dayOffset: 7, title: 'Collect review / testimonial', channel: 'call' },
  ],
  lost: [
    { dayOffset: 30, title: 'Nurture call — check if the requirement is back', channel: 'call' },
  ],
};

const EVENT_ICONS = {
  created: ['➕', '#2563eb'], call: ['📞', '#2563eb'], whatsapp: ['💬', '#16a34a'],
  email: ['✉️', '#7c3aed'], note: ['📝', '#64748b'], visit: ['📍', '#d97706'],
  stage: ['🔀', '#8b5cf6'], task: ['✅', '#0d9488'], system: ['⚙️', '#94a3b8'],
  property: ['🏠', '#0284c7'],
};
const EVENT_LABELS = {
  created: 'Lead created', call: 'Call logged', whatsapp: 'WhatsApp logged',
  email: 'Email logged', note: 'Note added', visit: 'Site visit',
  stage: 'Stage changed', task: 'Task', system: 'System', property: 'Property linked',
};

/* ---------------- store ---------------- */
const LS_KEY = 'vq_propdesk_v1';
function blankState() {
  return {
    v: 1,
    agents: [],
    leads: [],          // {id,name,phone,email,requirement,source,agentId,createdAt,lastTouchedAt}
    properties: [],     // {id,title,price,bhk,areaSqft,location,type,status,photo,createdAt}
    deals: [],          // {id,leadId,propertyId,stage,value,enteredStageAt,createdAt}
    events: [],         // {id,leadId,type,text,at}
    visits: [],         // {id,leadId,propertyId,date,time,status,notes,createdAt}
    tasks: [],          // {id,leadId,title,channel,dueAt,done,doneAt,auto,stageKey,createdAt}
    sequences: JSON.parse(JSON.stringify(DEFAULT_SEQUENCES)),
    sources: SOURCES.slice(),
    roundRobin: 0,
    webhookUrl: '',
  };
}
const Store = {
  _mem: null,
  _ls() { try { return window.localStorage; } catch (e) { return null; } },
  load() {
    const ls = this._ls();
    if (ls) {
      try {
        const raw = ls.getItem(LS_KEY);
        if (raw) { this._mem = JSON.parse(raw); return this._mem; }
      } catch (e) { /* corrupted → reseed below */ }
    }
    this._mem = blankState();
    this.save();
    return this._mem;
  },
  save() {
    const ls = this._ls();
    if (ls) { try { ls.setItem(LS_KEY, JSON.stringify(this._mem)); } catch (e) { /* quota — keep in memory */ } }
  },
  reset() { this._mem = blankState(); this.save(); return this._mem; },
  get state() { return this._mem || this.load(); },
};
const S = () => Store.state;

/* ---------------- CRM operations ---------------- */
const leadById = (id) => S().leads.find(l => l.id === id);
const dealById = (id) => S().deals.find(d => d.id === id);
const dealForLead = (leadId) => S().deals.find(d => d.leadId === leadId);
const propById = (id) => S().properties.find(p => p.id === id);
const agentById = (id) => S().agents.find(a => a.id === id);
const agentName = (id) => { const a = agentById(id); return a ? a.name : '—'; };

function touchLead(leadId, at) {
  const l = leadById(leadId);
  if (l) l.lastTouchedAt = at || nowISO();
}
function addEvent(leadId, type, text, at) {
  const ev = { id: uid(), leadId, type, text, at: at || nowISO() };
  S().events.push(ev);
  touchLead(leadId, ev.at);
  Store.save();
  return ev;
}
/** Events for a lead, chronological (oldest → newest). */
function timelineFor(leadId) {
  return S().events.filter(e => e.leadId === leadId).sort((a, b) => new Date(a.at) - new Date(b.at));
}

/* ---- properties ---- */
function addProperty(d) {
  const p = {
    id: uid(), title: (d.title || '').trim(), price: Number(d.price) || 0,
    bhk: (d.bhk || '').trim(), areaSqft: Number(d.areaSqft) || 0,
    location: (d.location || '').trim(), type: (d.type || 'Apartment').trim(),
    status: d.status || 'Available', photo: d.photo || '', createdAt: nowISO(),
  };
  if (!p.title) throw new Error('Property title is required');
  S().properties.push(p); Store.save(); return p;
}
function updateProperty(id, d) {
  const p = propById(id); if (!p) throw new Error('Property not found');
  ['title', 'price', 'bhk', 'areaSqft', 'location', 'type', 'status', 'photo'].forEach(k => {
    if (d[k] !== undefined) p[k] = (k === 'price' || k === 'areaSqft') ? (Number(d[k]) || 0) : d[k];
  });
  Store.save(); return p;
}
function deleteProperty(id) {
  const st = S();
  st.deals.forEach(d => { if (d.propertyId === id) { d.propertyId = ''; d.value = 0; } });
  st.visits = st.visits.filter(v => v.propertyId !== id);
  st.properties = st.properties.filter(p => p.id !== id);
  Store.save();
}

/* ---- agents & round-robin ---- */
function addAgent(name) {
  name = (name || '').trim(); if (!name) throw new Error('Agent name required');
  const a = { id: uid(), name, createdAt: nowISO() };
  S().agents.push(a); Store.save(); return a;
}
function removeAgent(id) {
  const st = S();
  st.agents = st.agents.filter(a => a.id !== id);
  st.leads.forEach(l => { if (l.agentId === id) l.agentId = ''; });
  Store.save();
}
function nextAgentId() {
  const agents = S().agents;
  if (!agents.length) return '';
  const idx = S().roundRobin % agents.length;
  S().roundRobin += 1;
  return agents[idx].id;
}

/* ---- follow-up task generation (stage sequences) ---- */
function generateStageTasks(leadId, stageKey, baseISO) {
  const steps = (S().sequences[stageKey] || []);
  const base = baseISO ? new Date(baseISO) : new Date();
  const made = steps.map(stp => {
    const due = new Date(base); due.setDate(due.getDate() + (Number(stp.dayOffset) || 0));
    return {
      id: uid(), leadId, title: stp.title, channel: stp.channel,
      dueAt: due.toISOString(), done: false, doneAt: '', auto: true,
      stageKey, createdAt: nowISO(),
    };
  });
  S().tasks.push(...made); Store.save(); return made;
}
/** Cancel pending auto-generated tasks for a lead's previous stage. */
function cancelPendingAutoTasks(leadId, stageKey) {
  let n = 0;
  S().tasks.forEach(t => {
    if (t.leadId === leadId && t.auto && !t.done && t.stageKey === stageKey) { t.done = true; t.doneAt = nowISO(); n++; }
  });
  if (n) Store.save();
  return n;
}

/* ---- leads & deals ---- */
function addLead(d) {
  const st = S();
  const name = (d.name || '').trim();
  if (!name) throw new Error('Lead name is required');
  const at = d.createdAt || nowISO();
  const lead = {
    id: uid(), name, phone: (d.phone || '').trim(), email: (d.email || '').trim(),
    requirement: (d.requirement || '').trim(), source: d.source || 'Other',
    agentId: d.agentId !== undefined ? d.agentId : nextAgentId(),
    createdAt: at, lastTouchedAt: at,
  };
  st.leads.push(lead);
  const deal = {
    id: uid(), leadId: lead.id, propertyId: d.propertyId || '',
    stage: 'new', value: Number(d.value) || 0,
    enteredStageAt: at, createdAt: at,
  };
  st.deals.push(deal);
  st.events.push({
    id: uid(), leadId: lead.id, type: 'created',
    text: `Lead captured via ${lead.source}${lead.agentId ? ' · assigned to ' + agentName(lead.agentId) : ''}` +
      (deal.propertyId && propById(deal.propertyId) ? ` · interested in ${propById(deal.propertyId).title}` : ''),
    at,
  });
  Store.save();
  generateStageTasks(lead.id, 'new', at);
  return { lead, deal };
}
function updateLead(id, d) {
  const l = leadById(id); if (!l) throw new Error('Lead not found');
  ['name', 'phone', 'email', 'requirement', 'source', 'agentId'].forEach(k => { if (d[k] !== undefined) l[k] = d[k]; });
  touchLead(id); Store.save(); return l;
}
function deleteLead(id) {
  const st = S();
  st.leads = st.leads.filter(l => l.id !== id);
  st.deals = st.deals.filter(d => d.leadId !== id);
  st.events = st.events.filter(e => e.leadId !== id);
  st.visits = st.visits.filter(v => v.leadId !== id);
  st.tasks = st.tasks.filter(t => t.leadId !== id);
  Store.save();
}
/** Move a deal to a new stage: timeline event + follow-up task regeneration. */
function moveDeal(dealId, toStage) {
  const deal = dealById(dealId); if (!deal) throw new Error('Deal not found');
  if (!STAGES.some(s => s.key === toStage)) throw new Error('Unknown stage: ' + toStage);
  const fromStage = deal.stage;
  if (fromStage === toStage) return { deal, moved: false };
  const at = nowISO();
  deal.stage = toStage; deal.enteredStageAt = at;
  cancelPendingAutoTasks(deal.leadId, fromStage);
  const killed = (toStage === 'closed' || toStage === 'lost')
    ? S().tasks.filter(t => t.leadId === deal.leadId && t.auto && !t.done).map(t => (t.done = true, t.doneAt = nowISO(), t)).length
    : 0;
  if (killed) Store.save();
  addEvent(deal.leadId, 'stage',
    `Deal moved: ${stageOf(fromStage).label} → ${stageOf(toStage).label}`, at);
  const tasks = generateStageTasks(deal.leadId, toStage, at);
  return { deal, moved: true, tasks };
}
function daysInStage(deal) {
  return Math.max(0, Math.floor((Date.now() - new Date(deal.enteredStageAt).getTime()) / 86400000));
}
function setDealProperty(dealId, propertyId, value) {
  const deal = dealById(dealId); if (!deal) throw new Error('Deal not found');
  deal.propertyId = propertyId || '';
  if (value !== undefined) deal.value = Number(value) || 0;
  const p = propById(deal.propertyId);
  if (p) addEvent(deal.leadId, 'property', `Linked to property: ${p.title} (${fmtINR(p.price)})`);
  Store.save(); return deal;
}

/* ---- activity logging ---- */
function logCall(leadId, note) { return addEvent(leadId, 'call', note || 'Called the lead'); }
function logWhatsapp(leadId, note) { return addEvent(leadId, 'whatsapp', note || 'WhatsApp message sent'); }
function logEmail(leadId, note) { return addEvent(leadId, 'email', note || 'Email sent'); }
function addNote(leadId, note) { return addEvent(leadId, 'note', note || ''); }

/* ---- site visits ---- */
function scheduleVisit(d) {
  if (!d.leadId) throw new Error('Lead is required');
  if (!d.date) throw new Error('Date is required');
  const v = {
    id: uid(), leadId: d.leadId, propertyId: d.propertyId || '',
    date: d.date, time: d.time || '11:00',
    status: d.status || 'Scheduled', notes: (d.notes || '').trim(),
    createdAt: nowISO(),
  };
  S().visits.push(v);
  const p = propById(v.propertyId);
  addEvent(v.leadId, 'visit',
    `Site visit scheduled: ${fmtDate(v.date + 'T' + (v.time.length === 5 ? v.time + ':00' : v.time))} at ${v.time}` +
    (p ? ` · ${p.title}, ${p.location}` : ''));
  // auto-advance deal to "visit_scheduled" when booking from an earlier stage
  const deal = dealForLead(v.leadId);
  if (deal && ['new', 'contacted'].includes(deal.stage)) moveDeal(deal.id, 'visit_scheduled');
  Store.save();
  return v;
}
function updateVisit(id, d) {
  const v = S().visits.find(x => x.id === id); if (!v) throw new Error('Visit not found');
  const wasStatus = v.status;
  ['date', 'time', 'status', 'notes', 'propertyId'].forEach(k => { if (d[k] !== undefined) v[k] = d[k]; });
  if (d.status && d.status !== wasStatus) {
    addEvent(v.leadId, 'visit', `Site visit marked: ${d.status}${d.notes ? ' — ' + d.notes : ''}`);
    const deal = dealForLead(v.leadId);
    if (deal) {
      if (d.status === 'Done' && deal.stage === 'visit_scheduled') moveDeal(deal.id, 'visit_done');
      if (d.status === 'No-show' && deal.stage === 'visit_scheduled') moveDeal(deal.id, 'contacted');
    }
  }
  Store.save(); return v;
}
function deleteVisit(id) { S().visits = S().visits.filter(v => v.id !== id); Store.save(); }

/* ---- tasks ---- */
function addTask(d) {
  if (!d.title || !d.title.trim()) throw new Error('Task title required');
  const t = {
    id: uid(), leadId: d.leadId || '', title: d.title.trim(), channel: d.channel || 'call',
    dueAt: d.dueAt || nowISO(), done: false, doneAt: '', auto: !!d.auto,
    stageKey: d.stageKey || '', createdAt: nowISO(),
  };
  S().tasks.push(t); Store.save(); return t;
}
function toggleTask(id) {
  const t = S().tasks.find(x => x.id === id); if (!t) throw new Error('Task not found');
  t.done = !t.done; t.doneAt = t.done ? nowISO() : '';
  Store.save(); return t;
}
function deleteTask(id) { S().tasks = S().tasks.filter(t => t.id !== id); Store.save(); }

/* ---------------- dashboard & report queries ---------------- */
const openTasks = () => S().tasks.filter(t => !t.done);
const taskDueKey = (t) => dayKey(t.dueAt);
const isOverdue = (t) => !t.done && taskDueKey(t) < todayKey();
const isDueToday = (t) => !t.done && taskDueKey(t) === todayKey();

/** Speed-to-lead bucket: open deals in "new", oldest (untouched longest) first. */
function newLeadsBucket() {
  return S().deals
    .filter(d => d.stage === 'new')
    .map(d => ({ deal: d, lead: leadById(d.leadId) }))
    .filter(x => x.lead)
    .sort((a, b) => new Date(a.lead.lastTouchedAt) - new Date(b.lead.lastTouchedAt));
}
/** Leads with zero logged activity in the last 24h (excluding creation). */
function untouched24h() {
  const cutoff = Date.now() - 24 * 3600e3;
  return S().leads.filter(l => {
    const deal = dealForLead(l.id);
    if (!deal || !OPEN_STAGES.includes(deal.stage)) return false;
    const activity = S().events.some(e => e.leadId === l.id && e.type !== 'created' && new Date(e.at).getTime() > cutoff);
    return !activity && new Date(l.createdAt).getTime() <= cutoff;
  });
}
/** Daily to-do: overdue + due today, oldest due first. */
function todaysTodo() {
  return openTasks()
    .filter(t => taskDueKey(t) <= todayKey())
    .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));
}
function todaysVisits() {
  const k = todayKey();
  return S().visits.filter(v => v.date === k && v.status === 'Scheduled')
    .sort((a, b) => a.time.localeCompare(b.time));
}
function leadsPerSource() {
  const m = {};
  S().sources.forEach(s => { m[s] = 0; });
  S().leads.forEach(l => { m[l.source] = (m[l.source] || 0) + 1; });
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}
function funnel() {
  return STAGES.map(s => ({ stage: s, count: S().deals.filter(d => d.stage === s.key).length }));
}
function agentStats() {
  return S().agents.map(a => {
    const leads = S().leads.filter(l => l.agentId === a.id);
    const leadIds = new Set(leads.map(l => l.id));
    const deals = S().deals.filter(d => leadIds.has(d.leadId));
    return {
      agent: a,
      leads: leads.length,
      open: deals.filter(d => OPEN_STAGES.includes(d.stage)).length,
      closed: deals.filter(d => d.stage === 'closed').length,
      closedValue: deals.filter(d => d.stage === 'closed').reduce((s, d) => s + (d.value || 0), 0),
      visits: S().visits.filter(v => leadIds.has(v.leadId) && v.status === 'Done').length,
    };
  });
}
function dashStats() {
  const deals = S().deals;
  const open = deals.filter(d => OPEN_STAGES.includes(d.stage));
  const closedThisMonth = deals.filter(d => {
    if (d.stage !== 'closed') return false;
    const dt = new Date(d.enteredStageAt), n = new Date();
    return dt.getFullYear() === n.getFullYear() && dt.getMonth() === n.getMonth();
  });
  return {
    activeLeads: open.length,
    openValue: open.reduce((s, d) => s + (d.value || 0), 0),
    visitsToday: todaysVisits().length,
    closedThisMonth: closedThisMonth.length,
    closedValue: closedThisMonth.reduce((s, d) => s + (d.value || 0), 0),
    todoCount: todaysTodo().length,
  };
}

/* ---------------- export / import / seed ---------------- */
function exportJSON() { return JSON.stringify(S(), null, 2); }
function importJSON(text) {
  const obj = JSON.parse(text);
  if (!obj || !Array.isArray(obj.leads)) throw new Error('Not a PropDesk backup file');
  Store._mem = Object.assign(blankState(), obj);
  Store.save();
  return true;
}
function seedDemo() {
  Store.reset();
  const st = S();
  ['Aarav Mehta', 'Priya Sharma', 'Rohan Verma'].forEach(n => addAgent(n));
  const p1 = addProperty({ title: 'Sunrise Heights 2BHK', price: 8500000, bhk: '2 BHK', areaSqft: 1050, location: 'Whitefield, Bengaluru', type: 'Apartment', status: 'Available' });
  const p2 = addProperty({ title: 'Lakeview Villa', price: 24000000, bhk: '4 BHK', areaSqft: 2800, location: 'Sarjapur, Bengaluru', type: 'Villa', status: 'Available' });
  const p3 = addProperty({ title: 'Green Acres Plot', price: 6000000, bhk: 'Plot', areaSqft: 2400, location: 'Devanahalli, Bengaluru', type: 'Plot', status: 'Available' });
  const p4 = addProperty({ title: 'Metro Suites 1BHK', price: 5200000, bhk: '1 BHK', areaSqft: 650, location: 'Andheri West, Mumbai', type: 'Apartment', status: 'Available' });
  const hoursAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString();
  const daysAgo = (d) => new Date(Date.now() - d * 86400e3).toISOString();

  let r = addLead({ name: 'Rahul Nair', phone: '+91 98200 12345', email: 'rahul.n@example.com', requirement: '2BHK near Whitefield, budget 90L', source: '99acres', propertyId: p1.id, value: 8500000, createdAt: hoursAgo(26) });
  let r2 = addLead({ name: 'Sneha Kulkarni', phone: '+91 98111 22334', email: 'sneha.k@example.com', requirement: 'Villa with garden', source: 'MagicBricks', propertyId: p2.id, value: 24000000, createdAt: hoursAgo(3) });
  logCall(r2.lead.id, 'Spoke 10 min — likes the villa, wants a weekend visit');
  let r3 = addLead({ name: 'Amit Patel', phone: '+91 98333 44556', requirement: 'Investment plot near airport', source: 'Walk-in', propertyId: p3.id, value: 6000000, createdAt: daysAgo(2) });
  moveDeal(r3.deal.id, 'contacted');
  logWhatsapp(r3.lead.id, 'Sent plot layout + price list on WhatsApp');
  let r4 = addLead({ name: 'Divya Reddy', phone: '+91 98444 55667', requirement: '1BHK for rental yield', source: 'Facebook Ads', propertyId: p4.id, value: 5200000, createdAt: daysAgo(4) });
  scheduleVisit({ leadId: r4.lead.id, propertyId: p4.id, date: todayKey(), time: '16:00', notes: 'Carry floor plan printout' });
  let r5 = addLead({ name: 'Karan Malhotra', phone: '+91 98555 66778', requirement: '3BHK resale, quick move', source: 'Referral', value: 12000000, createdAt: daysAgo(9) });
  moveDeal(r5.deal.id, 'contacted'); moveDeal(r5.deal.id, 'visit_scheduled'); moveDeal(r5.deal.id, 'visit_done');
  logCall(r5.lead.id, 'Loved the flat, negotiating on price');
  moveDeal(r5.deal.id, 'negotiation');
  // complete one task so the to-do mixes done/open
  const t0 = S().tasks.find(t => t.leadId === r2.lead.id && !t.done);
  if (t0) toggleTask(t0.id);
  return st;
}

/* ============================ UI ============================ */
const UI = {
  route: 'dashboard',
  leadFilter: { q: '', source: '', stage: '', agent: '' },
  taskFilter: 'today',
  visitFilter: 'upcoming',
  openLeadId: null,
};

const NAV = [
  { key: 'dashboard', label: 'Dashboard', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>' },
  { key: 'pipeline', label: 'Pipeline', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="10" rx="1"/><rect x="17" y="4" width="5" height="6" rx="1"/></svg>' },
  { key: 'leads', label: 'Leads', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5c2.8.5 5 2.6 5 5.5"/></svg>' },
  { key: 'properties', label: 'Properties', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9 21v-6h6v6"/></svg>' },
  { key: 'visits', label: 'Site Visits', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M12 13v4M10 15h4"/></svg>' },
  { key: 'tasks', label: 'Follow-ups', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="m8.5 12.5 2.5 2.5 5-5.5"/></svg>', badge: () => todaysTodo().length },
  { key: 'reports', label: 'Reports', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/></svg>' },
  { key: 'settings', label: 'Settings', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14.2 3h-4l-.4 2.7a7 7 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2 1.2l.4 2.7h4l.4-2.7a7 7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2Z"/></svg>' },
];
const ROUTE_META = {
  dashboard: ['Dashboard', 'Speed-to-lead, today\'s work and alerts at a glance.'],
  pipeline: ['Deal Pipeline', 'Drag cards between stages. Stage changes fire follow-up tasks.'],
  leads: ['Leads', 'Every contact with source, agent and full timeline.'],
  properties: ['Properties', 'Listings with price, size, location and status.'],
  visits: ['Site Visits', 'Book and track property visits.'],
  tasks: ['Follow-up Tasks', 'Stage-based sequences generate these automatically.'],
  reports: ['Reports', 'Sources, funnel and agent performance.'],
  settings: ['Settings', 'Agents, follow-up sequences, backup and integrations.'],
};

function toast(msg, kind) {
  const t = document.createElement('div');
  t.className = 'toast' + (kind ? ' ' + kind : '');
  t.textContent = msg;
  $('#toast-root').appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 320); }, 2600);
}
function openModal(html) {
  const root = $('#modal-root');
  root.innerHTML = '<div class="modal-veil" data-close></div><div class="modal">' + html + '</div>';
  root.classList.add('open');
  root.onclick = (e) => { if (e.target.hasAttribute('data-close')) closeModal(); };
  const f = root.querySelector('input,select,textarea');
  if (f) f.focus();
}
function closeModal() { const r = $('#modal-root'); r.classList.remove('open'); r.innerHTML = ''; }
function confirmModal(title, text, okLabel, cb) {
  openModal('<h2>' + esc(title) + '</h2><p class="sub">' + esc(text) + '</p>' +
    '<div class="form-actions"><button class="btn" data-close>Cancel</button>' +
    '<button class="btn danger" id="cf-ok">' + esc(okLabel || 'Delete') + '</button></div>');
  $('#cf-ok').onclick = () => { closeModal(); cb(); };
}

/* ---------- drawer (lead detail + timeline) ---------- */
function openLeadDrawer(leadId) {
  UI.openLeadId = leadId;
  const l = leadById(leadId); if (!l) return;
  const deal = dealForLead(leadId);
  const st = deal ? stageOf(deal.stage) : null;
  const prop = deal && deal.propertyId ? propById(deal.propertyId) : null;
  const evs = timelineFor(leadId).slice().reverse(); // newest first
  const openT = S().tasks.filter(t => t.leadId === leadId && !t.done);
  const doneT = S().tasks.filter(t => t.leadId === leadId && t.done);
  const visits = S().visits.filter(v => v.leadId === leadId).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  let lastDay = '';
  const tlHtml = evs.map(e => {
    const d = dayKey(e.at);
    const dayHead = d !== lastDay ? (lastDay = d, '<div class="tl-day">' + (d === todayKey() ? 'Today' : fmtDate(e.at)) + '</div>') : '';
    const [ic, col] = EVENT_ICONS[e.type] || EVENT_ICONS.system;
    return dayHead + '<div class="tl-item"><span class="tl-dot" style="background:' + col + '"></span>' +
      '<div class="hd">' + ic + ' ' + esc(EVENT_LABELS[e.type] || e.type) + '</div>' +
      (e.text ? '<div class="tx">' + esc(e.text) + '</div>' : '') +
      '<div class="tm">' + fmtDateTime(e.at) + '</div></div>';
  }).join('');

  $('#drawer-root').innerHTML =
    '<div class="drawer-veil" id="dv"></div><div class="drawer">' +
    '<div class="drawer-head"><div class="avatar">' + esc(initials(l.name)) + '</div>' +
    '<div style="flex:1;min-width:0"><div style="font-size:17px;font-weight:800">' + esc(l.name) + '</div>' +
    '<div class="small muted">' + esc([l.phone, l.email].filter(Boolean).join(' · ')) + '</div>' +
    '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">' +
    '<span class="tag">' + esc(l.source) + '</span>' +
    (st ? '<span class="stage-pill" style="background:' + st.color + '">' + esc(st.label) + '</span>' : '') +
    '<span class="tag grey">👤 ' + esc(agentName(l.agentId)) + '</span></div></div>' +
    '<button class="drawer-close" id="dc">✕</button></div>' +
    '<div class="drawer-body">' +
    (l.requirement ? '<div class="card" style="padding:12px;margin-bottom:14px"><div class="small muted">REQUIREMENT</div><div style="font-weight:600">' + esc(l.requirement) + '</div></div>' : '') +
    '<div class="card" style="padding:12px;margin-bottom:14px"><div class="row spread" style="margin-bottom:8px"><b>Deal</b><button class="qbtn" id="d-edit">Edit lead</button></div>' +
    '<div class="small muted">Linked property</div><div style="font-weight:650">' + (prop ? esc(prop.title) + ' <span class="muted">· ' + fmtINR(prop.price) + '</span>' : '<span class="muted">None linked</span>') + '</div>' +
    '<div class="row" style="margin-top:8px"><div class="small muted">Deal value</div><div style="font-weight:750">' + fmtINR(deal ? deal.value : 0) + '</div></div>' +
    (deal ? '<div class="small muted" style="margin-top:6px">Stage: <b>' + esc(st.label) + '</b> · ' + daysInStage(deal) + 'd in stage</div>' +
      '<div style="margin-top:8px"><label class="field">Move stage<select class="input" id="d-stage">' +
      STAGES.map(s => '<option value="' + s.key + '"' + (s.key === deal.stage ? ' selected' : '') + '>' + s.label + '</option>').join('') +
      '</select></label></div>' : '') +
    '</div>' +
    '<h3 style="margin:0 0 4px">Log activity</h3><div class="qa-grid">' +
    '<button class="qa" data-act="call"><span class="ic">📞</span>Call</button>' +
    '<button class="qa" data-act="whatsapp"><span class="ic">💬</span>WhatsApp</button>' +
    '<button class="qa" data-act="email"><span class="ic">✉️</span>Email</button>' +
    '<button class="qa" data-act="note"><span class="ic">📝</span>Note</button>' +
    '<button class="qa" data-act="visit"><span class="ic">📍</span>Visit</button>' +
    '<button class="qa" data-act="task"><span class="ic">✅</span>Task</button></div>' +
    (openT.length ? '<h3 style="margin:14px 0 8px">Open follow-ups (' + openT.length + ')</h3>' + openT.map(taskRow).join('') : '') +
    (doneT.length ? '<h3 style="margin:14px 0 8px" class="muted">Completed (' + doneT.length + ')</h3>' + doneT.map(taskRow).join('') : '') +
    (visits.length ? '<h3 style="margin:14px 0 8px">Site visits</h3>' + visits.map(visitCard).join('') : '') +
    '<h3 style="margin:16px 0 4px">Timeline (' + evs.length + ')</h3><div class="tl">' + (tlHtml || '<p class="muted small">No events yet.</p>') + '</div>' +
    '</div></div>';
  $('#drawer-root').classList.add('open');
  $('#dv').onclick = closeLeadDrawer;
  $('#dc').onclick = closeLeadDrawer;
  $$('#drawer-root .qa').forEach(b => b.onclick = () => quickAction(leadId, b.dataset.act));
  const stSel = $('#d-stage');
  if (stSel) stSel.onchange = () => { moveDeal(deal.id, stSel.value); toast('Deal moved to ' + stageOf(stSel.value).label, 'ok'); render(); openLeadDrawer(leadId); };
  $('#d-edit').onclick = () => leadForm(leadId);
  $$('#drawer-root .task input[type=checkbox]').forEach(cb => cb.onchange = () => { toggleTask(cb.dataset.id); render(); openLeadDrawer(leadId); });
}
function closeLeadDrawer() { $('#drawer-root').classList.remove('open'); $('#drawer-root').innerHTML = ''; UI.openLeadId = null; }

/* ---------- router ---------- */
function go(route) {
  UI.route = route;
  closeLeadDrawer();
  render();
  $('#view').scrollTop = 0;
  window.scrollTo(0, 0);
}
function render() {
  const [title, sub] = ROUTE_META[UI.route] || ['', ''];
  $('#view-title').textContent = title;
  $('#view-sub').textContent = sub;
  // nav
  $('#nav').innerHTML = NAV.map(n => {
    const b = typeof n.badge === 'function' ? n.badge() : 0;
    return '<button class="nav-item' + (UI.route === n.key ? ' active' : '') + '" data-route="' + n.key + '">' +
      n.icon + '<span class="nav-label">' + n.label + '</span>' +
      (b ? '<span class="nav-badge">' + b + '</span>' : '') + '</button>';
  }).join('');
  $$('#nav .nav-item').forEach(b => b.onclick = () => go(b.dataset.route));
  // agent pill
  const agents = S().agents;
  $('#agent-pill').innerHTML = 'Agents: <b>' + agents.length + '</b>' + (agents.length ? ' · next: <b>' + esc(agents[S().roundRobin % agents.length].name) + '</b>' : '');
  const views = { dashboard: vDashboard, pipeline: vPipeline, leads: vLeads, properties: vProperties, visits: vVisits, tasks: vTasks, reports: vReports, settings: vSettings };
  $('#view').innerHTML = (views[UI.route] || vDashboard)();
  bindView();
}

/* ================= views ================= */
/* ---- dashboard ---- */
function vDashboard() {
  const ds = dashStats();
  const bucket = newLeadsBucket();
  const untouched = untouched24h();
  const todo = todaysTodo().slice(0, 6);
  const visits = todaysVisits();
  const src = leadsPerSource().slice(0, 6);
  const maxSrc = Math.max(1, ...src.map(s => s[1]));

  const bucketHtml = bucket.length ? bucket.map(({ deal, lead }) => {
    const age = relTime(lead.lastTouchedAt);
    return '<div class="bucket-lead"><span class="age-badge ' + ageClass(lead.lastTouchedAt) + '" title="Time since last activity">' + age + '</span>' +
      '<div class="avatar">' + esc(initials(lead.name)) + '</div>' +
      '<div style="flex:1;min-width:0"><div style="font-weight:700;cursor:pointer" data-open-lead="' + lead.id + '">' + esc(lead.name) + '</div>' +
      '<div class="small muted">' + esc(lead.requirement || '—') + '</div>' +
      '<div class="small"><span class="tag">' + esc(lead.source) + '</span> <span class="muted">· ' + esc(agentName(lead.agentId)) + '</span></div></div>' +
      '<div class="row"><button class="qbtn" data-qa="call" data-lead="' + lead.id + '">📞</button>' +
      '<button class="qbtn" data-qa="whatsapp" data-lead="' + lead.id + '">💬</button>' +
      '<button class="qbtn" data-open-lead="' + lead.id + '">Open</button></div></div>';
  }).join('') : '<div class="empty"><b>No new leads waiting</b>Every new lead appears here with a live age badge.</div>';

  return '<div class="stat-cards">' +
    statCard('blue', 'Active leads', ds.activeLeads) +
    statCard('green', 'Open deal value', '<span class="inr">' + fmtINR(ds.openValue) + '</span>') +
    statCard('amber', 'Visits today', ds.visitsToday) +
    statCard('violet', 'Follow-ups due', ds.todoCount) +
    '</div>' +
    '<div class="grid grid-2">' +
    '<div class="card"><h3>⚡ Needs follow-up — speed to lead <span class="muted small">(' + bucket.length + ' new, oldest first)</span></h3>' + bucketHtml + '</div>' +
    '<div>' +
    (untouched.length ? '<div class="card" style="margin-bottom:16px"><h3>🚨 Untouched 24h+ (' + untouched.length + ')</h3>' +
      untouched.slice(0, 5).map(l => '<div class="alert-row"><div class="avatar">' + esc(initials(l.name)) + '</div>' +
        '<div style="flex:1"><b data-open-lead="' + l.id + '" style="cursor:pointer">' + esc(l.name) + '</b><div class="small muted">last activity ' + relTime(l.lastTouchedAt) + ' · ' + esc(l.source) + '</div></div>' +
        '<button class="qbtn" data-qa="call" data-lead="' + l.id + '">📞 Call now</button></div>').join('') + '</div>' : '') +
    '<div class="card" style="margin-bottom:16px"><h3>✅ Today\'s to-do <span class="muted small">(' + todaysTodo().length + ')</span></h3>' +
    (todo.length ? todo.map(taskRow).join('') + '<button class="btn small block" data-goto="tasks" style="margin-top:8px">View all</button>'
      : '<div class="empty"><b>All clear 🎉</b>No follow-ups due today.</div>') + '</div>' +
    '<div class="card" style="margin-bottom:16px"><h3>📍 Today\'s visits (' + visits.length + ')</h3>' +
    (visits.length ? visits.map(visitCard).join('') : '<p class="muted small">No visits scheduled today.</p>') +
    '<button class="btn small block" data-goto="visits" style="margin-top:8px">Schedule a visit</button></div>' +
    '<div class="card"><h3>Leads by source</h3>' +
    (src.some(s => s[1]) ? src.map(([s, c]) => '<div class="bar-row"><span>' + esc(s) + '</span><div class="bar-track"><div class="bar-fill" style="width:' + Math.round(c / maxSrc * 100) + '%"></div></div><b>' + c + '</b></div>').join('')
      : '<p class="muted small">No leads yet.</p>') + '</div>' +
    '</div></div>';
}
function statCard(cls, k, v) { return '<div class="stat ' + cls + '"><div class="k">' + k + '</div><div class="v">' + v + '</div></div>'; }

/* ---- pipeline kanban ---- */
function vPipeline() {
  return '<div class="toolbar"><span class="muted small">Drag a card onto a stage — the timeline is logged and follow-up tasks regenerate automatically.</span></div>' +
    '<div id="kanban">' + STAGES.map(s => {
      const cards = S().deals.filter(d => d.stage === s.key)
        .map(d => ({ deal: d, lead: leadById(d.leadId) })).filter(x => x.lead);
      const total = cards.reduce((sum, x) => sum + (x.deal.value || 0), 0);
      return '<div class="kcol" data-stage="' + s.key + '"><div class="kcol-head"><div class="kcol-title"><span class="kdot" style="background:' + s.color + '"></span>' + s.label + '</div><span class="kcount">' + cards.length + '</span></div>' +
        (cards.length && s.key !== 'lost' ? '<div class="kcol-total">' + fmtINR(total) + '</div>' : '') +
        cards.map(({ deal, lead }) => {
          const prop = deal.propertyId ? propById(deal.propertyId) : null;
          const d = daysInStage(deal);
          return '<div class="kcard" draggable="true" data-deal="' + deal.id + '" data-lead="' + lead.id + '">' +
            '<div class="nm">' + esc(lead.name) + '</div>' +
            '<div class="meta"><span class="tag">' + esc(lead.source) + '</span><span>⏱ ' + d + 'd in stage</span></div>' +
            (prop ? '<div class="meta">🏠 ' + esc(prop.title) + '</div>' : '') +
            (deal.value ? '<div class="val">' + fmtINR(deal.value) + '</div>' : '') +
            '</div>';
        }).join('') + '</div>';
    }).join('') + '</div>';
}
function bindKanban() {
  let dragId = null;
  $$('.kcard').forEach(c => {
    c.addEventListener('dragstart', () => { dragId = c.dataset.deal; c.classList.add('dragging'); });
    c.addEventListener('dragend', () => c.classList.remove('dragging'));
    c.addEventListener('click', (e) => { if (!dragId) openLeadDrawer(c.dataset.lead); });
  });
  $$('.kcol').forEach(col => {
    col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('drag-over'); });
    col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
    col.addEventListener('drop', (e) => {
      e.preventDefault(); col.classList.remove('drag-over');
      if (!dragId) return;
      const r = moveDeal(dragId, col.dataset.stage);
      dragId = null;
      if (r.moved) {
        const l = leadById(r.deal.leadId);
        toast(l.name + ' → ' + stageOf(r.deal.stage).label + ' · ' + r.tasks.length + ' follow-up task(s) created', 'ok');
        render();
      }
    });
  });
}

/* ---- leads ---- */
function vLeads() {
  const f = UI.leadFilter;
  let list = S().leads.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  if (f.q) { const q = f.q.toLowerCase(); list = list.filter(l => (l.name + ' ' + l.phone + ' ' + l.email + ' ' + l.requirement).toLowerCase().includes(q)); }
  if (f.source) list = list.filter(l => l.source === f.source);
  if (f.agent) list = list.filter(l => l.agentId === f.agent);
  if (f.stage) list = list.filter(l => { const d = dealForLead(l.id); return d && d.stage === f.stage; });
  const rows = list.map(l => {
    const deal = dealForLead(l.id);
    const st = deal ? stageOf(deal.stage) : null;
    return '<tr data-open-lead="' + l.id + '"><td><div class="row"><div class="avatar">' + esc(initials(l.name)) + '</div><div><b>' + esc(l.name) + '</b><div class="small muted">' + esc(l.phone || '') + '</div></div></div></td>' +
      '<td><span class="tag">' + esc(l.source) + '</span></td>' +
      (st ? '<td><span class="stage-pill" style="background:' + st.color + '">' + esc(st.label) + '</span></td>' : '<td>—</td>') +
      '<td>' + esc(agentName(l.agentId)) + '</td>' +
      '<td class="small muted">' + relTime(l.lastTouchedAt) + ' ago</td>' +
      '<td class="small muted">' + fmtDate(l.createdAt) + '</td></tr>';
  }).join('');
  return '<div class="toolbar">' +
    '<input class="input" id="lf-q" placeholder="🔍 Search name, phone, requirement…" value="' + esc(f.q) + '" style="min-width:220px">' +
    '<select class="input" id="lf-source"><option value="">All sources</option>' + S().sources.map(s => '<option' + (f.source === s ? ' selected' : '') + '>' + esc(s) + '</option>').join('') + '</select>' +
    '<select class="input" id="lf-stage"><option value="">All stages</option>' + STAGES.map(s => '<option value="' + s.key + '"' + (f.stage === s.key ? ' selected' : '') + '>' + s.label + '</option>').join('') + '</select>' +
    '<select class="input" id="lf-agent"><option value="">All agents</option>' + S().agents.map(a => '<option value="' + a.id + '"' + (f.agent === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select>' +
    '<button class="btn primary" id="lf-add">+ Add Lead</button></div>' +
    '<div class="card" style="padding:0;overflow:auto"><table class="tbl"><thead><tr><th>Lead</th><th>Source</th><th>Stage</th><th>Agent</th><th>Last activity</th><th>Added</th></tr></thead>' +
    '<tbody>' + (rows || '<tr><td colspan="6"><div class="empty"><b>No leads yet</b>Click “Add Lead” to capture your first one.</div></td></tr>') + '</tbody></table></div>';
}

/* ---- properties ---- */
function vProperties() {
  const cards = S().properties.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const statusTag = (s) => s === 'Available' ? 'green' : (s === 'Sold' ? 'red' : (s === 'Rented' ? 'amber' : 'grey'));
  return '<div class="toolbar"><button class="btn primary" id="pf-add">+ Add Property</button>' +
    '<span class="muted small">' + cards.length + ' listing(s)</span></div>' +
    '<div class="prop-grid">' + cards.map(p =>
      '<div class="prop-card" data-prop="' + p.id + '"><div class="prop-img">' +
      (p.photo ? '<img src="' + p.photo + '" alt="">' : '🏠 no photo') + '</div>' +
      '<div class="prop-body"><div class="t">' + esc(p.title) + '</div>' +
      '<div class="prop-price">' + fmtINR(p.price) + '</div>' +
      '<div class="prop-meta"><span>' + esc(p.bhk || p.type) + '</span>' + (p.areaSqft ? '<span>' + Number(p.areaSqft).toLocaleString('en-IN') + ' sqft</span>' : '') + '<span>' + esc(p.location) + '</span></div>' +
      '<div style="margin-top:8px"><span class="tag ' + statusTag(p.status) + '">' + esc(p.status) + '</span></div></div></div>'
    ).join('') + '</div>' +
    (cards.length ? '' : '<div class="empty"><b>No properties listed</b>Add your first listing to attach it to leads and visits.</div>');
}

/* ---- visits ---- */
function visitCard(v) {
  const l = leadById(v.leadId);
  const p = v.propertyId ? propById(v.propertyId) : null;
  const d = new Date(v.date + 'T00:00:00');
  const isToday = v.date === todayKey();
  const stTag = v.status === 'Scheduled' ? 'amber' : v.status === 'Done' ? 'green' : v.status === 'No-show' ? 'red' : 'grey';
  return '<div class="visit' + (isToday ? ' today' : '') + '"><div class="when"><div class="d">' + d.getDate() + '</div><div class="m">' + d.toLocaleDateString('en-IN', { month: 'short' }) + '</div><div class="small muted">' + esc(v.time) + '</div></div>' +
    '<div style="flex:1"><div style="font-weight:700">' + esc(l ? l.name : '—') + '</div>' +
    '<div class="small muted">' + (p ? '🏠 ' + esc(p.title) + ' · ' : '') + esc(l ? l.phone || '' : '') + '</div>' +
    (v.notes ? '<div class="small">' + esc(v.notes) + '</div>' : '') + '</div>' +
    '<div class="row"><span class="tag ' + stTag + '">' + esc(v.status) + '</span>' +
    (v.status === 'Scheduled' ? '<button class="qbtn" data-visit-done="' + v.id + '">✔ Done</button><button class="qbtn" data-visit-noshow="' + v.id + '">No-show</button>' : '') +
    '<button class="qbtn" data-visit-edit="' + v.id + '">✎</button></div></div>';
}
function vVisits() {
  const k = todayKey();
  let list = S().visits.slice();
  if (UI.visitFilter === 'today') list = list.filter(v => v.date === k);
  if (UI.visitFilter === 'upcoming') list = list.filter(v => v.date >= k && v.status === 'Scheduled');
  if (UI.visitFilter === 'past') list = list.filter(v => v.date < k || v.status !== 'Scheduled');
  list.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const chips = [['today', "Today"], ['upcoming', 'Upcoming'], ['past', 'Past / done'], ['all', 'All']]
    .map(([v, l]) => '<button class="chip' + (UI.visitFilter === v ? ' active' : '') + '" data-vf="' + v + '">' + l + '</button>').join('');
  return '<div class="toolbar"><button class="btn primary" id="vs-add">+ Schedule Visit</button>' + chips + '</div>' +
    '<div class="card">' + (list.length ? list.map(visitCard).join('') : '<div class="empty"><b>No visits here</b>Book a site visit tied to a lead and a property.</div>') + '</div>';
}

/* ---- tasks ---- */
function taskRow(t) {
  const l = t.leadId ? leadById(t.leadId) : null;
  const cls = 'task' + (t.done ? ' done' : '') + (isOverdue(t) ? ' overdue' : '') + (isDueToday(t) ? ' due-today' : '');
  const dueLabel = isOverdue(t) ? '<b style="color:var(--bad)">Overdue · ' + fmtDate(t.dueAt) + '</b>'
    : isDueToday(t) ? '<b style="color:var(--warn)">Due today</b>'
    : 'Due ' + fmtDate(t.dueAt);
  return '<div class="' + cls + '"><input type="checkbox" data-id="' + t.id + '"' + (t.done ? ' checked' : '') + '>' +
    '<div style="flex:1"><div class="tt">' + esc(t.title) + '</div>' +
    '<div class="tm">' + (l ? '<b data-open-lead="' + l.id + '" style="cursor:pointer;color:var(--brand-dark)">' + esc(l.name) + '</b> · ' : '') +
    dueLabel + (t.auto ? ' · <span class="muted">auto (stage sequence)</span>' : '') + '</div></div>' +
    '<span class="chan ' + esc(t.channel) + '">' + esc(t.channel) + '</span>' +
    '<button class="qbtn" data-task-del="' + t.id + '">✕</button></div>';
}
function vTasks() {
  let list = S().tasks.slice().sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));
  const f = UI.taskFilter;
  if (f === 'today') list = list.filter(t => !t.done && taskDueKey(t) <= todayKey());
  if (f === 'overdue') list = list.filter(isOverdue);
  if (f === 'upcoming') list = list.filter(t => !t.done && taskDueKey(t) > todayKey());
  if (f === 'done') list = list.filter(t => t.done);
  const chips = [['today', 'Due now'], ['overdue', 'Overdue'], ['upcoming', 'Upcoming'], ['done', 'Done'], ['all', 'All']]
    .map(([v, l]) => '<button class="chip' + (f === v ? ' active' : '') + '" data-tf="' + v + '">' + l + ' (' +
      (v === 'today' ? todaysTodo().length : v === 'overdue' ? openTasks().filter(isOverdue).length : v === 'upcoming' ? openTasks().filter(t => taskDueKey(t) > todayKey()).length : v === 'done' ? S().tasks.filter(t => t.done).length : S().tasks.length) + ')</button>').join('');
  return '<div class="toolbar"><button class="btn primary" id="tk-add">+ Add Task</button>' + chips + '</div>' +
    '<div class="card">' + (list.length ? list.map(taskRow).join('') : '<div class="empty"><b>Nothing here</b>Stage sequences auto-create follow-up tasks when deals move.</div>') + '</div>';
}

/* ---- reports ---- */
function vReports() {
  const src = leadsPerSource();
  const maxSrc = Math.max(1, ...src.map(s => s[1]));
  const fn = funnel();
  const maxFn = Math.max(1, ...fn.map(f => f.count));
  const ag = agentStats();
  return '<div class="grid grid-2">' +
    '<div class="card"><h3>Leads per source</h3>' +
    (src.some(s => s[1]) ? src.map(([s, c]) => '<div class="bar-row"><span>' + esc(s) + '</span><div class="bar-track"><div class="bar-fill" style="width:' + Math.round(c / maxSrc * 100) + '%"></div></div><b>' + c + '</b></div>').join('')
      : '<p class="muted small">No leads yet.</p>') + '</div>' +
    '<div class="card"><h3>Deal funnel</h3>' +
    fn.map(f => '<div class="bar-row"><span><span class="kdot" style="background:' + f.stage.color + ';display:inline-block;margin-right:6px"></span>' + esc(f.stage.label) + '</span><div class="bar-track"><div class="bar-fill" style="width:' + Math.round(f.count / maxFn * 100) + '%;background:' + f.stage.color + '"></div></div><b>' + f.count + '</b></div>').join('') + '</div>' +
    '<div class="card" style="grid-column:1/-1"><h3>Agent performance</h3>' +
    (ag.length ? '<table class="tbl"><thead><tr><th>Agent</th><th>Leads</th><th>Open deals</th><th>Closed</th><th>Closed value</th><th>Visits done</th></tr></thead><tbody>' +
      ag.map(a => '<tr><td><b>' + esc(a.agent.name) + '</b></td><td>' + a.leads + '</td><td>' + a.open + '</td><td>' + a.closed + '</td><td>' + fmtINR(a.closedValue) + '</td><td>' + a.visits + '</td></tr>').join('') +
      '</tbody></table>' : '<p class="muted small">Add agents in Settings to enable round-robin assignment.</p>') + '</div></div>';
}

/* ---- settings ---- */
function vSettings() {
  const st = S();
  const seqHtml = STAGES.map(s => {
    const steps = st.sequences[s.key] || [];
    return '<div class="card" style="margin-bottom:12px"><div class="row spread" style="margin-bottom:10px"><b><span class="kdot" style="background:' + s.color + ';display:inline-block;margin-right:6px"></span>' + esc(s.label) + '</b>' +
      '<button class="btn small" data-seq-add="' + s.key + '">+ Step</button></div>' +
      steps.map((stp, i) =>
        '<div class="seq-step"><span class="small muted" style="min-width:52px">Day</span>' +
        '<input class="input" style="max-width:70px" type="number" min="0" value="' + stp.dayOffset + '" data-seq="' + s.key + '" data-i="' + i + '" data-f="dayOffset">' +
        '<input class="input" style="flex:1" value="' + esc(stp.title) + '" data-seq="' + s.key + '" data-i="' + i + '" data-f="title" placeholder="Task title">' +
        '<select class="input" style="max-width:130px" data-seq="' + s.key + '" data-i="' + i + '" data-f="channel">' +
        CHANNELS.map(c => '<option' + (stp.channel === c ? ' selected' : '') + '>' + c + '</option>').join('') + '</select>' +
        '<button class="qbtn" data-seq-del="' + s.key + '" data-i="' + i + '">✕</button></div>').join('') +
      (steps.length ? '' : '<p class="muted small">No steps — add one to auto-create follow-ups on entering this stage.</p>') + '</div>';
  }).join('');
  return '<div class="grid grid-2">' +
    '<div><div class="card" style="margin-bottom:16px"><h3>Agents <span class="muted small">(round-robin assignment)</span></h3>' +
    st.agents.map(a => '<div class="row spread" style="padding:8px 0;border-bottom:1px solid var(--line)"><div class="row"><div class="avatar">' + esc(initials(a.name)) + '</div><b>' + esc(a.name) + '</b></div><button class="qbtn" data-agent-del="' + a.id + '">Remove</button></div>').join('') +
    '<div class="row" style="margin-top:12px"><input class="input" id="ag-name" placeholder="New agent name" style="flex:1"><button class="btn primary" id="ag-add">Add</button></div></div>' +
    '<div class="card" style="margin-bottom:16px"><h3>Lead sources</h3><div class="row" style="flex-wrap:wrap;gap:6px">' +
    st.sources.map(s => '<span class="tag">' + esc(s) + ' <a href="#" data-src-del="' + esc(s) + '" style="color:inherit;text-decoration:none">✕</a></span>').join('') + '</div>' +
    '<div class="row" style="margin-top:12px"><input class="input" id="src-name" placeholder="New source" style="flex:1"><button class="btn primary" id="src-add">Add</button></div></div>' +
    '<div class="card"><h3>Backup</h3><p class="small muted">Export everything (leads, deals, timeline, visits, tasks) as JSON. Import restores it.</p>' +
    '<div class="row"><button class="btn" id="bk-export">⬇ Export JSON</button><label class="btn">⬆ Import JSON<input type="file" id="bk-import" accept=".json" hidden></label></div>' +
    '<div class="row" style="margin-top:12px"><button class="btn" id="bk-demo">Load demo data</button>' +
    '<button class="btn danger" id="bk-clear">Clear all data</button></div></div></div>' +
    '<div><div class="card" style="margin-bottom:16px"><h3>Stage follow-up sequences</h3><p class="small muted">When a deal <b>enters</b> a stage, these tasks auto-generate with due dates. Day 0 = today.</p>' + seqHtml +
    '<button class="btn primary block" id="seq-save">Save sequences</button></div>' +
    '<div class="card"><h3>Website lead form <span class="muted small">(embed snippet)</span></h3>' +
    '<p class="small muted">Paste this page\'s snippet on your website to capture leads straight into PropDesk.</p>' +
    '<div class="row"><button class="btn" id="snip-open">Open lead-form snippet</button></div>' +
    '<label class="field" style="margin-top:12px">Webhook URL (optional — form POSTs leads here)<input class="input" id="wh-url" value="' + esc(st.webhookUrl) + '" placeholder="https://…"></label>' +
    '<button class="btn small" id="wh-save" style="margin-top:8px">Save webhook</button></div></div></div>';
}

/* ================= forms & actions ================= */
function leadOptions(sel) {
  return '<option value="">— select —</option>' + S().leads.slice().sort((a, b) => a.name.localeCompare(b.name))
    .map(l => '<option value="' + l.id + '"' + (sel === l.id ? ' selected' : '') + '>' + esc(l.name) + ' (' + esc(l.phone || 'no phone') + ')</option>').join('');
}
function propOptions(sel) {
  return '<option value="">— select —</option>' + S().properties.filter(p => p.status === 'Available')
    .map(p => '<option value="' + p.id + '"' + (sel === p.id ? ' selected' : '') + '>' + esc(p.title) + ' · ' + fmtINR(p.price) + '</option>').join('');
}
function leadForm(editId) {
  const l = editId ? leadById(editId) : null;
  const deal = l ? dealForLead(l.id) : null;
  openModal('<h2>' + (l ? 'Edit lead' : 'Add lead') + '</h2><p class="sub">New leads are auto-assigned round-robin and land in the <b>New</b> bucket.</p>' +
    '<div class="form-grid">' +
    '<label class="field">Name *<input class="input" id="f-name" value="' + esc(l ? l.name : '') + '"></label>' +
    '<label class="field">Phone<input class="input" id="f-phone" value="' + esc(l ? l.phone : '') + '" placeholder="+91 …"></label>' +
    '<label class="field">Email<input class="input" id="f-email" value="' + esc(l ? l.email : '') + '"></label>' +
    '<label class="field">Source<select class="input" id="f-source">' + S().sources.map(s => '<option' + (l && l.source === s ? ' selected' : '') + '>' + esc(s) + '</option>').join('') + '</select></label>' +
    '<label class="field">Assign to<select class="input" id="f-agent"><option value="auto"' + (!l || !l.agentId ? ' selected' : '') + '>Auto (round-robin)</option>' + S().agents.map(a => '<option value="' + a.id + '"' + (l && l.agentId === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select></label>' +
    '<label class="field">Interested property<select class="input" id="f-prop">' + propOptions(deal ? deal.propertyId : '') + '</select></label>' +
    '<label class="field">Deal value (₹)<input class="input" id="f-value" type="number" min="0" value="' + (deal ? deal.value || '' : '') + '" placeholder="e.g. 8500000"></label>' +
    '<label class="field full">Requirement<textarea class="input" id="f-req" rows="2" placeholder="2BHK near Whitefield, budget 90L…">' + esc(l ? l.requirement : '') + '</textarea></label>' +
    '</div><div class="form-actions"><button class="btn" data-close>Cancel</button>' +
    (l ? '<button class="btn danger" id="f-del">Delete</button>' : '') +
    '<button class="btn primary" id="f-save">' + (l ? 'Save' : 'Add lead') + '</button></div>');
  $('#f-save').onclick = () => {
    try {
      const av = $('#f-agent').value;
      if (l) {
        updateLead(l.id, { name: $('#f-name').value, phone: $('#f-phone').value, email: $('#f-email').value, source: $('#f-source').value, requirement: $('#f-req').value, agentId: av === 'auto' ? l.agentId : av });
        if (deal) setDealProperty(deal.id, $('#f-prop').value, $('#f-value').value);
        toast('Lead updated', 'ok');
      } else {
        const { lead, deal: dl } = addLead({
          name: $('#f-name').value, phone: $('#f-phone').value, email: $('#f-email').value,
          source: $('#f-source').value, requirement: $('#f-req').value,
          agentId: av === 'auto' ? undefined : av,
          propertyId: $('#f-prop').value, value: $('#f-value').value,
        });
        if ($('#f-prop').value) setDealProperty(dl.id, $('#f-prop').value, $('#f-value').value);
        toast(lead.name + ' added → assigned to ' + agentName(lead.agentId), 'ok');
      }
      closeModal(); render(); if (UI.openLeadId) openLeadDrawer(UI.openLeadId);
    } catch (e) { toast(e.message, 'bad'); }
  };
  const del = $('#f-del');
  if (del) del.onclick = () => confirmModal('Delete lead?', l.name + ' and all their timeline, visits and tasks will be removed.', 'Delete', () => { deleteLead(l.id); closeLeadDrawer(); render(); toast('Lead deleted'); });
}
function propForm(editId) {
  const p = editId ? propById(editId) : null;
  openModal('<h2>' + (p ? 'Edit property' : 'Add property') + '</h2><p class="sub">Listings attach to leads, deals and site visits.</p>' +
    '<div class="form-grid">' +
    '<label class="field full">Title *<input class="input" id="p-title" value="' + esc(p ? p.title : '') + '" placeholder="Sunrise Heights 2BHK"></label>' +
    '<label class="field">Price (₹) *<input class="input" id="p-price" type="number" min="0" value="' + (p ? p.price : '') + '"></label>' +
    '<label class="field">Status<select class="input" id="p-status">' + PROP_STATUS.map(s => '<option' + (p && p.status === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></label>' +
    '<label class="field">Configuration<input class="input" id="p-bhk" value="' + esc(p ? p.bhk : '') + '" placeholder="2 BHK"></label>' +
    '<label class="field">Area (sqft)<input class="input" id="p-area" type="number" min="0" value="' + (p ? p.areaSqft || '' : '') + '"></label>' +
    '<label class="field">Type<select class="input" id="p-type">' + ['Apartment', 'Villa', 'Plot', 'Commercial', 'Floor'].map(t => '<option' + (p && p.type === t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' +
    '<label class="field">Location<input class="input" id="p-loc" value="' + esc(p ? p.location : '') + '" placeholder="Whitefield, Bengaluru"></label>' +
    '<label class="field full">Photo<input class="input" id="p-photo" type="file" accept="image/*"><span class="small muted">Compressed and stored locally (offline).</span></label>' +
    (p && p.photo ? '<div class="full"><img src="' + p.photo + '" style="max-width:100%;border-radius:8px;max-height:160px"></div>' : '') +
    '</div><div class="form-actions"><button class="btn" data-close>Cancel</button>' +
    (p ? '<button class="btn danger" id="p-del">Delete</button>' : '') +
    '<button class="btn primary" id="p-save">' + (p ? 'Save' : 'Add property') + '</button></div>');
  let photoData = p ? p.photo : '';
  $('#p-photo').onchange = (e) => {
    const file = e.target.files[0]; if (!file) return;
    const img = new Image();
    img.onload = () => {
      const max = 800, r = Math.min(1, max / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * r); cv.height = Math.round(img.height * r);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      photoData = cv.toDataURL('image/jpeg', 0.72);
      URL.revokeObjectURL(img.src);
      toast('Photo attached', 'ok');
    };
    img.src = URL.createObjectURL(file);
  };
  $('#p-save').onclick = () => {
    try {
      const d = { title: $('#p-title').value, price: $('#p-price').value, status: $('#p-status').value, bhk: $('#p-bhk').value, areaSqft: $('#p-area').value, type: $('#p-type').value, location: $('#p-loc').value, photo: photoData };
      if (p) { updateProperty(p.id, d); toast('Property updated', 'ok'); }
      else { addProperty(d); toast('Property listed', 'ok'); }
      closeModal(); render();
    } catch (e) { toast(e.message, 'bad'); }
  };
  const del = $('#p-del');
  if (del) del.onclick = () => confirmModal('Delete property?', 'It will be unlinked from all deals and visits.', 'Delete', () => { deleteProperty(p.id); closeModal(); render(); toast('Property deleted'); });
}
function visitForm(editId, presetLeadId) {
  const v = editId ? S().visits.find(x => x.id === editId) : null;
  const defDate = v ? v.date : todayKey();
  openModal('<h2>' + (v ? 'Edit visit' : 'Schedule site visit') + '</h2><p class="sub">Visits appear in the timeline; Done/No-show can auto-move the deal.</p>' +
    '<div class="form-grid">' +
    '<label class="field">Lead *<select class="input" id="v-lead">' + leadOptions(v ? v.leadId : (presetLeadId || '')) + '</select></label>' +
    '<label class="field">Property<select class="input" id="v-prop">' + propOptions(v ? v.propertyId : '') + '</select></label>' +
    '<label class="field">Date *<input class="input" id="v-date" type="date" value="' + defDate + '"></label>' +
    '<label class="field">Time<input class="input" id="v-time" type="time" value="' + (v ? v.time : '11:00') + '"></label>' +
    '<label class="field">Status<select class="input" id="v-status">' + ['Scheduled', 'Done', 'Cancelled', 'No-show'].map(s => '<option' + (v && v.status === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></label>' +
    '<label class="field full">Notes<textarea class="input" id="v-notes" rows="2">' + esc(v ? v.notes : '') + '</textarea></label>' +
    '</div><div class="form-actions"><button class="btn" data-close>Cancel</button>' +
    (v ? '<button class="btn danger" id="v-del">Delete</button>' : '') +
    '<button class="btn primary" id="v-save">' + (v ? 'Save' : 'Schedule') + '</button></div>');
  $('#v-save').onclick = () => {
    try {
      const d = { leadId: $('#v-lead').value, propertyId: $('#v-prop').value, date: $('#v-date').value, time: $('#v-time').value, status: $('#v-status').value, notes: $('#v-notes').value };
      if (v) { updateVisit(v.id, d); toast('Visit updated', 'ok'); }
      else { scheduleVisit(d); toast('Visit scheduled', 'ok'); }
      closeModal(); render(); if (UI.openLeadId) openLeadDrawer(UI.openLeadId);
    } catch (e) { toast(e.message, 'bad'); }
  };
  const del = $('#v-del');
  if (del) del.onclick = () => confirmModal('Delete visit?', 'This visit will be removed.', 'Delete', () => { deleteVisit(v.id); closeModal(); render(); if (UI.openLeadId) openLeadDrawer(UI.openLeadId); });
}
function taskForm(presetLeadId) {
  openModal('<h2>Add follow-up task</h2><p class="sub">Manual tasks appear in the daily to-do alongside auto-generated ones.</p>' +
    '<div class="form-grid">' +
    '<label class="field full">Title *<input class="input" id="t-title" placeholder="Call to confirm budget"></label>' +
    '<label class="field">Lead<select class="input" id="t-lead">' + leadOptions(presetLeadId || '') + '</select></label>' +
    '<label class="field">Channel<select class="input" id="t-chan">' + CHANNELS.map(c => '<option>' + c + '</option>').join('') + '</select></label>' +
    '<label class="field full">Due date<input class="input" id="t-due" type="date" value="' + todayKey() + '"></label>' +
    '</div><div class="form-actions"><button class="btn" data-close>Cancel</button><button class="btn primary" id="t-save">Add task</button></div>');
  $('#t-save').onclick = () => {
    try {
      addTask({ title: $('#t-title').value, leadId: $('#t-lead').value, channel: $('#t-chan').value, dueAt: new Date($('#t-due').value + 'T09:00:00').toISOString() });
      closeModal(); render(); toast('Task added', 'ok');
    } catch (e) { toast(e.message, 'bad'); }
  };
}
function quickAction(leadId, act) {
  const l = leadById(leadId);
  if (act === 'call') {
    openModal('<h2>Log call</h2><p class="sub">' + esc(l.name) + ' · ' + esc(l.phone || 'no phone') + '</p>' +
      '<label class="field">Call notes<textarea class="input" id="q-note" rows="3" placeholder="Spoke 10 min — interested, wants visit this weekend"></textarea></label>' +
      '<div class="form-actions"><button class="btn" data-close>Cancel</button><button class="btn primary" id="q-save">Log call</button></div>');
    $('#q-save').onclick = () => { logCall(leadId, $('#q-note').value || 'Called the lead'); closeModal(); render(); openLeadDrawer(leadId); toast('Call logged', 'ok'); };
  } else if (act === 'whatsapp') {
    openModal('<h2>Log WhatsApp</h2><p class="sub">' + esc(l.name) + '</p>' +
      '<label class="field">Message summary<textarea class="input" id="q-note" rows="3" placeholder="Sent 2BHK photos + price breakup"></textarea></label>' +
      '<div class="form-actions"><button class="btn" data-close>Cancel</button><button class="btn primary" id="q-save">Log WhatsApp</button></div>');
    $('#q-save').onclick = () => { logWhatsapp(leadId, $('#q-note').value || 'WhatsApp message sent'); closeModal(); render(); openLeadDrawer(leadId); toast('WhatsApp logged', 'ok'); };
  } else if (act === 'email') {
    openModal('<h2>Log email</h2><p class="sub">' + esc(l.name) + ' · ' + esc(l.email || 'no email') + '</p>' +
      '<label class="field">Email summary<textarea class="input" id="q-note" rows="3" placeholder="Sent brochure + payment plan"></textarea></label>' +
      '<div class="form-actions"><button class="btn" data-close>Cancel</button><button class="btn primary" id="q-save">Log email</button></div>');
    $('#q-save').onclick = () => { logEmail(leadId, $('#q-note').value || 'Email sent'); closeModal(); render(); openLeadDrawer(leadId); toast('Email logged', 'ok'); };
  } else if (act === 'note') {
    openModal('<h2>Add note</h2><p class="sub">' + esc(l.name) + '</p>' +
      '<label class="field">Note<textarea class="input" id="q-note" rows="3"></textarea></label>' +
      '<div class="form-actions"><button class="btn" data-close>Cancel</button><button class="btn primary" id="q-save">Add note</button></div>');
    $('#q-save').onclick = () => { addNote(leadId, $('#q-note').value); closeModal(); render(); openLeadDrawer(leadId); toast('Note added', 'ok'); };
  } else if (act === 'visit') { visitForm(null, leadId); }
  else if (act === 'task') { taskForm(leadId); }
}

/* ---------- global event binding per view ---------- */
function bindView() {
  if (UI.route === 'pipeline') bindKanban();
  $$('[data-open-lead]').forEach(el => el.onclick = (e) => { e.stopPropagation(); openLeadDrawer(el.dataset.openLead); });
  $$('[data-goto]').forEach(el => el.onclick = () => go(el.dataset.goto));
  $$('[data-qa]').forEach(el => el.onclick = (e) => { e.stopPropagation(); quickAction(el.dataset.lead, el.dataset.qa); });
  $$('[data-task-del]').forEach(el => el.onclick = (e) => { e.stopPropagation(); deleteTask(el.dataset.taskDel); render(); if (UI.openLeadId) openLeadDrawer(UI.openLeadId); });
  $$('.task input[type=checkbox]').forEach(cb => cb.onchange = () => { toggleTask(cb.dataset.id); render(); if (UI.openLeadId) openLeadDrawer(UI.openLeadId); });

  const addBtn = $('#topbar-add'); if (addBtn) addBtn.onclick = () => leadForm();
  const qal = $('#quick-add-lead'); if (qal) qal.onclick = () => leadForm();

  if (UI.route === 'leads') {
    $('#lf-add').onclick = () => leadForm();
    $('#lf-q').oninput = (e) => { UI.leadFilter.q = e.target.value; refreshLeadsTable(); };
    $('#lf-source').onchange = (e) => { UI.leadFilter.source = e.target.value; render(); };
    $('#lf-stage').onchange = (e) => { UI.leadFilter.stage = e.target.value; render(); };
    $('#lf-agent').onchange = (e) => { UI.leadFilter.agent = e.target.value; render(); };
  }
  if (UI.route === 'properties') {
    $('#pf-add').onclick = () => propForm();
    $$('[data-prop]').forEach(el => el.onclick = () => propForm(el.dataset.prop));
  }
  if (UI.route === 'visits') {
    $('#vs-add').onclick = () => visitForm();
    $$('[data-vf]').forEach(el => el.onclick = () => { UI.visitFilter = el.dataset.vf; render(); });
    $$('[data-visit-done]').forEach(el => el.onclick = () => { updateVisit(el.dataset.visitDone, { status: 'Done' }); toast('Visit marked done', 'ok'); render(); });
    $$('[data-visit-noshow]').forEach(el => el.onclick = () => { updateVisit(el.dataset.visitNoshow, { status: 'No-show' }); toast('Marked no-show', 'warn'); render(); });
    $$('[data-visit-edit]').forEach(el => el.onclick = () => visitForm(el.dataset.visitEdit));
  }
  if (UI.route === 'tasks') {
    $('#tk-add').onclick = () => taskForm();
    $$('[data-tf]').forEach(el => el.onclick = () => { UI.taskFilter = el.dataset.tf; render(); });
  }
  if (UI.route === 'settings') bindSettings();
}
function refreshLeadsTable() {
  // lightweight: re-render only the table body on search keystrokes (keeps focus)
  const keep = UI.route;
  const scroll = $('#view').scrollTop;
  const html = vLeads();
  const tmp = document.createElement('div'); tmp.innerHTML = html;
  const newTbody = tmp.querySelector('tbody');
  $('#view tbody').innerHTML = newTbody.innerHTML;
  $$('#view [data-open-lead]').forEach(el => el.onclick = (e) => { e.stopPropagation(); openLeadDrawer(el.dataset.openLead); });
  $('#view').scrollTop = scroll;
}
function bindSettings() {
  $('#ag-add').onclick = () => { try { addAgent($('#ag-name').value); render(); toast('Agent added', 'ok'); } catch (e) { toast(e.message, 'bad'); } };
  $$('[data-agent-del]').forEach(el => el.onclick = () => confirmModal('Remove agent?', 'Their leads become unassigned.', 'Remove', () => { removeAgent(el.dataset.agentDel); render(); }));
  $('#src-add').onclick = () => { const n = $('#src-name').value.trim(); if (!n) return toast('Enter a source name', 'bad'); if (!S().sources.includes(n)) S().sources.push(n); Store.save(); render(); };
  $$('[data-src-del]').forEach(el => el.onclick = (e) => { e.preventDefault(); S().sources = S().sources.filter(s => s !== el.dataset.srcDel); Store.save(); render(); });
  $$('[data-seq-add]').forEach(el => el.onclick = () => { (S().sequences[el.dataset.seqAdd] = S().sequences[el.dataset.seqAdd] || []).push({ dayOffset: 1, title: '', channel: 'call' }); render(); });
  $$('[data-seq-del]').forEach(el => el.onclick = () => { S().sequences[el.dataset.seqDel].splice(Number(el.dataset.i), 1); render(); });
  $('#seq-save').onclick = () => {
    $$('[data-seq]').forEach(inp => {
      const seq = S().sequences[inp.dataset.seq]; const step = seq[Number(inp.dataset.i)];
      if (inp.dataset.f === 'dayOffset') step.dayOffset = Math.max(0, Number(inp.value) || 0);
      else step[inp.dataset.f] = inp.value;
    });
    Store.save(); toast('Sequences saved — applies to future stage entries', 'ok');
  };
  $('#bk-export').onclick = () => {
    const blob = new Blob([exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'propdesk-backup-' + todayKey() + '.json'; a.click();
    URL.revokeObjectURL(a.href);
  };
  $('#bk-import').onchange = (e) => {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => { try { importJSON(rd.result); render(); toast('Backup restored', 'ok'); } catch (err) { toast(err.message, 'bad'); } };
    rd.readAsText(f);
  };
  $('#bk-demo').onclick = () => confirmModal('Load demo data?', 'This replaces ALL current data with a sample dataset.', 'Load demo', () => { seedDemo(); render(); toast('Demo data loaded', 'ok'); });
  $('#bk-clear').onclick = () => confirmModal('Clear all data?', 'Everything (leads, properties, timeline, tasks) will be erased.', 'Clear all', () => { Store.reset(); render(); toast('All data cleared', 'warn'); });
  $('#snip-open').onclick = () => window.open('lead-form-snippet.html', '_blank');
  $('#wh-save').onclick = () => { S().webhookUrl = $('#wh-url').value.trim(); Store.save(); toast('Webhook saved', 'ok'); };
}

/* ---------- init ---------- */
function init() {
  Store.load();
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeModal(); closeLeadDrawer(); } });
  render();
}

/* Node.js test exports (browser ignores) */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    Store, blankState, S,
    addProperty, updateProperty, deleteProperty, propById,
    addAgent, removeAgent, nextAgentId, agentById, agentName,
    addLead, updateLead, deleteLead, leadById, moveDeal, dealById, dealForLead,
    setDealProperty, daysInStage, stageOf, STAGES,
    addEvent, timelineFor, logCall, logWhatsapp, logEmail, addNote,
    scheduleVisit, updateVisit, deleteVisit,
    addTask, toggleTask, deleteTask, generateStageTasks, cancelPendingAutoTasks,
    newLeadsBucket, untouched24h, todaysTodo, todaysVisits, leadsPerSource,
    funnel, agentStats, dashStats, exportJSON, importJSON, seedDemo,
    fmtINR, relTime, dayKey, todayKey, addDays,
  };
}
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  document.addEventListener('DOMContentLoaded', init);
}
