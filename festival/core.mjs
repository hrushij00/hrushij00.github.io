// Pure logic: no DOM, no storage. Tested by core.test.mjs.
//
// Times are minutes after midnight of the festival day. Sets after midnight keep
// counting up (1:00am = 1500), so a night always sorts in the order it happens.

export const WANT = 1;
export const MUST = 2;
const LATE_NIGHT = 6 * 60; // anything before 6am belongs to the night before
const WALK = 10; // minutes allowed for getting from one stage to another
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const slug = (s) =>
  s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'x';

export function fmt(min) {
  if (min == null) return 'TBA';
  const h = Math.floor(min / 60) % 24;
  return `${h % 12 || 12}:${String(min % 60).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`;
}

// ---------- lineup import ----------

const TIME = String.raw`(\d{1,2})(?::(\d{2}))?\s*([ap]m)?`;
const RANGE = new RegExp(`^${TIME}\\s*(?:-|–|—|to)\\s*${TIME}$`, 'i');

export function parseRange(text) {
  const m = RANGE.exec(text.trim());
  if (!m) return null;
  const clock = (h, mm, ap) => {
    h = +h; mm = +(mm || 0);
    if (mm > 59 || h > (ap ? 12 : 24) || (ap && h === 0)) return NaN;
    if (ap) h = (h % 12) + (ap.toLowerCase() === 'pm' ? 12 : 0);
    return (h % 24) * 60 + mm;
  };
  const night = (t) => (t < LATE_NIGHT ? t + 1440 : t);
  const endAp = m[6] || m[3];
  let start = night(clock(m[1], m[2], m[3] || m[6]));
  let end = night(clock(m[4], m[5], endAp));
  // "11:30-12:20am" and "11-12:30pm": the first time is in the other half of the day.
  if (!m[3] && m[6] && (end <= start || end - start > 360)) {
    start = night(clock(m[1], m[2], m[6].toLowerCase() === 'am' ? 'pm' : 'am'));
  }
  return end > start ? { start, end } : null;
}

const DATE = String.raw`(?:[a-z]{3,9}\.?\s*\d{1,2}(?:st|nd|rd|th)?|\d{1,2}\/\d{1,2})(?:,?\s*\d{4})?`;
const DAY = new RegExp(`^(mon|tue(?:s)?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?[,:]?\\s*(?:${DATE})?:?$`, 'i');

export function parseDay(text) {
  const m = DAY.exec(text.trim());
  return m ? DAYS.find((d) => d.toLowerCase().startsWith(m[1].slice(0, 3).toLowerCase())) : null;
}

/** Text to rows. Accepts day headings, one artist per line, or "Artist | Stage | 8:30pm-9:20pm". */
export function parseLineup(text) {
  const rows = [], errors = [];
  let day = null;
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/\t/g, '|').trim();
    if (!line) return;
    const fail = (why) => errors.push(`Line ${i + 1}: ${why}`);
    if (parseDay(line)) { day = parseDay(line); return; }

    if (line.includes('|')) {
      let rowDay = day, time = null;
      const rest = [];
      for (const cell of line.split('|').map((c) => c.trim()).filter(Boolean)) {
        if (/^\d.*\d.*(-|–|—|to)/i.test(cell) && RANGE.test(cell)) {
          time = parseRange(cell);
          if (!time) return fail(`can't read the time "${cell}"`);
        } else if (parseDay(cell)) rowDay = parseDay(cell);
        else rest.push(cell);
      }
      if (!rest.length) return fail('no artist name');
      if (rest.length > 2) return fail(`can't tell what "${rest[2]}" is. Times need a start and an end, like 8:30pm-9:20pm`);
      if (!rowDay) return fail(`no day for "${rest[0]}"`);
      rows.push({ name: rest[0], day: rowDay, stage: rest[1] || '', start: time?.start ?? null, end: time?.end ?? null });
      return;
    }
    // Two or more commas reads as a pasted list. One comma is probably a name (Tyler, The Creator).
    const list = (line.match(/,/g) || []).length >= 2 ? /[,•·]/ : /[•·]/;
    for (const name of line.split(list).map((s) => s.trim()).filter(Boolean)) {
      if (!day) { fail(`no day for "${name}"`); continue; }
      rows.push({ name, day, stage: '', start: null, end: null });
    }
  });
  return { rows, errors };
}

