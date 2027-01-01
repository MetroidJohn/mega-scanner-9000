// The shops of France, for Shop Search (places.js says what the parts mean).
//
// None is read live. Relic's terms of sale say nothing of it, but its legal notice (relictcg.com/pages/mentions-legales, article 6, read on 1 January 2027) forbids "toute utilisation,
// reproduction, diffusion ... de toute ou partie du site". The terms of DestockTCG and DracauGames forbid robots, automatic requests and the watching of prices.
const links = [
  ['Magic shops', [['DestockTCG', '', 'https://en.destocktcg.fr'], ['DracauGames', '', 'https://www.dracaugames.com'], ['Mizou TCG', '', 'https://mizoutcg.fr'], ['Planet Game', '', 'https://www.planet-game.fr/11-magic-the-gathering'], ['Play-In', '', 'https://www.play-in.com/fr/gamme/1/magic'], ['Relic', 'Toulouse', 'https://www.relictcg.com/search?q='], ['The Vaults', '', 'https://thevaults.fr/brand/3-magic-the-gathering'], ['Wizcard', '', 'https://www.wizcard.fr']]],
  ['Marketplaces and big stores', [['Cardmarket', 'many sellers in one', 'https://www.cardmarket.com'], ['Amazon', '', 'https://www.amazon.fr/s?k='], ['eBay', '', 'https://www.ebay.fr/sch/i.html?_nkw='], ['Google Shopping', '', 'https://www.google.fr/search?tbm=shop&q=']]],
];
export default { boxes: [], cards: [], waiting: [], links, noCards: ['Amazon'] };
