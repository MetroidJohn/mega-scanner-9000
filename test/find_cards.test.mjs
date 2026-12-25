import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { asker, build, cardIn, codeIn, finder, indexNames, learnSets, listsIn, pack, productsIn, readShop, restOf, setIn } from '../tools/find_cards.mjs';
import { bucket, keyOf } from '../js/cardshops.js';

const NAMES = ['Dragonback Lancer', 'Fire // Ice', 'Fire Ambush', 'Creeping Corrosion', 'Two-Headed Giant', 'Shadowspear', 'Voldaren Pariah // Abolisher of Bloodlines', 'Monster Mash-Up', 'Monster Mashup', 'Forest', 'Night',
  'U.S.S. Discovery, at Black Alert', 'Knight in _____ Armor', "Greymond, Avacyn's Stalwart", 'Goblin', 'Emblem of the Warmind', 'Koth of the Hammer', 'Fyndhorn Elves', "Sakashima's Will", 'Lance', 'Zap', 'Soul Exchange', 'Tidings', 'Shock', 'Opt', 'Duress', 'Negate', 'Plains'];
const SPECIAL = [["Donnie's Bo", 'Shadowspear'], ['Rick, Steadfast Leader', "Greymond, Avacyn's Stalwart"]];
const set = (name, code, set_type = 'expansion', digital = false) => ({ name, code, set_type, digital });
const SETS = [set('Tarkir: Dragonstorm', 'tdm'), set('Apocalypse', 'apc'), set('Mirrodin Besieged', 'mbs'), set('Mirrodin', 'mrd'), set('Portal Three Kingdoms', 'ptk'), set('Midnight Hunt Commander', 'mic', 'commander'), set('Eldritch Moon', 'emn'), set('Star Trek', 'trk'),
  set('Secret Lair Drop', 'sld', 'box'), set('Dominaria', 'dom'), set('Unfinity', 'unf', 'funny'), set('Jumpstart', 'jmp', 'draft_innovation'), set('Jumpstart: Historic Horizons', 'j21', 'draft_innovation', true), set('Core Set 2019', 'm19', 'core'), set('Core Set 2019 Tokens', 'tm19', 'token'),
  set('Tarkir: Dragonstorm Art Series', 'atdm', 'memorabilia'), set('Unlimited Edition', '2ed', 'core'), set('Tempest', 'tmp'), set('Commander Legends', 'cmr', 'draft_innovation')];
// Five cards make a spelling of a set that Scryfall does not have
const many = (title, names = ['Shock', 'Opt', 'Duress', 'Negate', 'Tidings']) => names.map(n => title(n));
const TITLES = [...many(n => `${n} [Innistrad: Midnight Hunt Commander]`), ...many(n => `${n} (PZA-001) (Showcase) [Teenage Mutant Ninja Turtles Eternal-Legal]`), ...many(n => `${n} [Unlimited]`), ...many(n => `${n} (12/99) [Base Set]`, ['Pikachu', 'Mew', 'Shock', 'Eevee', 'Abra', 'Onix'])];
const index = indexNames(NAMES, SPECIAL), learned = learnSets(TITLES, index, SETS), keyFor = finder(index, learned);
learned.kinds.add('borderless').add('showcase').add('rainbow').add('foil').add('yellow').add('silver'); // learned from a hundred titles each otherwise

test('the lists of products at the root of a sitemap, not those in other languages', () => {
  const xml = `<sitemapindex><sitemap><loc>https://shop.ca/sitemap_products_1.xml?from=1&amp;to=2</loc></sitemap><sitemap><loc>https://shop.ca/fr/sitemap_products_1.xml?from=1&amp;to=2</loc></sitemap>
    <sitemap><loc>https://shop.ca/sitemap_pages_1.xml</loc></sitemap><sitemap><loc> https://shop.ca/sitemap_products_2.xml?from=3&amp;to=4 </loc></sitemap></sitemapindex>`;
  assert.deepEqual(listsIn(xml, 'https://shop.ca'), ['https://shop.ca/sitemap_products_1.xml?from=1&to=2', 'https://shop.ca/sitemap_products_2.xml?from=3&to=4']);
});

