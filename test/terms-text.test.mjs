// node --test test/terms-text.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { compile } from '../js/query.js';
import { terms } from '../js/terms-text.js';

// Made-up cards, as facts.js describes them. `hits` gives the letters of those that a search finds.
const card = (id, name, text, more = {}) => ({ id, name, kw: more.kw, faces: [{ name, text, ...more }] });
const cards = [
  card('a', 'Ember Bolt', 'Ember Bolt deals 3 damage to any target.', { flavor: 'The *sparks* remember.\n\u2014Jaya', artist: 'Zoltan Boros & Gabor Szikszai' }),
  card('b', "Mira's Garden", '{T}: Add {G}.\n{2}{G/W}, {T}: Draw a card.', { wm: 'selesnya', artist: 'Volkan Baǵa' }),
  card('c', 'Vael, Tide-Caller', 'Flying\nWhen Vael enters, draw two cards.', { kw: ['Flying'], flavor: '"I don\'t drown."' }),
  card('d', 'Stone Sentry', "Defender (This creature can't attack.)\nWhen this creature dies, draw a card.", { kw: ['Defender'] }),
  { id: 'e', name: 'Frost // Flame', faces: [{ name: 'Frost', text: 'Tap target creature.', artist: 'Ann Lee' }, { name: 'Flame', text: 'Flame deals 2 damage to target creature.', artist: 'Bo Dahl' }] },
  card('f', 'Orin Vex', '+1: Draw a card.\n\u22123: Orin Vex deals 4 damage to any target.\n\u22127: You get an emblem with "This emblem deals 9 damage."'),
  card('g', 'The Long Winter', '(As this Saga enters, add a lore counter.)\nI, II \u2014 Create a 1/1 white Soldier creature token.\nIII \u2014 Creatures get -2/-2 until end of turn.'),
  card('h', 'Kennerüd the Bold', 'Kennerüd gets +2/+2.\n{U}{U}: Untap Kennerüd the Bold.'),
  card('i', 'Fear', 'Enchanted creature has fear.'),
  card('j', 'From the Depths', 'Return target creature card from your graveyard to your hand.'),
  card('k', "Will-o'-the-Marsh", 'First strike\nLandfall \u2014 Whenever a land you control enters, this creature gets +X/+0.', { kw: ['First strike', 'Landfall'] }),
  card('l', 'Blank Page', undefined, { artist: 'A. M. Sorrel' }),
];
const run = q => compile(q, terms), hits = q => { const { test } = run(q); return test ? cards.filter(test).map(c => c.id).join('') : 'none'; }, note = q => run(q).notes.join(' ');
const all = pairs => { for (const [q, want] of Object.entries(pairs)) assert.equal(hits(q), want, q); };

