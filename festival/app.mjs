import * as core from './core.mjs';
import { EVENTS, demoCrew, upgrade, STOCK } from './data.mjs';
import { scene, vine } from './art.mjs';

const { fmt, WANT, MUST } = core;
const root = document.getElementById('app');

// ---------- storage: { [crewId]: { crew, me, unsent } } ----------
const KEY = 'meet-at-the-set';
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* start fresh */ }
for (const s of Object.values(saved)) s.crew = upgrade(s.crew);
const persist = () => {
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { toast("Couldn't save on this phone. Send your link so nothing is lost."); }
};

const ui = { crewId: null, tab: 'lineup', day: null, search: '', joining: null, importing: null };
const entry = () => saved[ui.crewId];
const crew = () => entry().crew;
const me = () => crew().members[entry().me];
const newId = (p) => p + [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
const stamp = (prev = 0) => Math.max(Date.now(), prev + 1);

/** Record a change of ours: stamp what changed, remember it hasn't been sent, redraw. */
function changed(thing) {
  thing.t = stamp(thing.t);
  entry().unsent = true;
  persist();
  render();
}

// ---------- DOM helper: text always goes in as text, never as HTML ----------
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter((x) => x != null && x !== false));
  return el;
}
const button = (text, onclick, cls = '', extra = {}) => h('button', { type: 'button', class: cls, onclick, ...extra }, text);
const isMe = (m) => m.id === entry().me;
const names = (l) => [...(l.some(isMe) ? ['You'] : []), ...l.filter((m) => !isMe(m)).map((m) => m.name)].join(', ');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
let toastTimer;
function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.textContent = ''; }, 4000);
}

/** The sunset header every screen shares. */
const banner = (small, title, ...extra) => h('header', { class: 'banner' }, scene(),
  h('div', { class: 'banner-text' }, small && h('p', {}, small), h('h1', {}, title), h('div', { class: 'stripe' }), ...extra), vine());

// ---------- sharing ----------
async function share() {
  const e = entry();
  const sent = JSON.stringify(e.crew);
  const url = `${location.origin}${location.pathname}#c=${await core.encode(e.crew, STOCK)}`;
  try {
    if (navigator.share) await navigator.share({ title: `${e.crew.name}: ${e.crew.festival.name}`, url });
    else { await navigator.clipboard.writeText(url); toast('Link copied. Paste it in your group chat.'); }
  } catch (err) {
    if (err.name === 'AbortError') return;
    prompt('Copy this link and send it to your crew:', url);
  }
  if (JSON.stringify(e.crew) === sent) e.unsent = false;
  persist();
  render();
}

async function openLink() {
  const code = /^#c=(.+)$/.exec(location.hash)?.[1];
  if (!code) return;
  history.replaceState(null, '', location.pathname);
  let incoming;
  try { incoming = upgrade(await core.decode(code, STOCK)); } catch {
    toast('That link is broken or cut short. Ask for it again.');
    return;
  }
  const mine = saved[incoming.id];
  if (mine) {
    const before = JSON.stringify(mine.crew);
    mine.crew = core.merge(mine.crew, incoming);
    ui.crewId = incoming.id;
    ui.joining = null;
    persist();
    toast(before === JSON.stringify(mine.crew) ? 'Already up to date.' : 'Updated with the latest from your crew.');
  } else ui.joining = incoming;
  render();
}

// ---------- screens before a crew is open ----------
function open(c, meId, unsent) {
  saved[c.id] = { crew: c, me: meId, unsent };
  Object.assign(ui, { crewId: c.id, joining: null, day: null, tab: 'lineup', search: '' });
  persist();
  render();
}

function join(existing) {
  const c = ui.joining;
  let id = existing;
  if (!id) {
    const name = document.getElementById('join-name').value.trim();
    if (!name) return toast('Add your name first.');
    id = newId('m-');
    c.members[id] = { id, name, t: stamp(), picks: {} };
  }
  open(c, id, !existing);
}