test('products with and without a title, in both languages, with signs written twice over', () => {
  const xml = `<urlset><url><loc>https://shop.ca/</loc></url><url><loc>https://shop.ca/products/a-1</loc><image:image><image:title>Ugin&amp;#39;s Fate &amp;amp; more &amp;quot;x&amp;quot;</image:title></image:image></url>
    <url><loc>https://shop.ca/fr/products/b-2</loc></url><url><loc>https://shop.ca/en-us/products/c-3</loc><image:image><image:loc>https://cdn/x.jpg</image:loc><image:title></image:title></image:image></url></urlset>`;
  assert.deepEqual(productsIn(xml), [['a-1', 'Ugin\'s Fate & more "x"'], ['b-2', ''], ['c-3', '']]);
});

test('what a title says: the set, the code, the card', () => {
  assert.equal(setIn('Suspend [448] [Extended Art] [Modern Horizons 2] [Non-Foil]'), 'Modern Horizons 2');
  assert.equal(setIn('Rainbow Flower [MRD-042] Common'), undefined);
  assert.equal(setIn('Arcane Denial (SLD-2489) (Borderless) [null] Foil'), undefined);
  assert.equal(codeIn('Orcus, Prince of Undeath (AFR&-229A) - rare - Foil'), 'AFR');
  const key = t => cardIn(t, index)?.key;
  assert.equal(key('Voldaren Pariah // Abolisher of Bloodlines [Eldritch Moon]'), 'voldaren-pariah');
  assert.equal(key('Abolisher of Bloodlines [Eldritch Moon]'), 'voldaren-pariah');
  assert.equal(key("Leo's Spear - Shadowspear (PZA-017) [Teenage Mutant Ninja Turtles Eternal-Legal]"), 'shadowspear');
  assert.equal(key('Forest - Blue Pack (MacNeil) [Asia Pacific Land Program]'), 'forest');
  assert.equal(key('Fyndhornelfen (Fyndhorn Elves) [30th Anniversary Promos]'), 'fyndhorn-elves');
  assert.equal(key('Emblem - Koth of the Hammer (DDI-0E2) [Misc]'), undefined);
  assert.equal(key('Planeswalker Deck - Koth of the Hammer [Mirrodin Besieged]'), undefined);
});

test('the shops\' own names of sets are learned from their titles', () => {
  assert.equal(learned.magic.get('innistrad-midnight-hunt-commander'), true);
  assert.equal(learned.magic.get('PZA'), true);
  assert.equal(learned.magic.get('base-set'), false);
  assert.equal(learned.magic.get('core-set-2019-tokens'), false);
  assert.equal(keyFor('shock-innistrad-midnight-hunt-commander', ''), 'shock');
  assert.equal(keyFor('shock-base-set', 'Shock (12/99) [Base Set]'), null);
});