test('names', () => {
  all({ bolt: 'a', 'garden mira': 'b', miras: 'b', willothe: 'k', 'tide-caller': 'c', kennerud: 'h', 'Kennerüd': 'h', 'name:flame': 'e', 'name="frost //"': 'e', 'name!=a': 'adfghj', '& page': 'l' });
  all({ '"ember bolt"': 'a', '"bolt ember"': '', '"miras garden"': '', '"mira\u2019s garden"': 'b', '"vael tide"': '', '"vael, tide"': 'c', '"kennerud"': 'h' });
  all({ '!flame': 'e', '!"frost // flame"': 'e', '!ember': '', '!"ember bolt"': 'a', '!"vael tide caller"': 'c', '!"WILL O THE MARSH"': 'k', 'name:/^the/': 'g', 'name:/\\bfro/': 'ej' });
});
test('rules text, with and without the parts in brackets', () => {
  all({ 'o:"draw a card"': 'bdf', 'o:draw': 'bcdf', 'oracle:"deals 2"': 'e', 'o:tap': 'eh', 'o:"tap target" o:"deals 2"': 'e', '-o:creature -o:card': 'ahl', 'o:"creature card" or o:"lore counter"': 'j' });
  all({ "o:\"can't attack\"": '', "fo:\"can't attack\"": 'd', 'fulloracle:"(as this"': 'g', 'o:/defender$/': 'd', 'o:{g}': 'b', 'o:"{2}{g/w}, {t}"': 'b', 'o:{T}:': 'b', 'o:+2/+2': 'h', 'o="1/1"': 'g', 'o!=a': 'l' });
});
test('~ is the card itself', () => {
  all({ 'o:"~ deals"': 'aef', 'o:"ember bolt deals"': 'a', 'o:"when ~"': 'cd', 'o:"when vael enters"': 'c', 'o:"~ gets"': 'hk', 'o:"untap ~."': 'h', 'fo:"(~ can\'t"': 'd', 'fo:"as ~ enters"': 'g', 'o:/^~ deals \\d/': 'ae', 'o:"~ gets" -o:~.': 'k' });
  // An emblem is not the card, and Fear speaks of the keyword. But From the Depths is called "From" for short, at Scryfall too.
  all({ 'o:"this emblem"': 'f', 'o:/"~/': '', 'o:"has ~"': '', 'o:"card ~ your"': 'j' });
});
test('how phones type', () => {
  all({ 'o:"-3:"': 'f', 'o:"\u22123:"': 'f', 'o:"\u20133:"': 'f', 'o:-7': 'f', 'o:"iii -"': 'g', 'o:"iii --"': 'g', 'o:"iii \u2014"': 'g', 'o:"landfall - whenever"': 'k', 'o:"landfall \u2013 whenever"': 'k', 'o:"-1"': '', 'o:"draw  a card"': 'bdf' });
  all({ 'o:"flying when ~ enters"': 'c', 'o:" flying"': '', 'o:\u201cgets +2/+2.\u201d': 'h', 'fo:"can\u2019t"': 'd', 'ft:"i don\u2019t"': 'c', 'ft:"the sparks remember"': 'a', 'ft:"the *sparks*"': 'a', 'ft:"remember. --jaya"': 'a', 'o:kennerud': 'h' });
});
test('keywords, flavor text, artists, watermarks', () => {
  all({ 'kw:flying': 'c', 'keyword:"first strike"': 'k', 'kw:FirstStrike': 'k', 'kw:landf': '', '-kw:flying o:flying': '', 'ft:drown': 'c', 'flavor:/^\u2014jaya$/': 'a', 'wm:Selesnya': 'b', 'wm:sel': '', 'watermark!=selesnya name:mira': '' });
  all({ 'a:boros': 'a', 'a:"boros gabor"': 'a', 'a:"gabor boros"': '', 'a:baga': 'b', 'artist:Baǵa': 'b', 'a:"am sorrel"': 'l', 'a:dahl': 'e', 'a="ann lee"': 'e', 'a:/^bo/': 'e' });
});
test('regular expressions and their shorthands', () => {
  all({ 'o:/draw (a|two) cards?/': 'bcdf', 'o:/DEALS \\d+/': 'aef', 'o:/flying.*vael/': '', 'o:/flying\\nwhen/': 'c', 'o:/flying[^x]when/': '', 'o:/flying\\swhen/': 'c', 'o:/\\bstrike$/': 'k', 'o:/\\ytap\\y/': 'e', 'o:/[[:digit:]] damage/': 'aef', 'o:/kennerüd/': 'h', 'o:/^\u22123/': 'f', 'o:/1\\/1/': 'g' });
  all({ 'o:/\\sm/': 'bh', 'o:/\\ss: draw/': 'b', 'o:/\\sm: draw/': '', 'o:/\\sc{2}/': 'h', 'o:/\\smr/': 'h', 'o:/\\smr: \\w+ \\smr/': '', 'o:/\\smh/': 'b', 'o:/\\smp/': '', 'o:/\\spt/': 'g', 'o:/\\spp/': 'hk', 'o:/\\smm/': 'g' });
});
test('what makes no sense is said in words, and left out', () => {
  for (const [q, want] of [['o:/draw (a/', /\u201c\(\u201d in it is never closed\.$/], ['o:/a)/', /never opened/], ['o:/[a-/', /\u201c\[\u201d/], ['o:/*/', /in front of/], ['o:/{2}/', /backslash/], ['name:/a{2,1}/', /does not fit together/], ['kw:first', /kw:"first strike"/], ['kw:draw', /o:draw/], ['a:&', /no letter/], ['o>3', /for numbers.*o:3\.$/], ['ft<="a b"', /ft:"a b"\.$/]]) { assert.match(note(q), want, q); assert.equal(hits(q), 'none', q); }
  assert.equal(note('bolt o:"~ deals" kw:sneak'), '', 'a new keyword is no mistake'); assert.equal(hits('bolt o:/(/'), 'a');
});
