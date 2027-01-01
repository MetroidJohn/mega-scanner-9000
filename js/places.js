// Where you are, for Shop Search: the countries it knows, and for the chosen one the shops and links, the currency and the order of the offers.
//
//   guessPlace(zone, languages)  a sensible first place { country, region }; region is '' where none is chosen
//   nearby(place)                resolves to what there is for it: { boxes, cards, faceToFace, file }. boxes and cards are the shops that are read live
//   linksFor(file, place, kind)  the shops that are only linked: [[heading, [[name, city, address], ...]], ...]
//   termsFor, rankOf, converter  what delivery costs there, whose offers come first, and other currencies
//
// Each country's shops are in a file of their own, shops-xx.js, loaded when it is needed. Its parts:
//   boxes    read live for sealed boxes and decks: { name, city, region, site, lists, free, fee, all, to }. `free` is the order size that ships free, `fee` the
//            flat price below that, in the country's currency; without a `fee` the shop works it out at checkout. They hold for the country's `known` region,
//            with all: true for the whole country, and `to` has others: { 'AB BC': { free, fee } }
//   cards    read live for single cards: { id, name, city, region, site, ship, all, to }. `ship`: what it costs to have one card sent, the cheapest way the shop
//            offers, as [below this price, amount], and { about: amount } where that is an assumption. Above the last: free
//   waiting  shops that look as if they could be read, but of which the terms or the list itself are still to be checked: links until then, never read.
//            To switch one on, check its product list, its robots.txt and its terms directly, then move it to boxes or cards
//   links    the others, [[heading, [[name, city, address of a search, region], ...]], ...]: their terms forbid automated reading, or they have no open list.
//            An address that does not end in "=" is just the shop's front page
//   noCards  links without single cards
//   from     shops of other countries that are known to deliver here: { CA: { 'Name': { free, fee, ship } } }, in that shop's own currency
export const ONTARIO = { country: 'CA', region: 'ON' };
const names = text => Object.fromEntries(text.split('|').map(t => [t.slice(0, t.indexOf(' ')), t.slice(t.indexOf(' ') + 1)]));
// at: in a sentence, "in the United States". usd: about what a US dollar costs, for when the daily rate is missing. parcel: what sending a box costs, about,
// only to rank shops that tell it at checkout; eu: no customs among these; $17 is the top of what L'Atelier in Laval states. compare: this country at mtgcompare.app
export const COUNTRIES = {
  CA: { name: 'Canada', money: 'CAD', locale: 'en-CA', sign: '$', usd: 1.4, parcel: 17, compare: 'ca', known: 'ON', kind: 'Province or territory',
    regions: names('AB Alberta|BC British Columbia|MB Manitoba|NB New Brunswick|NL Newfoundland and Labrador|NS Nova Scotia|NT Northwest Territories|NU Nunavut|ON Ontario|PE Prince Edward Island|QC Québec|SK Saskatchewan|YT Yukon') },
  US: { name: 'United States', at: 'the United States', money: 'USD', locale: 'en-US', sign: '$', usd: 1, parcel: 12, compare: 'us', kind: 'State',
    regions: names('AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming') },
  GB: { name: 'United Kingdom', at: 'the United Kingdom', money: 'GBP', locale: 'en-GB', sign: '£', usd: .75, parcel: 5, compare: 'uk' },
  AU: { name: 'Australia', money: 'AUD', locale: 'en-AU', sign: '$', usd: 1.5, parcel: 12, compare: 'au', kind: 'State or territory',
    regions: names('ACT Australian Capital Territory|NSW New South Wales|NT Northern Territory|QLD Queensland|SA South Australia|TAS Tasmania|VIC Victoria|WA Western Australia') },
  NZ: { name: 'New Zealand', money: 'NZD', locale: 'en-NZ', sign: '$', usd: 1.7, parcel: 10, compare: 'nz' },
  DE: { name: 'Germany', money: 'EUR', locale: 'en-IE', sign: '€', eu: true, usd: .87, parcel: 6, compare: 'eu' },
  FR: { name: 'France', money: 'EUR', locale: 'en-IE', sign: '€', eu: true, usd: .87, parcel: 7, compare: 'eu' },
  IT: { name: 'Italy', money: 'EUR', locale: 'en-IE', sign: '€', eu: true, usd: .87, parcel: 7, compare: 'eu' },
  ES: { name: 'Spain', money: 'EUR', locale: 'en-IE', sign: '€', eu: true, usd: .87, parcel: 7, compare: 'eu' },
  NL: { name: 'Netherlands', at: 'the Netherlands', money: 'EUR', locale: 'en-IE', sign: '€', eu: true, usd: .87, parcel: 7, compare: 'eu' },
  JP: { name: 'Japan', money: 'JPY', locale: 'en-US', sign: '¥', usd: 150, parcel: 800, digits: 0 },
};
export const placeName = ({ country, region }) => [COUNTRIES[country].name, COUNTRIES[country].regions?.[region]].filter(Boolean).join(', ');
// "in Ontario", or "in the United States"
export const areaOf = ({ country, region }) => COUNTRIES[country].regions?.[region] || COUNTRIES[country].at || COUNTRIES[country].name;
export const countryOf = ({ country }) => COUNTRIES[country].at || COUNTRIES[country].name;
// A saved or chosen place, put right: a region of another country goes, and in Canada there always is one, as most delivery prices need it
export const asPlace = v => { const c = COUNTRIES[v?.country]; return c ? { country: v.country, region: c.regions?.[v.region] ? v.region : c.known || '' } : null; };

