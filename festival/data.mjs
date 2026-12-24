import { applyLineup, parseLineup, MUST, WANT } from './core.mjs';

const lineup = (text) => applyLineup([], parseLineup(text).rows);

// Artists and days from the lineup feed behind coachella.com/lineup, read 24 Dec 2026.
// Both weekends have the same bill. The feed's set times are still placeholders, so none are used.
// Headliners first, then alphabetical.
const COACHELLA = `
Friday
Dua Lipa
Daddy Yankee
Madonna
American Football
Angine De Poitrine
Anni Noya
ATARASHII GAKKO!
Bea Miller
Bella Kay
CHRIS STASSY presents LINGER AV
Close Friends Only
Diljit Dosanjh
Disco Dom
Drain Gang
Eli
Fetty Wap
Franky Rizardo
Gang of Youths
Giorgio Moroder
Haute & Freddy
Jackie Hollander
Jacob Lusk
Jamback x Marsolo
JISOO
Kehlani
Kelela
La Dispute
Las Petunias
LEENALCHI
Leon Thomas
Love Spells
mary in the junkyard
Mike D 5D
Milo J
MPH
Nettspend
Nirosta Steel
Obskür
Peggy Gou
Pinegrove
Rafael
Ragie Ban
SG Lewis
Snow Strippers
Social Distortion
Solid Grooves
Steve Lacy
The Damned
The Hellp
The Womack Sisters
This Is Lorelei
Vintage Culture
Violet Grohl
xaviersobased
Zara Larsson
Saturday
Tame Impala
ADÉLA
Apollonia
Bad Gyal
Barry Can't Swim
Basement
Bassvictim
Beltran
Boy Harsher
Brutalismus 3000
Charlotte de Witte
Cloonee
Dream Boat
ear
Enigma
First Day Back
Getdown Services
Good Neighbours
Jimi Jules
KI/KI
Kolter x Sidney Charles
La Texana
Leon Bridges
Los Pibes Chorros
LuSiD
Magdalena Bay
Måneskin
Mariah the Scientist
Martin Garrix
Mathame
Murda Beatz
NCT
no na
Odeal
OMRI.
Phoebe Bridgers
Robyn
Role Model
rommulas
SB19
Solomun
Tiësto
Tiffany Day
Twin Tribes
Twisted Teens
underscores
Underworld
Vandelux
Villanelle
Volkoder
Weezer
Zimmer90
Sunday
SZA
Adam Ten
After
AKRIILA
Amelie Lens x Sara Landry
Ayra Starr
BABYMONSTER
Becky G
BOLO
Boris Brejcha
Caroline Polachek
Chanel Beads
Chase & Status
ChaseWest
Dinner Party
DJ Habibeats
DOM DOLLA
Don Toliver
Empire of the Sun
EsDeeKid
Fat Dog
Florence Road
Four Tet
Freddie Gibbs
Genesis Owusu
Jakob Nowell and THE CASTLE
Jazzy
Jorja Smith
Joshua Slone
Julia Wolf
Klave Efectiva
Kygo
Lambrini Girls
Marten Lou x Alex Wann
MUNA
Odd Mob
Omar+
Pennywise
Remi Wolf
Shygirl
Silva Bumpa
Talón
The Avalanches
The Mainliners
The Neighbourhood
Tove Lo
TUL8TE
Victoria Monét
Zack Fox
`;
const note = 'Lineup from coachella.com, Dec 24, 2026. Set times are not out yet.';
// Crews started before the full lineup was added still carry this note.
const OLD_NOTE = 'Partial lineup from press coverage; check names and days against coachella.com. Set times are not out yet.';

export const EVENTS = [
  { key: 'coachella-w1', name: 'Coachella 2027, weekend 1 (Apr 9–11)', note, artists: () => lineup(COACHELLA) },
  { key: 'coachella-w2', name: 'Coachella 2027, weekend 2 (Apr 16–18)', note, artists: () => lineup(COACHELLA) },
];

// Links refer to this by key. If the lineup changes, add a new key and keep this one,
// or links already sent will stop opening.
export const STOCK = { 'coachella-2027-dec': lineup(COACHELLA) };

/** Give a crew that started with the partial lineup the full one, keeping its picks. */
export function upgrade(crew) {
  const f = crew.festival;
  if (f.note !== OLD_NOTE || !EVENTS.some((e) => e.name === f.name)) return crew;
  const artists = applyLineup(f.artists, parseLineup(COACHELLA).rows);
  // One tick newer than the old copy: every phone gets the same result, and real edits still win.
  return { ...crew, festival: { ...f, artists, note, t: f.t + 1 } };
}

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
