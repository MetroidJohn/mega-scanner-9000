// Search terms about the printing and the rest: set, number, rarity, formats, dates, prices, language, frame, and the many words after is: and has:
// What they find was compared with what Scryfall finds, on thirteen sets and on all lands there are.
import { fold } from './query.js';

const flat = s => fold(s).replace(/[^a-z0-9]/g, ''); // draft_innovation, "draft innovation" and Draft-Innovation are the same
const has = (list, ...words) => words.some(w => list?.includes(w)); // facts.js leaves empty lists out
const either = l => `${l.slice(0, -1).join(', ')} or ${l.at(-1)}`;
const CMP = { ':': (a, b) => a === b, '=': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b };
// For what a card is or is not, like a frame: there is no more or less of it. `make` gets the value in small letters, and the term.
const plainly = make => t => {
  const test = make(flat(t.value), t);
  return typeof test !== 'function' || t.op === ':' || t.op === '=' ? test : t.op === '!=' ? c => !test(c) : `“${t.op}” is for numbers, rarities and dates. Write ${t.key}:${t.value}`;
};
// For what can be more or less. `read` finds the number in the value, `of` that of a card. A card without one, like one without a price, is never found.
const compared = (read, of, help) => t => { const n = read(t.value.trim()), cmp = CMP[t.op]; return n == null ? help(t) : c => { const v = of(c); return v != null && cmp(v, n); }; };

// ---- Set, kind of set, number and rarity
// Codes have three characters or more. Longer words are looked for in the names of the sets too: e:kamigawa, e:"war of the spark"
const names = new Map(), nameOf = c => { let n = names.get(c.sn); if (n === undefined) names.set(c.sn, n = flat(c.sn || '')); return n; };
const set = plainly((v, t) => !v ? `“${t.value}” is not a set` : v.length > 3 ? c => c.set === v || nameOf(c).includes(v) : c => c.set === v);
const SET_TYPES = ['core', 'expansion', 'masters', 'eternal', 'commander', 'draft_innovation', 'masterpiece', 'arsenal', 'from_the_vault', 'spellbook', 'premium_deck', 'duel_deck', 'planechase', 'archenemy', 'vanguard', 'funny', 'starter', 'box', 'promo', 'token', 'memorabilia', 'minigame', 'alchemy', 'treasure_chest'];
const setType = plainly((v, t) => { const k = v.length > 2 && SET_TYPES.find(s => flat(s).startsWith(v)); return k ? c => c.st === k : `“${t.value}” is not a kind of set. Try core, expansion, masters, commander, promo or funny`; });
// cn:119 also finds 119s and 119★, and DOM-119 of The List. With a letter or a star it is that one card; the star can be typed as *.
const digits = s => { const m = /(\d+)\D*$/.exec(s || ''); return m && +m[1]; };
const byNumber = compared(digits, c => digits(c.num), t => `“${t.value}” is not a card number`);
const number = t => { const v = fold(t.value).trim().replace('*', '★'); return /^\d+$/.test(v) || !/\d/.test(v) || /[<>]/.test(t.op) ? byNumber(t) : c => (fold(c.num || '') === v) === (t.op !== '!='); };
const RARITIES = ['common', 'uncommon', 'rare', 'special', 'mythic', 'bonus'], RANK = Object.fromEntries(RARITIES.map((r, i) => [r, i]));
const rarity = compared(v => { const w = flat(v); return w ? RANK[RARITIES.find(r => r.startsWith(w) || `${r}rare` === w)] : null; }, c => RANK[c.rarity], t => `“${t.value}” is not a rarity. Try ${either(RARITIES)}`);

// ---- Formats
const FORMATS = ['standard', 'pioneer', 'modern', 'legacy', 'vintage', 'commander', 'pauper', 'historic', 'timeless', 'brawl', 'standardbrawl', 'competitivebrawl', 'alchemy', 'gladiator', 'oathbreaker', 'paupercommander', 'duel', 'penny', 'oldschool', 'premodern', 'predh', 'tlr', 'future'];
const NICKNAMES = { edh: 'commander', cedh: 'commander', pdh: 'paupercommander', duelcommander: 'duel', pennydreadful: 'penny', historicbrawl: 'brawl', tinyleaders: 'tlr' };
const format = (...ways) => plainly((v, t) => { const f = NICKNAMES[v] ?? v; return FORMATS.includes(f) ? c => ways.includes(c.legal?.[f]) : `“${t.value}” is not a format this search knows. Try ${either(FORMATS.slice(0, 7))}`; });
const legal = format('legal', 'restricted');