const joinScreen = () => {
  const c = ui.joining;
  const people = Object.values(c.members);
  return h('div', { class: 'stack' },
    banner(c.festival.name, `Join ${c.name}`),
    h('p', {}, `${plural(people.length, 'person').replace('persons', 'people')} in so far: ${people.map((m) => m.name).join(', ')}`),
    h('form', { class: 'card stack', onsubmit: (e) => { e.preventDefault(); join(); } },
      h('label', {}, 'Your name', h('input', { id: 'join-name', maxlength: 40, autocomplete: 'given-name' })),
      h('button', { class: 'primary' }, 'Join the crew')),
    people.length > 0 && h('div', { class: 'section stack' },
      h('h2', {}, 'Already joined on another phone?'),
      h('div', { class: 'row', style: 'flex-wrap:wrap' }, people.map((m) => button(`I'm ${m.name}`, () => join(m.id))))),
    button('Not now', () => { ui.joining = null; render(); }, 'link'));
};

function create(e) {
  e.preventDefault();
  const f = new FormData(e.target);
  const you = f.get('you').trim();
  if (!you) return toast('Add your name first.');
  const event = EVENTS.find((x) => x.key === f.get('event'));
  const festival = event
    ? { name: event.name, note: event.note, t: stamp(), artists: event.artists() }
    : { name: f.get('custom').trim() || 'Our festival', note: '', t: stamp(), artists: [] };
  const id = newId('m-');
  open({ v: 1, id: newId('c-'), name: f.get('crew').trim() || `${you}'s crew`, festival, meets: {},
    members: { [id]: { id, name: you, t: stamp(), picks: {} } } }, id, true);
  if (!event) { ui.tab = 'crew'; ui.importing = { text: '', complete: false }; render(); }
}

const startScreen = () => {
  const custom = h('label', { hidden: true }, 'Festival name', h('input', { name: 'custom', maxlength: 80 }));
  const crews = Object.values(saved);
  return h('div', { class: 'stack' },
    banner(null, 'Meet at the Set'),
    h('p', { class: 'lead' }, 'Pick who you want to see, find out who else is going, and agree where to meet.'),
    crews.length > 0 && h('div', { class: 'section stack' }, h('h2', {}, 'Your crews'),
      crews.map((s) => button(`${s.crew.name} · ${s.crew.festival.name}`, () => { ui.crewId = s.crew.id; ui.day = null; ui.tab = 'lineup'; render(); }))),
    h('form', { class: 'card stack section', onsubmit: create },
      h('h2', {}, 'Start a crew'),
      h('label', {}, 'Festival', h('select', { name: 'event', onchange: (e) => { custom.hidden = e.target.value !== ''; } },
        EVENTS.map((x) => h('option', { value: x.key }, x.name)), h('option', { value: '' }, 'Another festival (paste the lineup)'))),
      custom,
      h('label', {}, 'Crew name', h('input', { name: 'crew', maxlength: 60 })),
      h('label', {}, 'Your name', h('input', { name: 'you', maxlength: 40, autocomplete: 'given-name' })),
      h('button', { class: 'primary' }, 'Start the crew')),
    !saved['c-demo'] && button('Look around a demo crew', () => { open(demoCrew(), 'm-you', false); ui.tab = 'groups'; render(); }, 'link'),
    h('p', { class: 'dim', style: 'text-align:center' }, 'A fan-made planner. Not affiliated with Coachella or Goldenvoice.'));
};

// ---------- tabs ----------
const inOrder = (a, b) => (a.start ?? 1e9) - (b.start ?? 1e9);
const whenWhere = (a) => [a.start != null && `${fmt(a.start)}–${fmt(a.end)}`, a.stage].filter(Boolean).join(' · ');

function dayBar() {
  const days = core.daysOf(crew());
  if (!days.includes(ui.day)) ui.day = days[0];
  return h('div', { class: 'days' }, days.map((d) =>
    button(d, () => { ui.day = d; render(); }, '', { 'aria-pressed': String(d === ui.day) })));
}
const today = () => crew().festival.artists.filter((a) => a.day === ui.day);