// The phone's time zone says more than its language: many phones in Canada speak American English. Who shares a zone with the US but says "en-CA" is in Canada.
const ZONES = [['CA', /^America\/(Toronto|Montreal|Vancouver|Edmonton|Calgary|Winnipeg|Halifax|St_Johns|Regina|Moncton|Glace_Bay|Goose_Bay|Whitehorse|Yellowknife|Iqaluit|Thunder_Bay|Nipigon|Rainy_River|Atikokan|Swift_Current|Creston|Dawson|Dawson_Creek|Fort_Nelson|Inuvik|Cambridge_Bay|Rankin_Inlet|Resolute|Pangnirtung|Blanc-Sablon)$|^Canada\//],
  ['US', /^America\/(New_York|Detroit|Chicago|Denver|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Nome|Adak|Metlakatla|Yakutat|Boise|Menominee|Louisville|Indianapolis|(Indiana|Kentucky|North_Dakota)\/\w+)$|^US\/|^Pacific\/Honolulu$/],
  ['GB', /^Europe\/(London|Belfast|Jersey|Guernsey|Isle_of_Man)$/], ['AU', /^Australia\//], ['NZ', /^Pacific\/(Auckland|Chatham)$/], ['DE', /^Europe\/(Berlin|Busingen)$/], ['FR', /^Europe\/Paris$/],
  ['IT', /^Europe\/Rome$/], ['ES', /^Europe\/Madrid$|^Atlantic\/Canary$/], ['NL', /^Europe\/Amsterdam$/], ['JP', /^Asia\/Tokyo$/]];
export function guessPlace(zone = '', languages = []) {
  const spoken = languages.map(l => /-([A-Z]{2})\b/.exec(l)?.[1]).filter(c => COUNTRIES[c]), there = ZONES.find(([, r]) => r.test(zone))?.[0];
  return asPlace({ country: there === 'US' && spoken[0] === 'CA' ? 'CA' : there || spoken[0] }) || ONTARIO;
}

// ---------- the shops ----------
const open = country => import(`./shops-${country.toLowerCase()}.js`).then(m => m.default);
export async function nearby(place, load = open) {
  const file = await load(place.country), own = l => (l || []).map(s => ({ ...s, country: place.country })), out = { file, boxes: own(file.boxes), cards: own(file.cards), faceToFace: file.faceToFace && own([file.faceToFace])[0] };
  // Shops elsewhere that deliver here. Without their file the others still count.
  for (const [country, shops] of Object.entries(file.from || {})) {
    const there = await load(country).catch(() => null), take = (l, has) => (l || []).filter(s => shops[s.name] && has(shops[s.name])).map(s => ({ ...s, country, away: shops[s.name] }));
    out.boxes.push(...take(there?.boxes, t => t.boxes !== false)); out.cards.push(...take(there?.cards, t => t.ship));
  }
  return out;
}
// Every shop that is read live, for the daily and weekly jobs in tools/
export async function everyShop(load = open) {
  const all = await Promise.all(Object.keys(COUNTRIES).map(async country => { const f = await load(country), own = l => (l || []).map(s => ({ ...s, country })); return { boxes: own(f.boxes), cards: own(f.cards) }; }));
  return { boxes: all.flatMap(a => a.boxes), cards: all.flatMap(a => a.cards) };
}

// kind: 'boxes' or 'cards'. Shops in your province or state come first, under its name or under the heading that has it.
export function linksFor(file, place, kind) {
  const has = s => !s.sells || s.sells === kind, region = COUNTRIES[place.country].regions?.[place.region], waiting = (file.waiting || []).filter(has).map(s => [s.name, s.city, `${s.site}/search?q=`, s.region]);
  let groups = (file.links || []).map(([where, l]) => [where, kind === 'cards' ? [...l.filter(([n]) => !file.noCards?.includes(n)), ...file.cardLinks?.[where] || []] : l]);
  if (waiting.length) { const at = groups.find(([w]) => w === SHOPS); if (at) at[1] = [...at[1], ...waiting]; else groups.unshift([SHOPS, waiting]); }
  const sorted = l => [...l].sort(([a], [b]) => a.localeCompare(b)), mine = e => !!e[3]?.split(' ').includes(place.region);
  if (kind === 'cards') groups = groups.map(([w, l]) => [w, sorted(l)]); else groups = groups.map(([w, l]) => [w, w === SHOPS ? sorted(l) : l]);
  if (file.where) { const first = ([w]) => file.where[w]?.split(' ').includes(place.region) ? 0 : 1; return [...groups.filter(g => !first(g)), ...groups.filter(first)]; }
  const near = region ? groups.flatMap(([, l]) => l.filter(mine)) : [];
  return near.length ? [[region, near], ...groups.map(([w, l]) => [w, l.filter(e => !mine(e))]).filter(([, l]) => l.length)] : groups;
}
export const SHOPS = 'Magic shops'; // the heading under which shops that wait for their check are listed too
// The address of a search for these words, or the front page of a shop whose search is not known
export const searchAt = (url, q) => url.endsWith('=') ? url + q : url;

// ---------- delivery, order and currency ----------
// What delivery costs at this place: `main` if that holds here, what the shop has for this region, or null if it is not known.
export function termsFor(shop, place, main = shop) {
  if (shop.away) return main === shop ? shop.away : shop.away.ship;
  const own = Object.keys(shop.to || {}).find(k => k.split(' ').includes(place.region)), { known } = COUNTRIES[place.country];
  return own ? shop.to[own] : !known || place.region === known || shop.all ? main : null;
}
// 0: in your province or state, 1: elsewhere in the country, 2: in another country. Where no region is chosen, the whole country is 0.
export const rankOf = (shop, place) => shop.away ? 2 : !place.region || shop.region?.split(' ').includes(place.region) ? 0 : 1;
// How many of the country's money a US dollar buys: today's rate, or null
export const perDollar = (rate, country) => { const { money } = COUNTRIES[country]; return money === 'USD' ? 1 : (money === 'CAD' ? rate?.cad : rate?.to?.[money]) || null; };
// (amount, shop) => the same in the money of this place, or null without a rate
export function converter(place, rate) {
  return (v, shop) => {
    if (!shop?.country || COUNTRIES[shop.country].money === COUNTRIES[place.country].money) return v;
    const a = perDollar(rate, shop.country), b = perDollar(rate, place.country); return a && b ? Math.round(v / a * b * 100) / 100 : null;
  };
}