// ---- Dates: a day, a month or a year. date:2022 is any day of that year, and date>2022 begins with 2023.
const two = n => String(n).padStart(2, '0'), today = () => { const d = new Date(); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
function date(t) {
  const v = fold(t.value).trim(), m = /^(\d{4})(?:[-/.](0?[1-9]|1[0-2])(?:[-/.](0?[1-9]|[12]\d|3[01]))?)?$/.exec(v), cmp = CMP[t.op];
  const day = v === 'now' || v === 'today' ? today() : m && m.slice(1).filter(Boolean).map(two).join('-');
  return day ? c => !!c.at && cmp(c.at.slice(0, day.length), day) : `“${t.value}” is not a date. Write it like 2024-05-01, 2024-05 or 2024`;
}
const year = compared(v => /^\d{4}$/.test(v) ? +v : null, c => c.at ? +c.at.slice(0, 4) : null, t => `“${t.value}” is not a year. Write it like 2024`);

// ---- What a card is worth, and how many you have. $1,250.50 and 1,50 are fine too, and prices are compared in whole cents.
const money = v => { const m = /^\$?(\d*\.?\d+)\$?$/.exec(v.replace(/\s/g, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.')); return m && Math.round(m[1] * 100); };
const price = kind => compared(money, c => c.own?.[kind] == null ? null : Math.round(c.own[kind] * 100), t => `“${t.value}” is not a price. Write it like ${t.key}>5 or ${t.key}<0.50`);
const copies = of => compared(v => /^\d+$/.test(v) ? +v : null, c => of(c.own || {}), t => `“${t.value}” is not a number of cards. Write it like ${t.key}>1`);

// ---- Language, border, frame, stamp, game and layout
const LANGUAGES = { en: 'english', fr: 'french', de: 'german', es: 'spanish', it: 'italian', pt: 'portuguese', ja: 'japanese jp', ko: 'korean kr', ru: 'russian', zhs: 'simplifiedchinese chinese cs', zht: 'traditionalchinese chinese ct', he: 'hebrew', la: 'latin', grc: 'ancientgreek greek', ar: 'arabic', sa: 'sanskrit', ph: 'phyrexian', qya: 'quenya' };
const language = plainly((v, t) => { const l = Object.keys(LANGUAGES).filter(k => v === 'any' || k === v || LANGUAGES[k].split(' ').includes(v)); return l.length ? c => l.includes(c.lang ?? 'en') : `“${t.value}” is not a language of Magic cards. Try English, French or Japanese`; });
const oneOf = (words, of, what) => plainly((v, t) => words.includes(v) ? c => of(c) === v : `“${t.value}” is not ${what}. Try ${either(words)}`);
const border = oneOf(['black', 'white', 'borderless', 'silver', 'gold', 'yellow'], c => c.border, 'a border');
const stamp = oneOf(['oval', 'triangle', 'acorn', 'circle', 'arena', 'heart'], c => c.stamp, 'a security stamp');
// frame: is the frame itself, or something special about it
const EFFECTS = ['legendary', 'miracle', 'enchantment', 'nyxtouched', 'draft', 'devoid', 'tombstone', 'colorshifted', 'inverted', 'sunmoondfc', 'compasslanddfc', 'originpwdfc', 'mooneldrazidfc', 'waxingandwaningmoondfc', 'convertdfc', 'fandfc', 'upsidedowndfc', 'showcase', 'extendedart', 'companion', 'etched', 'snow', 'lesson', 'shatteredglass', 'spree', 'placeholderimage'];
const old = c => c.frame === '1993' || c.frame === '1997', FRAMES = { old, retro: old, new: c => !!c.frame && !old(c), modern: c => c.frame === '2003', fullart: c => has(c.flags, 'full_art'), extended: c => has(c.effects, 'extendedart') };
const frame = plainly((v, t) => Object.hasOwn(FRAMES, v) ? FRAMES[v] : /^(1993|1997|2003|2015|future)$/.test(v) ? c => c.frame === v : EFFECTS.includes(v) ? c => has(c.effects, v) : `“${t.value}” is not a frame. Try old, new, 1997, showcase or extendedart`);
const GAMES = ['paper', 'arena', 'mtgo'], game = plainly((v, t) => { const g = { mtga: 'arena', mtgarena: 'arena', magiconline: 'mtgo' }[v] ?? v; return GAMES.includes(g) ? c => has(c.games, g) : `“${t.value}” is not a game. Try ${either(GAMES)}`; });
const LAYOUTS = Object.fromEntries('normal split flip transform modal_dfc meld leveler class case saga adventure prepare mutate prototype battle planar scheme vanguard token double_faced_token emblem augment host art_series front_card reversible_card'.split(' ').map(l => [flat(l), l]));
const layout = plainly((v, t) => { const l = LAYOUTS[{ mdfc: 'modaldfc', reversible: 'reversiblecard' }[v] ?? v]; return typeof l === 'string' ? c => c.layout === l : `“${t.value}” is not a layout. Try split, transform, adventure or saga`; });

// ---- The words after is:, not: and has:
const type = c => c.type ?? c.faces.map(f => f.type).join(' // '), front = c => c.faces[0].type || '', texts = c => c.faces.map(f => f.text || '').join('\n');
const flag = k => c => has(c.flags, k), effect = k => c => has(c.effects, k), promo = k => c => has(c.promos, k), finish = k => c => has(c.finishes, k), laid = (...l) => c => l.includes(c.layout), a = re => c => re.test(type(c));
// Changelings have every creature type, and some cards say that they are "also a Cleric, Rogue, Warrior, and Wizard".
const kin = re => c => re.test(type(c)) || has(c.kw, 'Changeling') || re.test(/is also an? [^.]*/.exec(texts(c))?.[0]), PARTY = kin(/Cleric|Rogue|Warrior|Wizard/);
// Who can lead a deck: legends that are creatures or vehicles, and those that say so. Grist is a creature everywhere but on the battlefield.
const legend = c => /^Legendary.*(Creature|Vehicle)/.test(front(c)) || (/^Legendary.*Spacecraft/.test(front(c)) && !!c.faces[0].pow) || /can be your commander|isn't on the battlefield, it's a 1\/1 Insect/.test(texts(c));
const allowed = (c, f) => c.legal?.[f] === 'legal';
// Nothing but keywords, each with no more than a cost. Like at Scryfall, keywords with a number do not count (Bushido 2), and protection only after a comma.
const keyword = (c, l) => !l || /^protection from /.test(l) || (c.kw || []).some(k => l.toLowerCase().startsWith(k.toLowerCase()) && /^( ?\{[^ ]*\}( — \d\/\d)?|—.*)?$/.test(l.slice(k.length)));
const french = c => /Creature/.test(front(c)) && !!texts(c) && c.faces.every(f => (f.text || '').replace(/ ?\([^)]*\)/g, '').split('\n').every(l => keyword(c, l) || l.split(', ').every(k => keyword(c, k))));
const MODES = '(?:up to )?(?:one|two|three|four|five|six|x|any number)(?: or (?:both|more))?(?: that hasn\'t been chosen(?: this turn)?)?(?: at random)?', MODAL = new RegExp(`choose ${MODES}(?: —|\\.)|chooses ${MODES} —|choose up to [^.\n]*(?: —|modes)`, 'i');
// Lands go by their text, so that new ones which do the same are found too. Scryfall has lists of names, which can lack these.
// In the patterns, B is a basic land type and M a colored mana. `types` is how many land types the card has.
const WORDS = { B: '(?:Plains|Island|Swamp|Mountain|Forest)', M: '\\{[WUBRG]\\}' }, TAPPED = '^This land enters tapped', ADD = '\n\\{T\\}: Add M or M\\.$';
const land = (text, types) => {
  const re = new RegExp(text.replace(/[BM]/g, k => WORDS[k]), 'i'), line = types && new RegExp(`Land — ${Array(types).fill(WORDS.B).join(' ')}$`);
  return c => /Land/.test(front(c)) && (!line || line.test(front(c))) && re.test(c.faces.map(f => (f.text || '').replaceAll(f.name, 'this land')).join('\n'));
};
const LANDS = {
  dual: land('^\\(\\{T\\}: Add M or M\\.\\)$', 2), fetchland: land('Pay 1 life, Sacrifice this land: Search your library for an? B or B card'), shockland: land('you may pay 2 life\\. If you don\'t, it enters tapped', 2),
  bikeland: land('Cycling \\{2\\}', 2), tricycleland: land('Cycling \\{3\\}', 3), surveilland: land('surveil 1', 2), tangoland: land('unless you control two or more basic lands', 2), bondland: land('tapped unless you have two or more opponents'), snarl: land('you may reveal an? B or B card from your hand'),
  checkland: land(`${TAPPED} unless you control an? B or an? B\\.${ADD}`), fastland: land(`${TAPPED} unless you control two or fewer other lands\\.${ADD}`), slowland: land(`${TAPPED} unless you control two or more other lands\\.${ADD}`),
  gainland: land(`${TAPPED}\\.\nWhen this land enters, you gain 1 life\\.${ADD}`), scryland: land(`${TAPPED}\\.\nWhen this land enters, scry 1\\..*${ADD}`), triland: land(`${TAPPED}\\.\n\\{T\\}: Add M, M, or M\\.$`), tapland: land('This land enters tapped\\.'),
  painland: land('^\\{T\\}: Add \\{C\\}\\.\n\\{T\\}: Add M or M\\. This land deals 1 damage to you\\.$'), canopyland: land('Pay 1 life: Add M or M\\.\n\\{1\\}, \\{T\\}, Sacrifice this land: Draw a card'), filterland: land('^\\{1\\}, \\{T\\}: Add MM\\.$|\\{./.\\}, \\{T\\}: Add MM, MM, or MM|\\{5\\}, \\{T\\}: Add (?:five mana|MMMMM)'),
  bounceland: land('return (?:a land|an untapped B) you control to its owner\'s hand'), storageland: land('remove (?:X|any number of) storage counters'), creatureland: land('(?:this land|it) becomes? an? [^.]*creature'), pathway: c => /Pathway \/\/ .*Pathway$/.test(c.name),
};
const IS = {
  permanent: a(/Artifact|Battle|Creature|Enchantment|Land|Planeswalker/), spell: c => /Artifact|Battle|Creature|Enchantment|Instant|Planeswalker|Sorcery/.test(front(c)) && !/Land|Token/.test(front(c)), historic: a(/Legendary|Artifact|Saga/),
  party: c => /Creature/.test(type(c)) && PARTY(c), outlaw: kin(/Assassin|Mercenary|Pirate|Rogue|Warlock/), bear: c => c.mv === 2 && c.faces[0].pow === '2' && c.faces[0].tou === '2', vanilla: c => /Creature/.test(front(c)) && !c.faces[0].text, frenchvanilla: french,
  modal: c => MODAL.test(texts(c)) || has(c.kw, 'Spree', 'Tiered'), hybrid: c => c.faces.some(f => /\/[WUBRG](\/P)?\}/.test(f.cost)), phyrexian: c => c.faces.some(f => /\/P\}/.test(f.cost + f.text)),
  commander: c => c.legal?.commander !== 'banned' && (legend(c) || /Background/.test(type(c))), duelcommander: c => allowed(c, 'duel') && legend(c), oathbreaker: c => allowed(c, 'oathbreaker') && /Planeswalker/.test(front(c)),
  brawler: c => allowed(c, 'brawl') && c.legal.competitivebrawl !== 'restricted' && (legend(c) || /Legendary.*Planeswalker/.test(front(c))), companion: c => has(c.kw, 'Companion'),
  partner: c => /Background|Time Lord Doctor/.test(type(c)) || (/Legendary/.test(type(c)) && (c.kw || []).some(k => /^(partner|choose a background|friends forever|doctor's companion)/i.test(k))),
  gamechanger: flag('game_changer'), reserved: flag('reserved'), reprint: flag('reprint'), firstprint: c => !IS.reprint(c), promo: flag('promo'), booster: flag('booster'), spotlight: flag('story_spotlight'), full: flag('full_art'), textless: flag('textless'), hires: flag('highres_image'), digital: flag('digital'), oversized: flag('oversized'), variation: flag('variation'),
  foil: finish('foil'), nonfoil: finish('nonfoil'), etched: finish('etched'), showcase: effect('showcase'), extendedart: effect('extendedart'), colorshifted: effect('colorshifted'), tombstone: effect('tombstone'), inverted: effect('inverted'), borderless: c => c.border === 'borderless',
  old, new: FRAMES.new, modern: FRAMES.modern, future: c => c.frame === 'future', atypical: c => IS.borderless(c) || IS.full(c) || has(c.effects, 'showcase', 'extendedart', 'inverted') || has(c.promos, 'boosterfun'), default: c => !IS.atypical(c),
  dfc: laid('transform', 'modal_dfc', 'reversible_card', 'double_faced_token', 'art_series'), mdfc: laid('modal_dfc'), reversible: laid('reversible_card'), adventure: c => c.layout === 'adventure' || / — (Adventure|Omen)/.test(type(c)), token: laid('token', 'double_faced_token'),
  masterpiece: c => c.st === 'masterpiece', universesbeyond: promo('universesbeyond'), funny: c => !Object.keys(c.legal || {}).length && !/token|emblem/.test(c.layout) && (c.st === 'funny' || c.border === 'silver' || c.stamp === 'acorn' || has(c.promos, 'playtest')),
  extra: c => has(c.flags, 'oversized', 'content_warning') || c.st === 'memorabilia' || /token|emblem|art_series|planar|scheme|vanguard/.test(c.layout), watermark: c => c.faces.some(f => f.wm), indicator: c => c.faces.some(f => f.ind), flavor: c => c.faces.some(f => f.flavor), ...LANDS,
};
const SAME = {
  fullart: 'full', extended: 'extendedart', retro: 'old', story: 'spotlight', storyspotlight: 'spotlight', ub: 'universesbeyond', reservedlist: 'reserved', reserve: 'reserved', doublefaced: 'dfc', modaldfc: 'mdfc', reversiblecard: 'reversible', firstprinting: 'firstprint', permanents: 'permanent',
  cycleland: 'bikeland', bicycleland: 'bikeland', trikeland: 'tricycleland', triome: 'tricycleland', manland: 'creatureland', crowdland: 'bondland', battlebondland: 'bondland', battleland: 'tangoland', shadowland: 'snarl', canland: 'canopyland', karoo: 'bounceland', dualland: 'dual',
};
const PROMOS = 'arenaleague beginnerbox boosterfun boxtopper brawldeck bringafriend bundle buyabox concept convention datestamped dossier doubleexposure doublerainbow draculaseries draftweekend duels embossed event fnm gameday giftbox gilded glossy godzillaseries headliner imagine instore intropack invisibleink japanshowcase jpwalker judgegift league magnified mediainsert moonlitland neonink oilslick openhouse planeswalkerdeck plastic playerrewards playpromo playtest portrait poster premiereshop prerelease promopack ravnicacity rebalanced release resale schinesealtart scroll serialized setextension setpromo silverscroll sldbonus sourcematerial stamped startercollection starterdeck stepandcompleat storechampionship textured themepack thick tourney upsidedown upsidedownback vault wizardsplaynetwork'.split(' ');
const KINDS = /^(legendary|basic|snow|artifact|battle|creature|enchantment|instant|land|planeswalker|sorcery|kindred|aura|case|equipment|lesson|omen|room|saga|vehicle)$/; // Scryfall wants t:legendary, but is:legendary is as clear
const is = plainly((v, t) => {
  const w = SAME[v] ?? v;
  if (Object.hasOwn(IS, w)) return IS[w];
  if (KINDS.test(w)) return a(new RegExp(`\\b${w}\\b`, 'i'));
  if (Object.hasOwn(LAYOUTS, w)) return laid(LAYOUTS[w]);
  if (Object.hasOwn(RANK, w)) return c => c.rarity === w;
  return EFFECTS.includes(w) ? effect(w) : PROMOS.includes(w) || /foil$|^ff[ivx]+$/.test(w) ? promo(w) : GAMES.includes(w) ? c => has(c.games, w) : w === 'unique' ? CANNOT.new : `this search does not know what “${t.value}” means`;
});
const not = t => { const test = is(t); return typeof test === 'function' ? c => !test(c) : test; };

// ---- What a phone cannot know
const CANNOT = {
  art: 'this search cannot look at the pictures', function: 'only Scryfall knows what a card is good for. Try words of its text instead', cube: 'only Scryfall has the lists of cubes', block: 'this search does not know blocks. Try e: with a set instead',
  eur: 'the prices here are in US and Canadian dollars. Try usd or cad', in: 'this search only knows the cards you have, not where else they were printed', new: 'this search only knows the cards you have, not their other printings',
};
const cannot = Object.fromEntries(Object.entries({ art: 'art arttag atag', function: 'function oracletag otag', cube: 'cube', block: 'block b', eur: 'eur tix', in: 'in', new: 'new prints sets paperprints papersets' }).flatMap(([why, keys]) => keys.split(' ').map(k => [k, () => CANNOT[why]])));

export const terms = {
  ...cannot, s: set, e: set, set, edition: set, st: setType, settype: setType, cn: number, number, r: rarity, rarity, f: legal, format: legal, legal, banned: format('banned'), restricted: format('restricted'), year, date,
  usd: price('usd'), cad: price('cad'), price: price('cad'), copies: copies(o => (o.n || 0) + (o.f || 0)), foils: copies(o => o.f || 0), lang: language, language, border, frame, stamp, game, layout, is, has: is, not,
};