function setPick(id, level) {
  const m = me();
  if (m.picks[id] === level) delete m.picks[id]; else m.picks[id] = level;
  changed(m);
}

function lineupTab() {
  const bar = dayBar();
  const list = h('div');
  const fill = () => {
    const q = core.slug(ui.search);
    const found = today().filter((a) => !ui.search.trim() || core.slug(a.name).includes(q)).sort(inOrder);
    list.replaceChildren(...found.map((a) => {
      const others = core.pickersOf(crew(), a.id).filter((m) => m.id !== entry().me);
      const pick = me().picks[a.id];
      const b = (label, level, cls) => button(label, () => setPick(a.id, level), cls,
        { 'aria-pressed': String(pick === level), 'aria-label': `${label}: ${a.name}`, 'data-key': `${a.id}${level}` });
      return h('div', { class: 'artist row' },
        h('div', { class: 'grow' }, h('h3', {}, a.name),
          h('p', { class: 'dim' }, [whenWhere(a), others.length && names(others)].filter(Boolean).join(' · '))),
        h('div', { class: 'pick' }, b('Want', WANT, 'want'), b('Must', MUST, 'must')));
    }), ...(found.length ? [] : [h('p', { class: 'dim' }, 'No artists here. Add them from the Crew tab.')]));
  };
  fill();
  return [bar,
    crew().festival.note && h('p', { class: 'dim', style: 'margin-bottom:.75rem' }, crew().festival.note),
    h('input', { type: 'search', placeholder: 'Find an artist', 'aria-label': 'Find an artist', value: ui.search, oninput: (e) => { ui.search = e.target.value; fill(); } }),
    list];
}

const SPOTS = ['Ferris wheel', 'Main entrance', 'Back of the crowd, left side', 'Back of the crowd, right side', 'Sound desk', 'Water station by the stage'];

function meetEditor(a, g) {
  const set = (patch) => {
    const old = crew().meets[a.id];
    const m = { spot: '', lead: g.lead, ...old, ...patch, by: me().name, t: old?.t || 0 };
    crew().meets[a.id] = m;
    changed(m);
  };
  const leads = [...new Set([0, 5, 10, 15, 20, 30, 45, 60, g.lead])].sort((x, y) => x - y);
  return h('div', { class: 'fields' },
    h('label', {}, 'Meeting spot', h('input', { list: 'spots', maxlength: 120, value: g.meet?.spot || '', placeholder: 'e.g. Ferris wheel', 'data-key': `spot${a.id}`, onchange: (e) => set({ spot: e.target.value.trim() }) })),
    h('label', {}, 'When', h('select', { 'data-key': `lead${a.id}`, onchange: (e) => set({ lead: +e.target.value }) },
      leads.map((l) => h('option', { value: l, selected: l === g.lead }, a.start == null ? (l ? `${l} min before` : 'At the start') : `${fmt(a.start - l)}`)))));
}

