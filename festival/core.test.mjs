// Run with: node --test festival/core.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from './core.mjs';
import { demoCrew, EVENTS, upgrade, STOCK } from './data.mjs';

const byName = (crew, n) => crew.festival.artists.find((a) => a.name === n);
const names = (l) => l.map((x) => x.name);

test('time ranges, including past midnight and shared am/pm', () => {
  const r = (s) => { const x = c.parseRange(s); return x && [c.fmt(x.start), c.fmt(x.end)]; };
  assert.deepEqual(r('8:30pm-9:20pm'), ['8:30pm', '9:20pm']);
  assert.deepEqual(r('8:30 – 9:20 PM'), ['8:30pm', '9:20pm']);
  assert.deepEqual(r('11:30-12:20am'), ['11:30pm', '12:20am']);
  assert.deepEqual(r('11-12:30pm'), ['11:00am', '12:30pm']);
  assert.deepEqual(r('20:30-21:20'), ['8:30pm', '9:20pm']);
  assert.ok(c.parseRange('11:45pm-1:00am').start < 1440 && c.parseRange('11:45pm-1:00am').end === 1500);
  assert.equal(r('9pm-8pm'), null);
  assert.equal(r('13pm-14pm'), null);
  assert.equal(r('8:75pm-9pm'), null);
});

test('lineup text: headings, lists, tables, awkward names', () => {
  const { rows, errors } = c.parseLineup('Friday, April 9\nTyler, The Creator\nA, B, C\nSaturday:\nFriday Pilots Club\nX\tMojave\t1:00pm-1:45pm\nSun | Y | Gobi');
  assert.deepEqual(errors, []);
  assert.deepEqual(rows.map((r) => `${r.day}/${r.name}`),
    ['Friday/Tyler, The Creator', 'Friday/A', 'Friday/B', 'Friday/C', 'Saturday/Friday Pilots Club', 'Saturday/X', 'Sunday/Y']);
  assert.equal(rows[5].stage, 'Mojave');
  assert.equal(c.parseLineup('Nobody').errors.length, 1);
  assert.equal(c.parseLineup('Friday\nA | Gobi | 8:30pm').errors.length, 1);
});

test('adding set times later keeps ids, so picks survive', () => {
  const before = EVENTS[0].artists();
  const after = c.applyLineup(before, c.parseLineup('Friday\ndua lipa | Main | 11:20pm-12:50am').rows);
  assert.equal(after.length, before.length);
  assert.equal(after[0].id, before[0].id);
  assert.equal(after[0].end, 1490);
  const reimported = c.applyLineup(after, c.parseLineup('Friday\nDua Lipa').rows);
  assert.equal(reimported[0].end, 1490);
});

test('moved days, two-day artists and complete imports', () => {
  const a = c.applyLineup([], c.parseLineup('Friday\nA\nB').rows);
  const moved = c.applyLineup(a, c.parseLineup('Saturday\nA').rows);
  assert.deepEqual([moved.length, moved[0].day], [2, 'Saturday']);
  const both = c.applyLineup([], c.parseLineup('Friday\nA\nSaturday\nA').rows);
  assert.equal(new Set(both.map((x) => x.id)).size, 2);
  assert.deepEqual(names(c.applyLineup(a, c.parseLineup('Friday\nB').rows, { complete: true })), ['B']);
});

test('plan: must-see beats wants, no overlaps, clash is reported', () => {
  const crew = demoCrew();
  const you = c.planDay(crew, crew.members['m-you'], 'Friday');
  assert.deepEqual(names(you.going), ['Paper Lanterns', 'Mira Sol', 'Velvet Static', 'The Long Weekend']);
  assert.equal(you.missing[0].artist.name, 'Night Bus');
  assert.deepEqual(names(you.missing[0].instead), ['Mira Sol']);
});

test('plan matches brute force on random schedules', () => {
  let seed = 7;
  const rnd = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let run = 0; run < 200; run++) {
    const artists = Array.from({ length: 9 }, (_, i) => {
      const start = 600 + rnd(40) * 10;
      return { id: `a-${i}`, name: `${i}`, day: 'Friday', stage: '', start, end: start + 30 + rnd(6) * 10 };
    });
    const m = { id: 'm-x', name: 'x', t: 1, picks: Object.fromEntries(artists.map((a) => [a.id, 1 + rnd(2)])) };
    const score = (l) => l.reduce((s, a) => s + (m.picks[a.id] === 2 ? 10000 : 100), 0);
    const ok = (l) => l.every((a, i) => l.every((b, j) => i === j || a.end <= b.start || b.end <= a.start));
    let best = 0;
    for (let bits = 0; bits < 512; bits++) {
      const l = artists.filter((_, i) => bits & (1 << i));
      if (ok(l)) best = Math.max(best, score(l));
    }
    const { going } = c.planDay({ festival: { artists }, members: { 'm-x': m }, meets: {} }, m, 'Friday');
    assert.ok(ok(going));
    assert.equal(score(going), best);
  }
});

