// node --test test/cardshops.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ask, bucket, compare, keyOf, pagesFor, readProduct, readSku, shipped } from '../js/cardshops.js';
import { ONTARIO, nearby } from '../js/places.js';
const { cards: CARD_SHOPS } = await nearby(ONTARIO);

const card = (name, num, code, set) => ({ name, num, code, set }), TDM = 'Tarkir: Dragonstorm', assault = card('Dragonback Assault', '179', 'tdm', TDM), rare = { ...assault, num: '355' };
const pages = (c, ...l) => pagesFor(c, l).map(p => `${p.handle}${p.foil == null ? '' : p.foil ? ' (foil)' : ' (regular)'}${p.sure ? '!' : ''}`);

test('the page of this printing, however a shop writes it', () => {
  assert.deepEqual(pages(assault, 'tdm-179-tarkir-dragonstorm-foil', 'tdm-179-tarkir-dragonstorm', 'borderless-tdm-355-tarkir-dragonstorm', 'pptdm-179-promo-pack-tarkir-dragonstorm-x').slice(0, 2), ['dragonback-assault-tdm-179-tarkir-dragonstorm (regular)!', 'dragonback-assault-tdm-179-tarkir-dragonstorm-foil (foil)!']);
  assert.deepEqual(pages(card('Dragonback Lancer', '9', 'tdm', TDM), 'tdm-009-common', 'tdm-009-common-foil', 'tdm-090-common', 'art-card-3-54-tarkir-dragonstorm-art-series'), ['dragonback-lancer-tdm-009-common (regular)!', 'dragonback-lancer-tdm-009-common-foil (foil)!']);
  assert.deepEqual(pages(assault, '179-tarkir-dragonstorm-non-foil', '179-tarkir-dragonstorm-foil', '355-borderless-tarkir-dragonstorm-foil'), ['dragonback-assault-179-tarkir-dragonstorm-foil (foil)!', 'dragonback-assault-179-tarkir-dragonstorm-non-foil (regular)!']);
  assert.deepEqual(pages(card('Doubling Season', '11', 'pza', 'Teenage Mutant Ninja Turtles Source Material'), 'borderless-11-pza', '216-2x2', '111-pza'), ['doubling-season-borderless-11-pza!']);
});
test('where the address has no number, the likeliest comes first, and the page itself decides', () => {
  const l = ['borderless-tarkir-dragonstorm', 'tarkir-dragonstorm', 'tarkir-dragonstorm-1', 'dragons-of-tarkir', 'commander-2018'];
  assert.deepEqual(pages(assault, ...l), ['dragonback-assault-tarkir-dragonstorm', 'dragonback-assault-tarkir-dragonstorm-1', 'dragonback-assault-borderless-tarkir-dragonstorm']);
  // A set under another name, a number in front of it, both names of a two-faced card, and an address of its own kind
  assert.deepEqual(pages(card('Celestial Judgment', '4', 'mic', 'Midnight Hunt Commander'), 'innistrad-midnight-hunt-commander', 'midnight-hunt'), ['celestial-judgment-innistrad-midnight-hunt-commander', 'celestial-judgment-midnight-hunt']);
  assert.deepEqual(pages(card('Plains', '272', 'mkm', 'Murders at Karlov Manor'), '0272-murders-at-karlov-manor', '0271-murders-at-karlov-manor', 'murders-at-karlov-manor'), ['plains-0272-murders-at-karlov-manor!', 'plains-murders-at-karlov-manor']);
  assert.deepEqual(pages(card('Fire // Ice', '128', 'apc', 'Apocalypse'), 'ice-apocalypse', 'ice-modern-horizons-2'), ['fire-ice-apocalypse']);
  assert.deepEqual(pages(card('Creeping Corrosion', '78', 'mbs', 'Mirrodin Besieged'), '/mtg-creeping-corrosionmirrodin-besieged'), ['mtg-creeping-corrosionmirrodin-besieged']);
  assert.deepEqual(pages(card('Resurrection Orb', '165', '40k', 'Warhammer 40,000 Commander'), 'universes-beyond-warhammer-40-000'), ['resurrection-orb-universes-beyond-warhammer-40-000']);
  assert.deepEqual(pages(card('Leonardo, Leader in Blue', '196', 'tmt', 'Teenage Mutant Ninja Turtles'), 'tmt-196-teenage-mutant-ninja-turtles-foil-1'), ['leonardo-leader-in-blue-tmt-196-teenage-mutant-ninja-turtles-foil-1 (foil)!']);
});
test('The List, promos, special guests, and pages with nothing but the code of the set', () => {
  const fits = (c, page, title, sku) => { const [p] = pagesFor(c, [page]); return !!p && !!readProduct({ title, variants: [{ title: 'Near Mint', price: 100, available: true, sku }] }, c, p); };
  const list = card('Blood Crypt', 'DIS-171', 'plst', 'The List'), own = card('Blood Crypt', '171', 'dis', 'Dissension'); assert.ok(fits(list, 'the-list', 'Blood Crypt [The List]', 'LIST-DIS-171/180-EN-NF-1')); assert.ok(!fits(own, 'the-list', 'Blood Crypt [The List]', 'LIST-DIS-171/180-EN-NF-1')); assert.ok(!fits({ ...list, num: 'RTR-171' }, 'the-list', 'Blood Crypt [The List]', 'LIST-DIS-171/180-EN-NF-1'));
  assert.ok(fits(list, 'list-171-the-list-reprints', 'Blood Crypt (LIST-171) [The List Reprints]', 'MTG-LIST-171-1GJPAQXRVP-1'));
  const [plain, pack, early] = [['192', 'blb', 'Bloomburrow'], ['192p', 'pblb', 'Bloomburrow Promos'], ['192s', 'pblb', 'Bloomburrow Promos']].map(l => card('Season of Gathering', ...l)), who = (...l) => [plain, pack, early].map(c => +fits(c, ...l)).join('');
  assert.equal(who('blb-192-bloomburrow', 'Season of Gathering (BLB-192) [Bloomburrow]', 'MTG-BLB-192-AAAAAAAAAA-1'), '100'); assert.equal(who('ppblb-192-promo-pack-bloomburrow-promos', 'Season of Gathering (PPBLB-192) [Promo Pack: Bloomburrow Promos]', 'MTG-PPBLB-192-AAAAAAAAAA-1'), '010');
  assert.equal(who('pre-192-bloomburrow-promos-foil', 'Season of Gathering (PRE-192) [Bloomburrow Promos] Foil', 'MTG-PRE-192-F-AAAAAAAAAA-1'), '001'); assert.equal(who('promo-pack-bloomburrow-promos', 'Season of Gathering (Promo Pack) [Bloomburrow Promos]', 'BLB-192-PROMO-EN-NF-1'), '010'); assert.equal(who('192p-bloomburrow-promos', 'Season of Gathering (192) [Bloomburrow Promos]', 'M-BP-SOG-192P-NF-EN-NM'), '010');
  assert.ok(fits(card('Misty Rainforest', '111', 'spg', 'Special Guests'), 'borderless-tarkir-dragonstorm-special-guests', 'Misty Rainforest (Borderless) [Tarkir: Dragonstorm Special Guests]', 'STDM-111-EN-NF-1'));
  assert.ok(fits(card('Mana Geyser', '1821', 'sld', 'Secret Lair Drop'), 'rainbow-foil-secret-lair-drop-series', 'Mana Geyser (Rainbow Foil) [Secret Lair Drop Series]', 'SLD-1821-RAINBOW-EN-FO-1'));
  const noble = card('Faerie Noble', '86', 'hml', 'Homelands'); assert.ok(fits(noble, 'hml', 'Faerie Noble (HML)', '123')); assert.ok(!fits({ ...noble, main: false }, 'hml', 'Faerie Noble (HML)', '123'));
});
test('shops that go by the number at TCGplayer, and say the printing in the title', () => {
  const c = { ...card('Machine Over Matter', '57', 'bro', "The Brothers' War"), tcg: [452639] }, p = title => ({ title, variants: [{ title: 'Near Mint / English / Normal', price: 45, available: true, sku: '7223399' }, { title: 'Near Mint / English / Foil', price: 60, available: false, sku: '7223400' }, { title: 'Near Mint / Japanese / Normal', price: 30, available: true, sku: '7223401' }] });
  const l = pagesFor(c, ['the-brothers-war-452639', 'the-brothers-war-452712', 'bro-57', 'magic-2015']); assert.deepEqual(l.slice(0, 2).map(x => x.handle), ['machine-over-matter-the-brothers-war-452639', 'machine-over-matter-bro-57']);
  assert.deepEqual(readProduct(p('Machine Over Matter [BRO - 57]'), c, l[0]).map(o => [o.foil, o.price, o.stock]), [[false, .45, true], [true, .6, false]]); assert.equal(readProduct(p('Machine Over Matter [BRO - 157]'), c, l[0]), null); assert.equal(readProduct(p('Machine Over Matter [BRR - 57]'), c, l[0]), null);
  const core = card('Shivan Dragon', '281', 'm15', 'Magic 2015'); assert.equal(pagesFor(core, ['magic-2015'])[0]?.handle, 'shivan-dragon-magic-2015');
  assert.deepEqual(pagesFor(card('Forest', '41', 'msc', 'Marvel Super Heroes Commander'), ['surge-foil-msc-41', 'msc-41']).map(x => [x.handle, x.foil]).sort(), [['forest-msc-41', false], ['forest-surge-foil-msc-41', true]]);
});
test('what the code of a product says', () => {
  const is = (sku, code, num, foil, english = true) => assert.deepEqual(readSku(sku), { code, num, foil, english }, sku);
  is('TDM-355-EN-NF-1', 'TDM', '355', false); is('TDM-355-EN-FO-2', 'TDM', '355', true); is('TDM-355-FR-NF-1', 'TDM', '355', false, false); is('MOM-92//92-EN-NF-1', 'MOM', '92//92', false);
  is('MTG-TDM-292-F-E0JAYPNVP1-1', 'TDM', '292', true); is('MTG-TDM-009-N9DAOYGUAY-3', 'TDM', '009', false); is('MTG-LIST-32/169-VU66WUXXW6-1', 'LIST', '32/169', false);
  is('M-EMN-Borrowed_G-14-NM-NF', 'EMN', '14', false); is('M-TD-DA-355-HF-EN-NM', null, '355', true); is('M-TD-DA-355-NF-EN-NM', null, '355', false); is('SIN-MTG-TDM-9-ENG-NM-NF', 'TDM', '9', false);
  for (const odd of ['4656383', '', null, undefined, 'Centaur']) assert.equal(readSku(odd), null);
});
const product = (...variants) => ({ title: 'x', variants: variants.map(([title, price, available, sku]) => ({ title, price, available, sku })) }), page = { handle: 'dragonback-assault-tarkir-dragonstorm', foil: null, sure: false };
test('prices only from the page of the right printing, in English', () => {
  const p = product(['Near Mint', 390, true, 'TDM-179-EN-NF-1'], ['Lightly Played', 350, false, 'TDM-179-EN-NF-2'], ['Near Mint Foil', 460, true, 'TDM-179-EN-FO-1'], ['Near Mint French', 200, true, 'TDM-179-EN-NF-1'], ['Near Mint', 100, true, 'TDM-179-JP-NF-1']);
  assert.deepEqual(readProduct(p, assault, page), [{ foil: false, grade: 'Near mint', price: 3.9, stock: true }, { foil: false, grade: 'Lightly played', price: 3.5, stock: false }, { foil: true, grade: 'Near mint', price: 4.6, stock: true }]);
  assert.equal(readProduct(p, rare, page), null); assert.equal(readProduct(p, { ...assault, code: 'tdc' }, page), null);
  // Without a code only if the address has set and number, and where the code leaves out the set, the address has to have it
  const bare = product(['Near Mint', 99, true, '4656383'], ['Near Mint - Foil', 199, true, '4656384']); assert.equal(readProduct(bare, assault, page), null); assert.deepEqual(readProduct(bare, assault, { ...page, sure: true }).map(o => o.foil), [false, true]);
  const short = product(['Non Foil / Slightly Played', 235, true, 'M-TD-DA-355-NF-EN-SP']); assert.equal(readProduct(short, rare, page)[0].grade, 'Lightly played'); assert.equal(readProduct(short, rare, { ...page, handle: 'dragonback-assault-dominaria' }), null);
  assert.deepEqual(readProduct(product(['LP+ Moncton', 199, true, 'TDM-179-EN-NF-1'], ['NM Saint John Foil', 299, true, 'TDM-179-EN-FO-3'], ['PL', 39, true, 'TDM-179-EN-NF-2']), assault, page).map(o => o.grade), ['Lightly played', 'Near mint', 'Played']);
});
test('the cheapest counts what it costs to have one card sent', () => {
  const by = id => CARD_SHOPS.find(s => s.id === id), offer = (id, ...l) => ({ shop: by(id), failed: false, offers: l.map(([price, grade = 'Near mint', stock = true, foil = false]) => ({ price, grade, stock, foil, url: `${id}/${grade}` })) });
  assert.deepEqual(shipped(by('pioche'), .35), { total: 17.34, about: false, free: false }); assert.deepEqual(shipped(by('pioche'), 150), { total: 150, about: false, free: true }); assert.deepEqual(shipped(by('coin'), 120), { total: 132, about: false, free: false }); assert.equal(shipped(by('f2f'), 1).about, true);
  const r = compare([offer('pioche', [.35]), offer('coin', [.6, 'Near mint'], [.5, 'Lightly played'], [.2, 'Damaged']), offer('collect', [.4]), offer('house', [.3, 'Heavily played']), offer('ea', [.9, 'Near mint', false], [.8, 'Lightly played', false]), offer('gamezilla', [9, 'Near mint', true, true]), { shop: by('crypte'), failed: true, offers: [] }], false);
  assert.deepEqual(r.here.map(x => [x.shop.id, x.price, x.total]), [['coin', .5, 3.5], ['collect', .4, 4.39], ['pioche', .35, 17.34]]); assert.deepEqual(r.here[0].grades.map(g => g.grade), ['Damaged', 'Lightly played', 'Near mint']); assert.equal(r.here[0].url, 'coin/Lightly played');
  assert.deepEqual(r.played.map(x => x.shop.id), ['house']); assert.deepEqual(r.gone.map(x => [x.shop.id, x.price]), [['ea', .9]]); assert.deepEqual(r.none.map(x => x.shop.id), ['gamezilla']); assert.deepEqual(r.quiet.map(x => x.shop.id), ['crypte']);
  assert.deepEqual(compare([offer('gamezilla', [9, 'Near mint', true, true])], true).here.map(x => x.price), [9]);
});
test('asking: only pages that can be this card, each once, and a shop that does not answer spoils nothing', async () => {
  const real = globalThis.fetch, asked = [], key = keyOf(assault.name), at = bucket(key, 64); assert.ok(at >= 0 && at < 64); assert.equal(keyOf('Fire // Ice'), 'fire');
  const shops = { collect: ['tdm-179-tarkir-dragonstorm', 'tdm-179-tarkir-dragonstorm-foil', 'tdm-355-tarkir-dragonstorm'], house: ['borderless-tarkir-dragonstorm', 'tarkir-dragonstorm'], crypte: ['tarkir-dragonstorm'], gamezilla: ['tarkir-dragonstorm', 'borderless-tarkir-dragonstorm'] };
  const json = (v, status = 200) => new Response(JSON.stringify(v), { status });
  globalThis.fetch = async url => { asked.push(url); if (url.endsWith('/cards/cards.json')) return json({ files: 64 }); if (url.endsWith(`/cards/names/${at}.json`)) return json({ [key]: shops });
    if (url.includes('cryptmtg')) throw new TypeError('offline'); if (url.includes('gamezilla') && !url.includes('borderless')) return json(product(['NM', 100, true, 'TDC-179-EN-NF-1'])); if (url.includes('gamezilla')) return json({}, 404);
    return json(product(['Near Mint', url.includes('collect-edition') ? 200 : 300, true, url.includes('collect-edition') ? `MTG-TDM-179-${url.includes('foil') ? 'F-' : ''}AAAAAAAAAA-1` : 'TDM-179-EN-NF-1'])); };
  const again = globalThis.fetch;
  try {
    let steps = 0; const answers = await ask(assault, CARD_SHOPS, () => { steps++; }), r = compare(answers, false); assert.equal(steps, CARD_SHOPS.length); assert.deepEqual(r.here.map(x => [x.shop.id, x.price]), [['collect', 2], ['house', 3]]); assert.deepEqual(r.quiet.map(x => x.shop.id), ['crypte']); assert.ok(r.none.some(x => x.shop.id === 'gamezilla'));
    // The same card twice at a shop, sold out on the likelier page
    const twice = await (async () => { globalThis.fetch = async url => url.endsWith(`/cards/names/${bucket('ox', 64)}.json`) ? json({ ox: { coin: ['tdm-7-tarkir-dragonstorm', '7-tarkir-dragonstorm', 'borderless-tarkir-dragonstorm'] } }) : url.includes('borderless') ? assert.fail('not needed') : json(product(['NM', url.includes('tdm-7') ? 100 : 150, !url.includes('tdm-7'), 'TDM-7-EN-NF-1'])); const keep = globalThis.fetch; const r = compare(await ask(card('Ox', '7', 'tdm', TDM), CARD_SHOPS), false); assert.equal(keep, globalThis.fetch); return r; })(); assert.deepEqual(twice.here.map(x => x.price), [1.5]);
    globalThis.fetch = again; const n = asked.length; assert.ok(!asked.some(u => u.includes('355')) && asked.filter(u => u.includes('houseofcards')).length === 1, asked.join('\n')); assert.ok(asked.every(u => !u.includes('/products/') || u.endsWith('.js?country=CA')));
    await ask(assault, CARD_SHOPS); assert.equal(asked.length, n + 1, 'the pages are remembered for a while; only the shop that did not answer is asked again');
  } finally { globalThis.fetch = real; }
});