function groupsTab() {
  const bar = dayBar();
  const plans = core.buildPlans(crew());
  const groups = today().map((a) => ({ a, g: core.groupFor(crew(), plans, a) }))
    .filter(({ g }) => g.going.length + g.torn.length > 1)
    .sort((x, y) => inOrder(x.a, y.a) || y.g.going.length - x.g.going.length);
  return [bar,
    h('datalist', { id: 'spots' }, SPOTS.map((s) => h('option', { value: s }))),
    h('div', { class: 'stack' },
      groups.map(({ a, g }) => h('section', { class: 'card stack' },
        h('div', {}, h('h3', {}, a.name), h('p', { class: 'dim' }, whenWhere(a) || 'Set time not out yet')),
        h('p', {}, h('strong', {}, g.going.length ? `${names(g.going)} ` : 'Nobody free '), g.going.length > 0 && h('span', { class: 'dim' }, a.start == null ? (g.going.length > 1 ? 'want to see this' : 'wants to see this') : 'going')),
        g.torn.map(({ member, instead }) => h('p', { class: 'dim' }, `${names([member])} also picked this, but will be at ${instead.map((x) => x.name).join(' and ')}`)),
        g.going.length > 1 && [
          g.together && !g.meet ? h('p', { class: 'meet' }, `You're all at ${g.together.name} before this. Walk over together.`)
            : g.meet?.spot && h('p', { class: 'meet' }, `Meet ${a.start == null ? `${g.lead} min before` : fmt(g.time)} · ${g.meet.spot}`),
          g.late.length > 0 && h('p', { class: 'warn' }, g.late.map((l) => `${names([l.member])} may be late: ${l.prev.name} ends at ${fmt(l.prev.end)}.`).join(' ')),
          meetEditor(a, g)])),
      groups.length === 0 && h('div', { class: 'card stack' }, h('h3', {}, `No groups for ${ui.day || 'any day'} yet`),
        h('p', {}, 'A group appears when two or more of you pick the same artist. Send your crew the link so they can add theirs.'),
        button('Send crew link', share, 'primary')))];
}

function planTab() {
  const bar = dayBar();
  const plans = core.buildPlans(crew());
  const { going, missing } = plans[entry().me][ui.day] || { going: [], missing: [] };
  const untimed = today().filter((a) => a.start == null && me().picks[a.id]);
  return [bar,
    going.map((a) => {
      const g = core.groupFor(crew(), plans, a);
      const others = g.going.filter((m) => m.id !== entry().me);
      const late = g.late.find((l) => l.member.id === entry().me);
      return h('div', { class: 'slot' }, h('div', { class: 'time' }, fmt(a.start)),
        h('div', { class: 'stack', style: 'gap:.4rem' }, h('h3', {}, a.name),
          h('p', { class: 'dim' }, [a.stage, `until ${fmt(a.end)}`, others.length ? `with ${names(others)}` : 'on your own'].filter(Boolean).join(' · ')),
          others.length > 0 && (g.meet?.spot ? h('p', { class: 'meet' }, `Meet ${fmt(g.time)} · ${g.meet.spot}`)
            : g.together ? h('p', { class: 'meet' }, `Walk over together from ${g.together.name}`)
              : button('Set a meeting spot', () => { ui.tab = 'groups'; render(); }, 'link', { style: 'justify-self:start' })),
          late && h('p', { class: 'warn' }, `Tight: ${late.prev.name} ends at ${fmt(late.prev.end)}.`)));
    }),
    missing.length > 0 && h('div', { class: 'section stack' }, h('h2', {}, "Clashes you'll miss"),
      missing.map((x) => h('p', {}, h('strong', {}, x.artist.name), ` at ${fmt(x.artist.start)} overlaps ${x.instead.map((i) => i.name).join(' and ')}`)),
      h('p', { class: 'dim' }, 'To swap, mark the one you prefer as Must in the lineup.')),
    untimed.length > 0 && h('div', { class: 'section stack' }, h('h2', {}, 'Waiting for set times'),
      h('p', {}, untimed.map((a) => a.name).join(', ')),
      h('p', { class: 'dim' }, "Clashes and meeting times are worked out once someone adds the schedule from the Crew tab.")),
    !going.length && !untimed.length && h('p', {}, `You haven't picked anyone for ${ui.day || 'this festival'} yet.`)];
}