/**
 * Fold rows into a lineup. Artists are matched by name and keep their id, so picks made
 * when only the lineup was known survive the set times being added later.
 */
export function applyLineup(artists, rows, { complete = false } = {}) {
  const out = artists.map((a) => ({ ...a }));
  const used = new Set();
  for (const row of rows) {
    const base = slug(row.name);
    const same = out.filter((a) => slug(a.name) === base);
    if (row.start == null && same.some((a) => used.has(a.id) && a.day === row.day)) continue;
    const free = same.filter((a) => !used.has(a.id));
    const playsBothDays = rows.some((r) => r !== row && slug(r.name) === base && r.day !== row.day);
    let hit = free.find((a) => a.day === row.day) || (!playsBothDays && free.length === 1 ? free[0] : null);
    if (!hit) {
      let id = `a-${base}`;
      for (let n = 2; out.some((a) => a.id === id); n++) id = `a-${base}-${n}`;
      hit = { id, name: row.name, day: row.day, stage: '', start: null, end: null };
      out.push(hit);
    }
    if (hit.day !== row.day) { hit.start = null; hit.end = null; }
    hit.day = row.day;
    if (row.stage) hit.stage = row.stage;
    if (row.start != null) { hit.start = row.start; hit.end = row.end; }
    used.add(hit.id);
  }
  return complete ? out.filter((a) => used.has(a.id)) : out;
}

export const daysOf = (crew) =>
  [...new Set(crew.festival.artists.map((a) => a.day))].sort((a, b) => dayOrder(a) - dayOrder(b));
// Festivals that run into Monday start the week on Tuesday or later.
const dayOrder = (d) => (DAYS.indexOf(d) + 6) % 7;

// ---------- schedule ----------

export const pickersOf = (crew, id) => Object.values(crew.members).filter((m) => m.picks[id]);

/**
 * The best clash-free day for one person: must-sees first, then as many wants as fit,
 * with ties going to the set more friends picked. (Weighted interval scheduling.)
 */
export function planDay(crew, member, day) {
  const sets = crew.festival.artists
    .filter((a) => a.day === day && a.start != null && member.picks[a.id])
    .sort((a, b) => a.end - b.end || a.start - b.start);
  const weight = (a) =>
    (member.picks[a.id] === MUST ? 10000 : 100) + Math.min(pickersOf(crew, a.id).length - 1, 50);
  const best = [{ w: 0, list: [] }];
  sets.forEach((a, i) => {
    let j = i;
    while (j > 0 && sets[j - 1].end > a.start) j--;
    const take = best[j].w + weight(a);
    best.push(take > best[i].w ? { w: take, list: [...best[j].list, a] } : best[i]);
  });
  const going = best[sets.length].list;
  const missing = sets.filter((a) => !going.includes(a)).map((a) => ({
    artist: a,
    instead: going.filter((g) => g.start < a.end && a.start < g.end),
  }));
  return { going, missing };
}

export function buildPlans(crew) {
  const plans = {};
  for (const m of Object.values(crew.members)) {
    plans[m.id] = {};
    for (const d of daysOf(crew)) plans[m.id][d] = planDay(crew, m, d);
  }
  return plans;
}

/** Everything about one artist's group: who is really going, who is torn, where and when to meet. */
export function groupFor(crew, plans, artist) {
  const going = [], torn = [];
  for (const m of pickersOf(crew, artist.id)) {
    const missed = plans[m.id][artist.day]?.missing.find((x) => x.artist.id === artist.id);
    if (missed) torn.push({ member: m, instead: missed.instead });
    else going.push(m);
  }
  const before = (m) => plans[m.id][artist.day].going.filter((a) => a.end <= artist.start).at(-1);
  const freeAt = (prev) => prev.end + (prev.stage && prev.stage === artist.stage ? 0 : WALK);
  const lateFor = (lead) => artist.start == null ? [] : going
    .map((member) => ({ member, prev: before(member) }))
    .filter(({ prev }) => prev && freeAt(prev) > artist.start - lead);

  const suggestedLead = [15, 10, 5, 0].find((l) => !lateFor(l).length) ?? 0;
  const meet = crew.meets[artist.id] || null;
  const lead = meet ? meet.lead : suggestedLead;
  // If everyone is walking over from the same set there is nothing to arrange.
  let together = null;
  if (artist.start != null && going.length > 1) {
    const prev = before(going[0]);
    if (prev && artist.start - prev.end <= 60 && going.every((m) => before(m)?.id === prev.id)) together = prev;
  }
  return {
    going, torn, meet, lead, together, suggestedLead,
    time: artist.start == null ? null : artist.start - lead,
    late: lateFor(lead),
  };
}

