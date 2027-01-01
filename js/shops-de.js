// The shops of Germany, for Shop Search (places.js says what the parts mean).
//
// The terms of Adventure Cardz (adventurecardz.de/policies/terms-of-service, read on 1 January 2027) say nothing of automated reading, and its robots.txt allows the lists, but the
// lists themselves could not be seen yet. At the other four nobody has looked.
const waiting = [
  { id: 'adventure', name: 'Adventure Cardz', city: 'Hamburg', site: 'https://adventurecardz.de', free: 200, fee: 5.99, sells: 'boxes' }, // to the Netherlands €15.99
  { id: 'battlebear', name: 'Battle Bear', city: 'Saarbrücken', site: 'https://www.battle-bear-sb.de', sells: 'boxes' },
  { id: 'cosmos', name: 'Cardcosmos', city: '', site: 'https://cardcosmos.de', sells: 'boxes' },
  { id: 'lms', name: 'LMS Handel', city: '', site: 'https://lms-handel.de', sells: 'boxes' },
  { id: 'mu', name: 'MU Collectibles', city: '', site: 'https://www.mucollectibles.de', free: 200, sells: 'boxes' },
];
const links = [
  ['Magic shops', [['Gate to the Games', '', 'https://www.gate-to-the-games.de/Magic-the-Gathering-Karten/Magic-Displays/'], ['Magic-Feel', '', 'https://www.magic-feel.de/magic-the-gathering/displays/'], ['Trader-Online', '', 'https://trader-online.de/en/magic-the-gathering/displays-boxes/booster-displays/']]],
  ['Marketplaces and big stores', [['Cardmarket', 'many sellers in one', 'https://www.cardmarket.com'], ['Amazon', '', 'https://www.amazon.de/s?k='], ['eBay', '', 'https://www.ebay.de/sch/i.html?_nkw='], ['Google Shopping', '', 'https://www.google.de/search?tbm=shop&q=']]],
];
export default { boxes: [], cards: [], waiting, links, noCards: ['Amazon'] };