function importer() {
  const s = ui.importing;
  const preview = h('div', { class: 'stack', 'aria-live': 'polite' });
  const check = () => {
    const { rows, errors } = core.parseLineup(s.text);
    const timed = rows.filter((r) => r.start != null).length;
    preview.replaceChildren(
      ...(s.text.trim() ? [h('p', {}, `Found ${plural(rows.length, 'artist')}, ${timed} with set times.`)] : []),
      ...errors.slice(0, 5).map((e) => h('p', { class: 'warn' }, e)),
      ...(errors.length > 5 ? [h('p', { class: 'dim' }, `and ${errors.length - 5} more problems`)] : []));
    return { rows, errors };
  };
  const save = () => {
    const { rows, errors } = check();
    if (!rows.length) return toast('Nothing to add yet.');
    if (errors.length && !confirm(`${plural(errors.length, 'line')} will be skipped. Save the rest?`)) return;
    const f = crew().festival;
    f.artists = core.applyLineup(f.artists, rows, { complete: s.complete });
    ui.importing = null;
    ui.tab = 'lineup';
    changed(f);
    toast('Lineup updated.');
  };
  const el = h('div', { class: 'card stack' }, h('h2', {}, 'Update lineup'),
    h('p', { class: 'dim' }, 'Start each day with its name, then one artist per line. Add the stage and time when you have them. Existing picks are kept.'),
    h('textarea', { 'aria-label': 'Lineup', value: s.text, placeholder: 'Friday\nDua Lipa\nPeggy Gou | Sahara | 8:30pm-9:20pm', oninput: (e) => { s.text = e.target.value; check(); } }),
    h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: s.complete, onchange: (e) => { s.complete = e.target.checked; } }), 'This is the full lineup: remove artists not listed'),
    preview,
    h('div', { class: 'row' }, button('Save lineup', save, 'primary'), button('Cancel', () => { ui.importing = null; render(); })));
  check();
  return el;
}

const crewTab = () => [h('div', { class: 'stack section' },
  h('div', { class: 'card stack' }, h('h2', {}, "Who's in"),
    Object.values(crew().members).map((m) => h('div', { class: 'row' },
      h('strong', { class: 'grow' }, m.id === entry().me ? `${m.name} (you)` : m.name),
      h('span', { class: 'dim' }, plural(Object.keys(m.picks).length, 'pick')))),
    button('Send crew link', share, 'primary'),
    h('p', { class: 'dim' }, 'There is no live sync yet. The link carries the plan as you see it: send it after you change something, and open the ones your friends send. Anyone with the link can see names and picks.')),
  ui.importing ? importer() : h('div', { class: 'card stack' }, h('h2', {}, crew().festival.name),
    crew().festival.note && h('p', { class: 'dim' }, crew().festival.note),
    h('p', {}, `${plural(crew().festival.artists.length, 'artist')}, ${crew().festival.artists.filter((a) => a.start != null).length} with set times`),
    button('Update lineup or set times', () => { ui.importing = { text: '', complete: false }; render(); })),
  button('Remove this crew from my phone', () => {
    if (!confirm(`Remove ${crew().name} from this phone? Anything you haven't sent will be lost.`)) return;
    delete saved[ui.crewId]; ui.crewId = null; persist(); render();
  }, 'link'))];

const TABS = { lineup: ['Lineup', lineupTab], groups: ['Groups', groupsTab], plan: ['My plan', planTab], crew: ['Crew', crewTab] };

const crewScreen = () => [
  banner(crew().festival.name, crew().name,
    button('All crews', () => { ui.crewId = null; ui.importing = null; render(); }, 'link')),
  entry().unsent && ui.tab !== 'crew' && h('div', { class: 'warn unsent' }, "Your crew hasn't seen your latest changes.", button('Send', share)),
  ...TABS[ui.tab][1](),
  h('nav', { class: 'tabs' }, h('div', {}, Object.entries(TABS).map(([k, [label]]) =>
    button(label, () => { ui.tab = k; ui.importing = null; render(); scrollTo(0, 0); }, '', { 'aria-current': k === ui.tab ? 'page' : null }))))];

function render() {
  const focus = document.activeElement?.dataset?.key; // keep keyboard position across redraws
  const view = ui.joining ? joinScreen() : ui.crewId && saved[ui.crewId] ? crewScreen() : startScreen();
  root.replaceChildren(...[view].flat(3).filter(Boolean));
  if (focus) root.querySelector(`[data-key="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
}

addEventListener('hashchange', openLink);
render();
openLink();
navigator.serviceWorker?.register('sw.js').catch(() => {});
