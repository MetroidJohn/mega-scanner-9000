// node --test test/places.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { COUNTRIES, ONTARIO, areaOf, asPlace, converter, everyShop, guessPlace, linksFor, nearby, perDollar, placeName, rankOf, searchAt, termsFor } from '../js/places.js';
import { delivered, fromShopify, readShop } from '../js/boxshops.js';
import { ask, compare, shipped } from '../js/cardshops.js';

const at = (country, region = '') => ({ country, region }), BC = at('CA', 'BC'), ohio = at('US', 'OH'), files = Object.fromEntries(await Promise.all(Object.keys(COUNTRIES).map(async c => [c, (await import(`../js/shops-${c.toLowerCase()}.js`)).default])));

test('a first guess: the time zone, then the language, else Ontario', () => {
  assert.deepEqual(guessPlace('America/Toronto', ['en-US']), ONTARIO); assert.deepEqual(guessPlace('America/New_York', ['en-CA', 'en-US']), ONTARIO); assert.deepEqual(guessPlace('America/Vancouver', ['en-CA']), ONTARIO);
  assert.deepEqual(guessPlace('America/New_York', ['en-US']), at('US')); assert.deepEqual(guessPlace('America/Indiana/Knox', []), at('US')); assert.deepEqual(guessPlace('Pacific/Honolulu', []), at('US'));
  assert.deepEqual(guessPlace('Europe/Berlin', ['en-US']), at('DE')); assert.deepEqual(guessPlace('Australia/Perth', ['en-AU']), at('AU')); assert.deepEqual(guessPlace('UTC', ['fr', 'fr-FR']), at('FR'));
  for (const odd of [[], [undefined, undefined], ['Mars/Base', ['xx']], ['Africa/Lagos', ['en-NG']]]) assert.deepEqual(guessPlace(...odd), ONTARIO);
});
test('a saved place is put right', () => {
  assert.deepEqual(asPlace({ country: 'US', region: 'ON' }), at('US')); assert.deepEqual(asPlace({ country: 'CA', region: '' }), ONTARIO); assert.deepEqual(asPlace(ohio), ohio); assert.deepEqual(asPlace(at('GB', 'OH')), at('GB'));
  for (const odd of [null, undefined, {}, 'CA', { country: 'XX' }]) assert.equal(asPlace(odd), null);
  assert.equal(placeName(ONTARIO), 'Canada, Ontario'); assert.equal(placeName(at('US')), 'United States'); assert.equal(areaOf(at('US')), 'the United States'); assert.equal(areaOf(ohio), 'Ohio');
  assert.equal(Object.keys(COUNTRIES.CA.regions).length, 13); assert.equal(Object.keys(COUNTRIES.US.regions).length, 51); assert.equal(Object.keys(COUNTRIES.AU.regions).length, 8);
});
test('the files of the shops hold together, and nothing is read that was not checked', async () => {
  const all = await everyShop(), ids = all.cards.map(s => s.id), names = all.boxes.map(s => s.name); assert.equal(new Set(ids).size, ids.length); assert.equal(new Set(names).size, names.length);
  // Only Canadian shops have been checked. Whoever adds another here has read its terms and its robots.txt.
  assert.deepEqual([...new Set([...all.boxes, ...all.cards].map(s => s.country))], ['CA']); assert.deepEqual([all.boxes.length, all.cards.length], [17, 11]);
  for (const [country, f] of Object.entries(files)) {
    const { regions } = COUNTRIES[country], good = r => !r || r.split(' ').every(x => regions?.[x]), live = new Set([...f.boxes, ...f.cards].map(s => s.site));
    for (const s of [...f.boxes, ...f.cards, ...f.waiting || []]) { assert.ok(good(s.region), `${country}: ${s.name}`); assert.match(s.site, /^https:\/\/[\w.-]+$/); for (const k of Object.keys(s.to || {})) assert.ok(good(k), `${s.name}: ${k}`); const to = Object.keys(s.to || {}).join(' ').split(' '); assert.equal(new Set(to).size, to.length); }
    for (const s of f.waiting || []) assert.ok(!live.has(s.site) && !s.lists, s.name);
    for (const [, l] of f.links) for (const [name, city, url, region] of l) { assert.ok(name && city != null && good(region), name); assert.match(url, /^https:\/\/[^\s]+$/); }
    for (const s of f.boxes.concat(f.cards)) if (country === 'CA') assert.ok(s.region, s.name);
  }
  assert.ok(Object.keys(files.CA.where).every(w => files.CA.links.some(([x]) => x === w)));
});
test('links: those near you first, and searches only where a search is known', () => {
  const heads = p => linksFor(files[p.country], p, 'boxes').map(([w]) => w), count = g => g.reduce((t, [, l]) => t + l.length, 0), of = (p, kind) => linksFor(files[p.country], p, kind);
  assert.deepEqual(heads(ONTARIO), ['Ontario', 'Québec', 'The rest of Canada', 'Big stores']); assert.deepEqual(of(ONTARIO, 'boxes'), files.CA.links, 'as it was'); assert.deepEqual(heads(at('CA', 'QC'))[0], 'Québec'); assert.equal(heads(BC)[0], 'The rest of Canada');
  const cards = of(ONTARIO, 'cards'); assert.equal(count(cards), 60); assert.ok(cards[0][1].some(([n]) => n === 'L.A. Mood') && !cards.at(-1)[1].some(([n]) => n === 'Amazon' || n === 'Best Buy'));
  assert.deepEqual(of(ohio, 'boxes')[0].slice(0, 1).concat(of(ohio, 'boxes')[0][1].map(l => l[0])), ['Ohio', 'VGMX']); assert.equal(count(of(ohio, 'boxes')), count(of(at('US'), 'boxes')), 'none is lost, none is there twice'); assert.equal(heads(at('US', 'WY'))[0], 'Magic shops');
  assert.ok(of(at('US'), 'boxes').flat(3).includes('Double Box Games') && !of(at('US'), 'cards').flat(3).includes('Double Box Games'));
  assert.equal(searchAt('https://a.example/search?q=', 'Ox'), 'https://a.example/search?q=Ox'); assert.equal(searchAt('https://a.example', 'Ox'), 'https://a.example');
  for (const c of Object.keys(COUNTRIES)) for (const kind of ['boxes', 'cards']) assert.ok(count(of(at(c), kind)) > 0, c);
});