test('group: splits going from torn, flags people who cannot make the meetup', () => {
  const crew = demoCrew();
  const g = () => c.groupFor(crew, c.buildPlans(crew), byName(crew, 'Velvet Static'));
  assert.deepEqual(names(g().going), ['Alex', 'Priya', 'Leo']);
  assert.equal(g().torn[0].member.name, 'Sam');
  assert.equal(g().lead, 0); // Leo's set ends 8:00, plus a 10 minute walk
  crew.meets[byName(crew, 'Velvet Static').id] = { spot: 'x', lead: 15, by: '', t: 2 };
  assert.deepEqual(g().late.map((l) => l.member.name), ['Leo']);
});

test('group works before set times exist, and spots shared previous sets', () => {
  const crew = demoCrew();
  const a = byName(crew, 'Mira Sol');
  a.start = a.end = null;
  const g = c.groupFor(crew, c.buildPlans(crew), a);
  assert.deepEqual([g.going.length, g.time], [3, null]);
  const two = demoCrew();
  for (const id of ['m-sam', 'm-priya', 'm-leo']) two.members[id].picks = {};
  two.members['m-sam'].picks = { ...two.members['m-you'].picks };
  assert.equal(c.groupFor(two, c.buildPlans(two), byName(two, 'The Long Weekend')).together.name, 'Velvet Static');
});

test('share link round trip and order-independent merge', async () => {
  const base = demoCrew();
  assert.deepEqual(await c.decode(await c.encode(base)), base);
  const x = demoCrew(), y = demoCrew();
  x.members['m-sam'] = { ...x.members['m-sam'], t: 5, picks: {} };
  y.members['m-new'] = { id: 'm-new', name: 'New', t: 3, picks: {} };
  assert.deepEqual(c.merge(x, y), c.merge(y, x));
  const m = c.merge(c.merge(base, y), x);
  assert.deepEqual([Object.keys(m.members).length, m.members['m-sam'].picks], [5, {}]);
});

test('hostile or broken links are rejected or stripped', async () => {
  await assert.rejects(c.decode('garbage!!'));
  assert.throws(() => c.clean({ v: 1, id: '__proto__' }));
  const bad = demoCrew();
  bad.festival.t = 9e15;
  bad.festival.artists.push({ id: 'constructor', name: 'x', day: 'Friday' }, { id: 'a-z', name: 'z', day: 'Friday', start: 9, end: 2 });
  const ok = c.clean(bad);
  assert.equal(ok.festival.t, 0);
  assert.equal(ok.festival.artists.at(-1).start, null);
  assert.ok(!ok.festival.artists.some((a) => a.id === 'constructor'));
});

test('full Coachella lineup: every act once, on its day', () => {
  const a = EVENTS[0].artists();
  const count = (d) => a.filter((x) => x.day === d).length;
  assert.deepEqual([count('Friday'), count('Saturday'), count('Sunday')], [55, 52, 49]);
  assert.equal(new Set(a.map((x) => x.id)).size, 156);
});

test('crews with the old partial lineup get the full one and keep picks and set times', () => {
  const old = demoCrew();
  old.festival = {
    name: EVENTS[0].name, t: 50,
    note: 'Partial lineup from press coverage; check names and days against coachella.com. Set times are not out yet.',
    artists: c.applyLineup([], c.parseLineup('Friday\nZara Larsson | Main | 7:00pm-8:00pm\nMadonna').rows),
  };
  old.members['m-you'].picks = { 'a-madonna': 2 };
  const up = upgrade(old);
  assert.equal(up.festival.artists.length, 156);
  assert.equal(byName(up, 'Zara Larsson').start, 1140);
  assert.ok(up.festival.artists.some((x) => x.id === 'a-madonna'));
  assert.deepEqual(upgrade(up), up);
  assert.deepEqual(c.merge(up, old).festival, up.festival);
});

test('an unchanged stock lineup travels as a key, an edited one in full', async () => {
  const crew = { ...demoCrew(), meets: {} };
  crew.festival = { ...crew.festival, artists: EVENTS[0].artists() };
  const link = await c.encode(crew, STOCK);
  assert.ok(link.length < 1000, `${link.length}`);
  assert.deepEqual(await c.decode(link, STOCK), c.clean(crew));
  await assert.rejects(c.decode(link, {}));
  crew.festival.artists[0].stage = 'Main';
  assert.deepEqual(await c.decode(await c.encode(crew, STOCK), STOCK), c.clean(crew));
});