// ---------- sharing ----------

/** Rebuild an untrusted crew field by field. Links come from chat, so nothing is taken on trust. */
export function clean(x) {
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const num = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
  const stamp = (v) => num(v, 0, Date.now() + 864e5) ?? 0; // no far-future stamp can win forever
  const isId = (v, p) => typeof v === 'string' && v.startsWith(p) && /^[a-z]-[\p{L}\p{N}-]{1,80}$/u.test(v);
  const list = (v) => (Array.isArray(v) ? v : []);
  if (!x || typeof x !== 'object' || x.v !== 1 || !isId(x.id, 'c-')) throw new Error('Not a crew link');

  const f = x.festival || {};
  const artists = list(f.artists).slice(0, 1000)
    .filter((a) => a && isId(a.id, 'a-') && str(a.name, 80) && DAYS.includes(a.day))
    .map((a) => {
      const start = num(a.start, 0, 2880), end = num(a.end, 0, 2880);
      const timed = start != null && end != null && end > start;
      return { id: a.id, name: str(a.name, 80), day: a.day, stage: str(a.stage, 60),
        start: timed ? start : null, end: timed ? end : null };
    });
  const crew = {
    v: 1, id: x.id, name: str(x.name, 60) || 'Crew', members: {}, meets: {},
    festival: { name: str(f.name, 80) || 'Festival', note: str(f.note, 300), t: stamp(f.t), artists },
  };
  for (const m of Object.values(x.members || {}).slice(0, 100)) {
    if (!m || !isId(m.id, 'm-')) continue;
    const picks = {};
    for (const [id, p] of Object.entries(m.picks || {}).slice(0, 1000)) {
      if (isId(id, 'a-') && (p === WANT || p === MUST)) picks[id] = p;
    }
    crew.members[m.id] = { id: m.id, name: str(m.name, 40) || 'Someone', t: stamp(m.t), picks };
  }
  for (const [id, m] of Object.entries(x.meets || {}).slice(0, 1000)) {
    if (m && isId(id, 'a-')) {
      crew.meets[id] = { spot: str(m.spot, 120), lead: num(m.lead, 0, 180) ?? 15, by: str(m.by, 40), t: stamp(m.t) };
    }
  }
  return crew;
}

/** Combine two copies of a crew. Newest wins for each person, each meetup and the lineup separately. */
export function merge(a, b) {
  const newer = (p, q) => {
    if (!p || !q) return p || q;
    if (p.t !== q.t) return p.t > q.t ? p : q;
    return JSON.stringify(p) >= JSON.stringify(q) ? p : q; // same on every phone
  };
  const each = (p, q) => Object.fromEntries(
    [...new Set([...Object.keys(p), ...Object.keys(q)])].sort().map((k) => [k, newer(p[k], q[k])]));
  return { ...a, festival: newer(a.festival, b.festival), members: each(a.members, b.members), meets: each(a.meets, b.meets) };
}

const pipe = async (bytes, stream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

/**
 * `stock` maps a key to a lineup every copy of the app already has. A crew using one
 * unchanged sends the key instead of the artists, which keeps links short enough for chat apps.
 */
export async function encode(crew, stock = {}) {
  const mine = JSON.stringify(crew.festival.artists);
  const use = Object.keys(stock).find((k) => JSON.stringify(stock[k]) === mine);
  const out = use ? { ...crew, festival: { ...crew.festival, artists: undefined, use } } : crew;
  const z = await pipe(new TextEncoder().encode(JSON.stringify(out)), new CompressionStream('deflate-raw'));
  let s = '';
  for (const b of z) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function decode(code, stock = {}) {
  if (code.length > 200000) throw new Error('Link too long');
  const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  const json = await pipe(Uint8Array.from(bin, (c) => c.charCodeAt(0)), new DecompressionStream('deflate-raw'));
  const x = JSON.parse(new TextDecoder().decode(json));
  if (x?.festival?.use) {
    if (!Object.hasOwn(stock, x.festival.use)) throw new Error('Unknown lineup');
    x.festival.artists = stock[x.festival.use];
  }
  return clean(x);
}