test('a price for Ontario is never passed off as one for another province', async () => {
  const { boxes, cards } = await nearby(ONTARIO), box = n => boxes.find(s => s.name === n), one = id => cards.find(s => s.id === id), say = (n, price, p) => delivered(box(n), price, p).text;
  assert.equal(say('Le Coin du Jeu', 100, ONTARIO), '$120.00 with delivery'); assert.equal(say('Le Coin du Jeu', 100, BC), 'delivery worked out at checkout'); assert.equal(say('Le Coin du Jeu', 400, ONTARIO), 'free delivery'); assert.equal(say('Le Coin du Jeu', 400, BC), 'delivery worked out at checkout');
  // Known for other provinces too
  assert.equal(say('La Pioche', 200, BC), '$227.99 with delivery'); assert.equal(say('La Pioche', 130, at('CA', 'QC')), 'free delivery'); assert.equal(say('La Pioche', 900, at('CA', 'YT')), '$934.99 with delivery'); assert.equal(say('Rémi Card Trader', 180, BC), 'free delivery'); assert.equal(say('Rémi Card Trader', 180, at('CA', 'NU')), '$280.00 with delivery');
  assert.equal(say('Taps Games', 60, at('CA', 'AB')), 'free delivery'); assert.equal(say('Taps Games', 100, at('CA', 'NS')), 'delivery worked out at checkout'); assert.equal(say('L\'Atelier TCG', 100, ONTARIO), 'about $117 with delivery'); assert.equal(say('L\'Atelier TCG', 100, BC), 'delivery worked out at checkout');
  assert.deepEqual(shipped(one('coin'), 10, ONTARIO), { total: 13, about: false, free: false }); assert.deepEqual(shipped(one('coin'), 10, BC), { total: 13, about: true, free: false }); assert.deepEqual(shipped(one('coin'), 500, BC), { total: 512, about: true, free: false });
  assert.deepEqual(shipped(one('collect'), 10, BC), { total: 14.99, about: false, free: false }); assert.deepEqual(shipped(one('caster'), 10, BC), { total: 14.99, about: false, free: false }); assert.equal(shipped(one('crypte'), 500, BC).free, false); assert.equal(shipped(one('f2f'), 500, BC).free, true);
  assert.equal(termsFor(box('Collect-Edition'), at('CA', 'NU')), null);
});
test('your province first, each part by price with shipping, and the cheapest of the country is marked wherever it stands', async () => {
  const { cards } = await nearby(ONTARIO), answer = (id, price) => ({ shop: cards.find(s => s.id === id), offers: [{ foil: false, grade: 'Near mint', price, stock: true, url: id }] }), list = [answer('house', 9), answer('mmc', 8), answer('coin', 5), answer('waypoint', 7), answer('gamezilla', 6)];
  const order = p => compare(list, false, p).here.map(x => x.shop.id + (x.best ? '!' : '')); assert.deepEqual(order(ONTARIO), ['waypoint', 'mmc', 'coin!', 'gamezilla', 'house']); assert.deepEqual(order(BC), ['house', 'coin!', 'gamezilla', 'waypoint', 'mmc']);
  assert.equal(rankOf({ region: 'ON QC' }, at('CA', 'QC')), 0); assert.equal(rankOf({ region: 'NY' }, at('US')), 0); assert.equal(rankOf({}, ohio), 1); assert.equal(rankOf({ away: {} }, at('US')), 2);
});