// [handle, title, key and rest or null]. Without a title the handle has to be enough.
const CASES = [
  ['dragonback-lancer-tdm-009-tarkir-dragonstorm-foil', 'Dragonback Lancer (TDM-009) [Tarkir: Dragonstorm] Foil', 'dragonback-lancer', 'tdm-009-tarkir-dragonstorm-foil'],
  ['dragonback-lancer-tdm-009-common', '', 'dragonback-lancer', 'tdm-009-common'],
  ['dragonback-lancer-9-tarkir-dragonstorm-non-foil', '', 'dragonback-lancer', '9-tarkir-dragonstorm-non-foil'],
  ['dragonback-lancer-borderless-tarkir-dragonstorm-1', '', 'dragonback-lancer', 'borderless-tarkir-dragonstorm-1'],
  ['sakashimas-will-91-cmr', '', 'sakashimas-will', '91-cmr'], ['sakashimas-will-borderless-11-cmr-1', '', 'sakashimas-will', 'borderless-11-cmr-1'],
  ['duress-apc', '', 'duress', 'apc'], ['duress-105-383-tdm', 'Duress (105/383) (TDM)', 'duress', '105-383-tdm'],
  // The longest name
  ['fire-ambush-portal-three-kingdoms', '', 'fire-ambush', 'portal-three-kingdoms'], ['fire-ice-apocalypse', '', 'fire', 'ice-apocalypse'], ['fire-apocalypse', '', 'fire', 'apocalypse'],
  ['voldaren-pariah-abolisher-of-bloodlines-eldritch-moon', '', 'voldaren-pariah', 'abolisher-of-bloodlines-eldritch-moon'],
  ['monster-mashup-unfinity', '', 'monster-mashup', 'unfinity'], ['monster-mash-up-unfinity', '', 'monster-mash-up', 'unfinity'],
  // Older pages of La Crypte
  ['mtg-creeping-corrosionmirrodin-besieged', '', 'creeping-corrosion', '/mtg-creeping-corrosionmirrodin-besieged'], ['mtg-forest-64mirrodin', '', 'forest', '/mtg-forest-64mirrodin'],
  ['mtg-twoheaded-giantdominaria', '', 'two-headed-giant', '/mtg-twoheaded-giantdominaria'], ['mtg-creeping-corrosionmirrodin-besieged-1', 'Creeping Corrosion [Mirrodin Besieged]', 'creeping-corrosion', '/mtg-creeping-corrosionmirrodin-besieged-1'],
  // Other names on the card, letters with dots, blanks, slips of the shop
  ['leos-spear-shadowspear-pza-017-teenage-mutant-ninja-turtles-eternal-legal', '', 'shadowspear', '/leos-spear-shadowspear-pza-017-teenage-mutant-ninja-turtles-eternal-legal'],
  ['donnies-bo-pza-017-mythic', '', 'shadowspear', '/donnies-bo-pza-017-mythic'], ['forest-of-fear-fire-ambush-secret-lair-drop', '', 'fire-ambush', '/forest-of-fear-fire-ambush-secret-lair-drop'],
  ['rick-steadfast-leader-sld-143-secret-lair-drop', 'Rick, Steadfast Leader (SLD-143) [Secret Lair Drop]', 'greymond-avacyns-stalwart', '/rick-steadfast-leader-sld-143-secret-lair-drop'],
  ['u-s-s-discovery-at-black-alert-trk-474-star-trek', '', 'uss-discovery-at-black-alert', '/u-s-s-discovery-at-black-alert-trk-474-star-trek'],
  ['knight-in-_____-armor-unf-017-unfinity', '', 'knight-in-armor', '/knight-in-_____-armor-unf-017-unfinity'],
  ['fire-hambush-portal-three-kingdoms', 'Fire Ambush [Portal Three Kingdoms]', 'fire-ambush', '/fire-hambush-portal-three-kingdoms'],
  ['emblem-of-the-warmind-mirrodin', 'Emblem of the Warmind [Mirrodin]', 'emblem-of-the-warmind', 'mirrodin'],
  // No single Magic cards
  ['goblin-token-core-set-2019-tokens', 'Goblin Token [Core Set 2019 Tokens]'], ['goblin-token-tarkir-dragonstorm', ''], ['forest-art-card-tarkir-dragonstorm-art-series', ''], ['shock-oversized-apocalypse', ''], ['shock-over', 'Shock (Arena League) (OVER)'], ['duress-yellow-mon054-mon', 'Duress (Yellow) (MON054) (MON)'],
  ['maha-its-feather-night-tarkir-dragonstorm', 'Maha, Its Feather Night [Tarkir: Dragonstorm]'], ['forest-green-sleeves', 'Forest Green Sleeves'], ['shock-jumpstart-historic-horizons', ''],
  ['soul-exchange-bp01-en041-starfoil-rare-unlimited', 'Soul Exchange - BP01-EN041 - Starfoil Rare - Unlimited'], ['zap-yellow-arc145-unlimited-edition-rainbow-foil', 'Zap (Yellow) [ARC145] Unlimited Edition Rainbow Foil'],
  ['lance-159-195-swsh12-silver-tempest-reverse-holofoil', ''], ['shock-unlimited', ''], ['tarkir-dragonstorm-bundle', 'Tarkir: Dragonstorm - Bundle'], ['shock', ''], ['forest', 'Forest']];
for (const [handle, title, key = null, rest] of CASES) test(`${handle}${title && ` | ${title}`}`, () => { assert.equal(keyFor(handle, title), key); if (key) assert.equal(restOf(key, handle), rest); });

