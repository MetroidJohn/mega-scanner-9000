// Which of the five Commander brackets a deck fits into, as far as its cards tell. The rules are those of 14 December 2026:
//   magic.wizards.com/en/news/announcements/commander-brackets-beta-update-december-14-2026 and magic.wizards.com/en/formats/commander
// They go by certain cards, not by an average: how many Game Changers there are and of which kind, extra turns, two-card combos and mass land denial. How a deck
// is meant to play counts for more than that, which no list can tell. The next changes are announced for 8 March 2027.
import { COMBOS } from './combos.js';
export const BRACKETS = { 1: 'Exhibition', 2: 'Battlecruiser', 3: 'Clash', 4: 'High-Power', 5: 'Unlimited' }, RULES_OF = 'December 2026';
const list = t => t.split('|');
// The Game Changers in their five categories, as they are on that page. New ones are told by what Scryfall says about a card (`gc`, see entry in deck.js).
const CHANGERS = {
  Disruption: list("Aura Shards|Braids, Cabal Minion|Cyclonic Rift|Drannith Magistrate|Farewell|Fierce Guardianship|Force of Will|Glacial Chasm|Grand Arbiter Augustin IV|Humility|Narset, Parter of Veils|Notion Thief|Opposition Agent|Orcish Bowmasters|Teferi's Protection|Tergrid, God of Fright|The Tabernacle at Pendrell Vale"),
  Tutor: list('Crop Rotation|Demonic Consultation|Demonic Tutor|Enlightened Tutor|Entomb|Gamble|Gifts Ungiven|Imperial Seal|Intuition|Mystical Tutor|Natural Order|Survival of the Fittest|Tainted Pact|Vampiric Tutor|Worldly Tutor'),
  'Resource advantage': list("Bolas's Citadel|Field of the Dead|Griselbrand|Jeska's Will|Mana Drain|Necropotence|Rhystic Study|Seedborn Muse|Smothering Tithe|Sylvan Primordial|The One Ring"),
  'Fast mana': list("Ancient Tomb|Chrome Mox|Gaea's Cradle|Gemstone Caverns|Grim Monolith|Lion's Eye Diamond|Mana Vault|Mishra's Workshop|Mox Amber|Mox Diamond|Mox Opal|Serra's Sanctum"),
  'Combo piece': list("Ad Nauseam|Displacer Kitten|Thassa's Oracle|Underworld Breach"),
};
// Cards that by themselves regularly destroy, exile, bounce or lock four or more lands of each player, or change their mana. The page names only examples
// (Armageddon, Ruination, Sunder, Winter Orb, Blood Moon); the others were picked by that description from those Scryfall's community tagged so.
const DENIAL = list("Apocalypse|Armageddon|Back to Basics|Balancing Act|Bearer of the Heavens|Bend or Break|Blood Moon|Boom|Burning of Xinye|Cataclysm|Catastrophe|Cleansing|Contamination|Death Cloud|Decree of Annihilation|Desolation Angel|Destructive Force|Devastating Dreams|Devastation|Dimensional Breach|Epicenter|Fall of the Thran|Global Ruin|Hall of Gemstone|Harbinger of the Seas|Hokori, Dust Drinker|Impending Disaster|Infernal Darkness|Jokulhaups|Keldon Firebombers|Magus of the Balance|Magus of the Moon|Mana Breach|Mana Vortex|Mist of Stagnation|Myojin of Infinite Rage|Naked Singularity|Obliterate|Overburden|Ravages of War|Razia's Purification|Realm Razer|Restore Balance|Rising Waters|Ritual of Subdual|Ruination|Soulscour|Stasis|Static Orb|Stoneshaker Shaman|Storm Cauldron|Sunder|Sway of the Stars|Tectonic Break|Temporal Distortion|Thoughts of Ruin|Wildfire|Winter Moon|Winter Orb|Worldfire|Worldpurge|Worldslayer|Zhao, the Moon Slayer");
// Those that hit the lands of one color. Nothing official is said about them and the lists of players differ, so they only get a word, and no bracket
const ONE_COLOR = list('Acid Rain|Boil|Boiling Seas|Choke|Conversion|Curse of Marit Lage|Flashfires|Glaciers|Stench of Evil|Tsunami');
const TURNS = list("Alchemist's Gambit|Alrund's Epiphany|Beacon of Tomorrows|Capture of Jingzhou|Chance for Glory|Expropriate|Final Fortune|Ichormoon Gauntlet|Karn's Temporal Sundering|Last Chance|Lighthouse Chronologist|Magistrate's Scepter|Magosi, the Waterveil|Medomai the Ageless|Nexus of Fate|Notorious Throng|Part the Waterveil|Plea for Power|Regenerations Restored|Rise of the Eldrazi|Sage of Hours|Savor the Moment|Search the City|Second Chance|Seedtime|Stitch in Time|Temporal Extortion|Temporal Manipulation|Temporal Mastery|Temporal Trespass|Time Sieve|Time Stretch|Time Warp|Timestream Navigator|Twice Upon a Time|Ugin's Nexus|Walk the Aeons|Wanderwine Prophets|Warrior's Oath|Wormfang Manta");
// Whether a text gives its owner an extra turn, for cards that are newer than the list. Planeswalkers do not count: that page calls Ral Zarek's last ability fine.
export const givesTurn = text => /(^|[.,:\u2014\n"]\s*|\bthen |\byou may |\byou )take (an|two|three|x|that many) extra turns?\b|\btarget player takes (an|two|three) extra turns?\b/im.test(text || '');
const face = c => c.name.split(' // ')[0], kindOf = name => Object.keys(CHANGERS).find(k => CHANGERS[k].includes(name));

// What a card says about the bracket, or null: { what, kind, least }, with the lowest bracket it fits into by itself. One extra turn is fine everywhere.
export function mark(c) {
  const name = face(c), kind = kindOf(name);
  if (DENIAL.includes(name)) return { what: 'Mass land denial', kind: '', least: 5 };
  if (ONE_COLOR.includes(name)) return { what: 'Hits the lands of one color', kind: '', least: 1 };
  if (c.gc ?? !!kind) return { what: 'Game Changer', kind: kind || '', least: kind === 'Fast mana' ? 4 : 3 };
  return c.turn || TURNS.includes(name) ? { what: 'Extra turn', kind: '', least: 2 } : null;
}
// The bracket of a deck: { least, why }, with the reasons as sentences. combo: its owner says that it has a two-card combo.
export function bracketOf(cards, combo = false) {
  const has = what => cards.filter(c => mark(c)?.what === what), named = l => l.map(face).join(', '), many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`, why = [], names = new Set(cards.map(face));
  const changers = has('Game Changer'), fast = changers.filter(c => mark(c).kind === 'Fast mana'), turns = has('Extra turn'), denial = has('Mass land denial'), one = has('Hits the lands of one color'), found = COMBOS.filter(([a, b]) => names.has(a) && names.has(b)), sure = found.filter(c => !c[3]), maybe = found.filter(c => c[3]), say = l => l.map(([a, b, does]) => `${a} and ${b}, ${does[0].toLowerCase()}${does.slice(1)}`).join('; '); let least = 2;
  const need = (n, text) => { least = Math.max(least, n); why.push({ least: n, text }); };
  if (denial.length) need(5, `Mass land denial: ${named(denial)}.`);
  if (changers.length) need(changers.length > 6 ? 5 : changers.length > 3 ? 4 : 3, `${many(changers.length, 'Game Changer')}: ${named(changers)}.`);
  if (fast.length) need(fast.length > 3 ? 5 : 4, `${many(fast.length, 'Game Changer is', 'Game Changers are')} permanent fast mana: ${named(fast)}.`);
  if (sure.length || combo) need(4, sure.length ? `${sure.length === 1 ? 'A two-card combo' : `${sure.length} two-card combos`}: ${say(sure)}.` : 'A two-card combo, as you said.');
  if (maybe.length) need(1, `Maybe a two-card combo: ${say(maybe)}. If you mean to use it, tick the box below.`);
  if (turns.length) need(turns.length > 1 ? 4 : 2, `${many(turns.length, 'extra-turn card')}: ${named(turns)}.${turns.length === 1 ? ' One is fine in every bracket, unless you use it again and again.' : ''}`);
  if (one.length) need(1, `${named(one)}: hits the lands of one color. Many players count that as land denial, so ask at the table.`);
  return { least, why: why.sort((a, b) => b.least - a.least) };
}
