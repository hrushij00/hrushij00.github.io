import { applyLineup, parseLineup, MUST, WANT } from './core.mjs';

const lineup = (text) => applyLineup([], parseLineup(text).rows);

// Announced names gathered from press coverage in Nov 2026, NOT the full poster (~160 acts).
// Paste the rest in through Crew > Update lineup, or add it here.
const COACHELLA = `
Friday
Dua Lipa
Madonna
Zara Larsson
Steve Lacy
JISOO
Kehlani
Leon Thomas
Diljit Dosanjh
Peggy Gou
Giorgio Moroder
Social Distortion
Saturday
Tame Impala
Phoebe Bridgers
Weezer
Tiësto
Martin Garrix
Role Model
Adéla
Måneskin
Robyn
Magdalena Bay
Sunday
SZA
Don Toliver
Dom Dolla
Kygo
The Neighbourhood
Becky G
Tove Lo
Empire of the Sun
Jorja Smith
`;
const note = 'Partial lineup from press coverage; check names and days against coachella.com. Set times are not out yet.';

export const EVENTS = [
  { key: 'coachella-w1', name: 'Coachella 2027, weekend 1 (Apr 9–11)', note, artists: () => lineup(COACHELLA) },
  { key: 'coachella-w2', name: 'Coachella 2027, weekend 2 (Apr 16–18)', note, artists: () => lineup(COACHELLA) },
];

/** Invented festival, artists and friends, so every feature can be seen before real set times exist. */
export function demoCrew() {
  const artists = lineup(`
Friday
Paper Lanterns | Dune Stage | 5:00pm-5:50pm
Cold Harbor | Grove Tent | 5:30pm-6:20pm
Mira Sol | Main Stage | 6:30pm-7:30pm
Night Bus | Grove Tent | 7:00pm-8:00pm
Velvet Static | Dune Stage | 8:10pm-9:10pm
Juno Park | Main Stage | 8:30pm-9:30pm
The Long Weekend | Main Stage | 10:00pm-11:30pm
DJ Marmalade | Grove Tent | 11:45pm-1:00am
Saturday
Tidepool | Dune Stage | 4:30pm-5:20pm
Glasshouse | Grove Tent | 6:00pm-7:00pm
Oro | Main Stage | 6:30pm-7:40pm
Saint Avenue | Dune Stage | 8:00pm-9:00pm
Hologram Heart | Main Stage | 9:30pm-11:00pm
`);
  const id = (name) => artists.find((a) => a.name === name).id;
  const who = (key, name, must, want) => ({
    id: `m-${key}`, name, t: 1,
    picks: Object.fromEntries([...want.map((n) => [id(n), WANT]), ...must.map((n) => [id(n), MUST])]),
  });
  const members = [
    who('you', 'Alex', ['Mira Sol', 'The Long Weekend', 'Oro'], ['Paper Lanterns', 'Night Bus', 'Velvet Static', 'Hologram Heart']),
    who('sam', 'Sam', ['Mira Sol', 'Juno Park'], ['Cold Harbor', 'Velvet Static', 'The Long Weekend', 'Oro']),
    who('priya', 'Priya', ['Velvet Static', 'Hologram Heart'], ['Paper Lanterns', 'Mira Sol', 'The Long Weekend', 'Glasshouse']),
    who('leo', 'Leo', ['Night Bus', 'DJ Marmalade'], ['Cold Harbor', 'Velvet Static', 'The Long Weekend', 'Saint Avenue']),
  ];
  return {
    v: 1, id: 'c-demo', name: 'Demo crew',
    festival: { name: 'Mirage Fest', note: 'Demo: the festival, artists and friends are made up.', t: 1, artists },
    members: Object.fromEntries(members.map((m) => [m.id, m])),
    meets: { [id('Mira Sol')]: { spot: 'Ferris wheel, by the ticket booth', lead: 15, by: 'Sam', t: 1 } },
  };
}