test('files: the bucket of the key, and as many as last time while they have about the right size', () => {
  const cards = new Map(Array.from({ length: 4000 }, (_, i) => [`card-${i}`, { taps: new Set(['tdm-009-tarkir-dragonstorm', 'tdm-008-tarkir-dragonstorm']) }])), files = pack(cards);
  assert.ok(files.length > 5 && files.every(f => f.length < 35e3));
  assert.deepEqual(JSON.parse(files[bucket('card-7', files.length)])['card-7'], { taps: ['tdm-008-tarkir-dragonstorm', 'tdm-009-tarkir-dragonstorm'] });
  assert.equal(pack(cards, files.length + 1).length, files.length + 1);
  assert.equal(pack(cards, 100).length, files.length);
});

// Two shops of ours, no network. A shop's products are [handle, title] pairs, or null if it does not answer.
const SHOPS = [{ id: 'one', name: 'One', site: 'https://one.ca' }, { id: 'two', name: 'Two', site: 'https://www.two.ca' }];
const dir = () => mkdtempSync(join(tmpdir(), 'cards-')), quiet = () => {};
const web = shops => () => async url => {
  const u = new URL(url), json = data => JSON.stringify({ data });
  if (u.host === 'api.scryfall.com') { if (u.pathname.endsWith('card-names')) return json(NAMES); if (u.pathname === '/sets') return json(SETS); throw new Error(`${url} answered 503`); }
  const list = shops[u.host]; if (!list) throw new Error(`${url} answered nothing`);
  if (u.pathname === '/sitemap.xml') return `<loc>${u.origin}/sitemap_products_1.xml?from=1&amp;to=9</loc><loc>${u.origin}/fr/sitemap_products_1.xml?from=1&amp;to=9</loc>`;
  assert.equal(u.href, `${u.origin}/sitemap_products_1.xml?from=1&to=9`);
  return list.map(([h, t]) => `<url><loc>${u.origin}/products/${h}</loc>${t ? `<image:title>${t}</image:title>` : ''}</url>`).join('');
};
const run = async (shops, last) => { const out = dir(); await build({ out, last, shops: SHOPS, ask: web(shops), today: last ? '2027-01-02' : '2026-12-26', log: quiet }); return out; };
const read = out => { const info = JSON.parse(readFileSync(join(out, 'cards.json'), 'utf8')), all = {}; for (const f of readdirSync(join(out, 'names'))) Object.assign(all, JSON.parse(readFileSync(join(out, 'names', f), 'utf8'))); return { info, all }; };
const FIRST = [['dragonback-lancer-tdm-009-common', ''], ['shock-dominaria', 'Shock [Dominaria]'], ['opt-dominaria', 'Opt [Dominaria]'], ['shock-dominaria', 'Shock [Dominaria]'], ['kingdomino', 'Kingdomino']];

test('from sitemaps to files', async () => {
  const { info, all } = read(await run({ 'one.ca': FIRST, 'www.two.ca': [['mtg-shockdominaria', '']] }));
  assert.deepEqual(info, { format: 1, at: '2026-12-26', files: 1, shops: { one: { pages: 3, at: '2026-12-26' }, two: { pages: 1, at: '2026-12-26' } } });
  assert.deepEqual(all, { 'dragonback-lancer': { one: ['tdm-009-common'] }, opt: { one: ['dominaria'] }, shock: { one: ['dominaria'], two: ['/mtg-shockdominaria'] } });
  assert.equal(keyOf('Fire // Ice'), 'fire');
});

test('a shop that does not answer, or has far fewer pages, keeps those of last time', async () => {
  const last = await run({ 'one.ca': FIRST, 'www.two.ca': [['mtg-shockdominaria', '']] });
  for (const one of [null, FIRST.slice(0, 2)]) {
    const { info, all } = read(await run({ 'one.ca': one, 'www.two.ca': [['duress-dominaria', '']] }, last));
    assert.deepEqual(info.shops, { one: { pages: 3, at: '2026-12-26' }, two: { pages: 1, at: '2027-01-02' } });
    assert.deepEqual(all, { 'dragonback-lancer': { one: ['tdm-009-common'] }, duress: { two: ['dominaria'] }, opt: { one: ['dominaria'] }, shock: { one: ['dominaria'] } });
  }
});

test('nothing is written if no shop answers', async () => {
  const last = await run({ 'one.ca': FIRST, 'www.two.ca': [['mtg-shockdominaria', '']] }), out = dir();
  await assert.rejects(build({ out, last, shops: SHOPS, ask: web({}), log: quiet }), /No shop/);
  assert.ok(!existsSync(join(out, 'cards.json')) && !existsSync(join(out, 'names')));
});