// Made-up shops, as no country but Canada has live ones yet
const made = { US: { boxes: [{ name: 'Near', region: 'OH', site: 'https://near.example', lists: ['a'], fee: 10, free: 100 }, { name: 'Far', region: 'TX', site: 'https://far.example', lists: ['a'] }], cards: [{ id: 'near', name: 'Near', region: 'OH', site: 'https://near.example', ship: [[50, 1]] }], links: [], from: { CA: { North: { fee: 14, free: 140, ship: [[Infinity, 7]] }, Sealed: { fee: 5 } } } },
  CA: { boxes: [{ name: 'North', site: 'https://north.example', free: 1 }, { name: 'Sealed', site: 'https://sealed.example' }, { name: 'Home', site: 'https://home.example' }], cards: [{ id: 'north', name: 'North', site: 'https://north.example', ship: [[10, 1]] }, { id: 'sealed', name: 'Sealed', site: 'https://sealed.example', ship: [] }], links: [] } }, load = async c => { if (!made[c]) throw new Error('offline'); return made[c]; };
const rate = { cad: 1.4, to: { CAD: 1.4, GBP: .75, JPY: 150 } }, into = converter(ohio, rate);
test('shops of other countries come last, in your money, and only those known to deliver', async () => {
  const near = await nearby(ohio, load); assert.deepEqual(near.boxes.map(s => [s.name, s.country, !!s.away]), [['Near', 'US', false], ['Far', 'US', false], ['North', 'CA', true], ['Sealed', 'CA', true]]); assert.deepEqual(near.cards.map(s => s.id), ['near', 'north']); assert.deepEqual((await nearby(ONTARIO, load)).boxes.map(s => s.name), ['North', 'Sealed', 'Home']);
  const [here, far, north] = near.boxes, of = (s, v) => delivered(s, v, ohio, into);
  assert.deepEqual(of(here, 90), { total: 100, text: '$100.00 with delivery' }); assert.deepEqual(of(far, 90), { total: 102, text: 'delivery worked out at checkout' }); assert.deepEqual(of(north, 126), { total: 100, text: '$100.00 with delivery' }); assert.deepEqual(of(north, 140), { total: 100, text: 'free delivery' });
  const r = compare([{ shop: near.cards[1], offers: [{ foil: false, grade: '', price: 1.4, stock: true, url: 'n' }] }, { shop: near.cards[0], offers: [{ foil: false, grade: '', price: 20, stock: true, url: 'o' }] }], false, ohio, into);
  assert.deepEqual(r.here.map(x => [x.shop.id, x.price, x.own, x.total, !!x.best]), [['near', 20, undefined, 21, true], ['north', 1, 1.4, 6, false]]);
  // Without a rate a price from abroad cannot be compared
  assert.deepEqual(compare([{ shop: near.cards[1], offers: [{ foil: false, grade: '', price: 1.4, stock: true }] }], false, ohio, converter(ohio, null)).quiet.map(x => x.shop.id), ['north']);
});
test('a country whose file does not load spoils nothing', async () => { const keep = made.CA; delete made.CA; try { assert.deepEqual((await nearby(ohio, load)).boxes.map(s => s.name), ['Near', 'Far']); } finally { made.CA = keep; } });
test('German shops: DE and EN are languages there, and nowhere else', () => {
  const t = (title, country) => fromShopify([{ title, handle: 'x', variants: [{ title: 'Default Title', price: '1', available: true }] }], 'https://x.example', country)[0];
  assert.equal(t('MTG Marvel Super Heroes Play Booster Display DE', 'DE')[0], 'MTG Marvel Super Heroes Play Booster Display German'); assert.equal(t('MTG Final Fantasy Commander Decks Deutsch', 'DE')[0], 'MTG Final Fantasy Commander Decks German'); assert.equal(t('Der Hobbit (Englisch)', 'DE')[0], 'Der Hobbit (English)');
  assert.equal(t('Boîte DE boosters', 'CA')[0], 'Boîte DE boosters'); assert.equal(t('Cartes de jeu', 'DE')[0], 'Cartes de jeu'); assert.equal(t('MTG Display Vorbestellung', 'DE')[4], 'pre-order');
});
test('currencies', () => {
  assert.equal(perDollar(rate, 'US'), 1); assert.equal(perDollar(null, 'US'), 1); assert.equal(perDollar({ cad: 1.4 }, 'CA'), 1.4); assert.equal(perDollar({ cad: 1.4 }, 'GB'), null, 'a rate saved by an older version'); assert.equal(perDollar(rate, 'GB'), .75);
  assert.equal(into(14, { country: 'CA' }), 10); assert.equal(into(14, { country: 'US' }), 14); assert.equal(into(14, {}), 14); assert.equal(converter(at('FR'), null)(5, { country: 'DE' }), 5); assert.equal(converter(at('GB'), rate)(14, { country: 'CA' }), 7.5);
  for (const c of Object.values(COUNTRIES)) assert.ok((5).toLocaleString(c.locale, { style: 'currency', currency: c.money }).includes(c.sign) || c.money === 'JPY');
});
test('every shop is asked as if from its own country', async () => {
  const real = globalThis.fetch, asked = []; globalThis.fetch = async url => { asked.push(String(url)); return new Response(JSON.stringify(url.includes('cards.json') ? { files: 1 } : url.includes('/names/') ? { ox: { near: ['x-1'] } } : { products: [{ title: 'Box', handle: 'b', variants: [{ price: '99', available: true }] }], title: 'Ox', variants: [{ title: 'NM', sku: 'X-1-EN-NF-1', price: 100, available: true }] })); };
  try { const near = await nearby(ohio, load); await readShop(near.boxes[0]); await ask({ name: 'Ox', num: '1', code: 'x', set: 'X' }, near.cards.slice(0, 1)); } finally { globalThis.fetch = real; }
  assert.ok(asked.some(u => u.startsWith('https://near.example/collections/a/')) && asked.some(u => u.startsWith('https://near.example/products/ox-x-1.js'))); assert.ok(asked.filter(u => u.includes('near.example')).every(u => u.endsWith('country=US')), asked.join('\n'));
});