test('a list that is not found for a moment does not cost the shop, nor one of fifty that never comes', async () => {
  const site = 'https://shop.ca', url = n => `${site}/sitemap_products_${n}.xml?from=${n}&to=${n}`, all = n => Array.from({ length: n }, (_, i) => i + 1), said = [];
  const web = (n, fails) => { const asked = {}; return async u => { if (u.endsWith('/sitemap.xml')) return all(n).map(i => `<sitemap><loc>${url(i).replace('&', '&amp;')}</loc></sitemap>`).join(''); const i = all(n).find(i => u === url(i)); asked[i] = (asked[i] || 0) + 1; if (asked[i] <= (fails[i] || 0)) throw new Error('404'); return `<url><loc>${site}/products/p-${i}</loc></url>`; }; };
  const read = (n, fails) => readShop({ name: 'Shop', site }, web(n, fails), m => said.push(m), 1).then(l => l.length);
  assert.equal(await read(10, { 3: 1, 7: 2 }), 10); assert.equal(said.length, 0); assert.equal(await read(50, { 9: 99 }), 49); assert.match(said[0], /without 1 of 50/);
  await assert.rejects(read(50, { 9: 99, 10: 99 }), /2 of 50/); await assert.rejects(readShop({ name: 'Shop', site }, web(9, {}), () => {}, 1, -1), /too slow/); await assert.rejects(read(30, Object.fromEntries(all(30).map(i => [i, 99]))), /404/);
});

test('a shop that says "too many requests" is asked more slowly, and what went wrong is counted', async () => {
  const real = globalThis.fetch, at = []; let n = 0; globalThis.fetch = async () => { at.push(Date.now()); n++; return n === 2 ? new Response('', { status: 429 }) : n === 5 ? new Response('', { status: 404 }) : new Response('x'); };
  try { const ask = asker({ gap: 20, pause: 5 }); for (let i = 0; i < 4; i++) assert.equal(await ask('https://shop.ca/x'), 'x'); assert.deepEqual(ask.odd, { 404: 1, 429: 1 }); assert.ok(at[1] - at[0] >= 18 && at[3] - at[2] >= 38, at.map(t => t - at[0]).join()); } finally { globalThis.fetch = real; }
});

test('a shop that says "not found" to everything once it was asked too often is still read to the end', async () => {
  const real = globalThis.fetch, site = 'https://shop.ca', n = 60, seen = []; let refused = 0;
  globalThis.fetch = async url => { const now = Date.now(); seen.push(now); if (seen.filter(t => t > now - 200).length > 20) { refused++; return new Response('', { status: 404 }); }
    return new Response(url.endsWith('/sitemap.xml') ? Array.from({ length: n }, (_, i) => `<sitemap><loc>${site}/sitemap_products_${i + 1}.xml?from=1&amp;to=2</loc></sitemap>`).join('') : `<url><loc>${site}/products/p-${/products_(\d+)/.exec(url)[1]}</loc></url>`); };
  try { const l = await readShop({ name: 'Shop', site }, asker({ gap: 3, pause: 8 }), quiet, 60); assert.equal(new Set(l).size, n); assert.ok(refused > 0 && refused < n, String(refused)); } finally { globalThis.fetch = real; }
});
test('one shop alone: the others stay as they were, and are not asked', async () => {
  const good = { 'one.ca': FIRST, 'www.two.ca': [['mtg-shockdominaria', '']] }, last = await run(good), asked = [], out = dir(), one = SHOPS[0], ask = web(good);
  await build({ out, last, shops: SHOPS, only: [one.id], ask: (...a) => { const f = ask(...a); return (u, ...b) => { asked.push(u); return f(u, ...b); }; }, today: '2027-02-03', log: quiet });
  const [was, now] = [last, out].map(d => JSON.parse(readFileSync(join(d, 'cards.json')))); assert.deepEqual(Object.keys(now.shops).sort(), Object.keys(was.shops).sort()); assert.equal(now.shops[one.id].at, '2027-02-03'); for (const s of SHOPS.slice(1)) assert.deepEqual(now.shops[s.id], was.shops[s.id]);
  assert.ok(asked.length && asked.every(u => u.startsWith(one.site) || u.includes('scryfall')), asked.join());
});
