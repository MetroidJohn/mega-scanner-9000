// The shops of the United Kingdom, for Shop Search (places.js says what the parts mean).
//
// None is read live. Parabox, Binderly, Card Goblin and The Gamers Lodge were checked on 1 January 2027: the terms of all four (/policies/terms-of-service) forbid "to spam,
// phish, pharm, pretext, spider, crawl, or scrape". So do those of Partisan Games and, as far as a search showed them, Thistle Tavern.
const find = site => `https://${site}/search?q=`;
const links = [
  ['Magic shops', [['Big Orbit Cards', '', 'https://www.bigorbitcards.co.uk/magic-the-gathering/'], ['Binderly', 'Ely', find('www.binderly.co.uk')], ['Card Goblin', 'Loughborough', find('www.cardgoblin.shop')], ['Chaos Cards', '', 'https://www.chaoscards.co.uk'], ['Magic Madhouse', '', 'https://magicmadhouse.co.uk/magic-the-gathering'], ['Moore Collectables', 'York', 'https://moorecollectables.co.uk/category/magic-the-gathering'],
    ['Packrat', '', 'https://www.packratt.co.uk/categories/magic-the-gathering'], ['Parabox', 'Market Harborough', find('parabox.co.uk')], ['Partisan Games', 'Andover', 'https://www.partisangames.co.uk/collections/magic-the-gathering'], ['Tabletop Dominion', 'Accrington', 'https://tabletopdominion.com/collections/magic-the-gathering'], ['The Gamers Lodge', 'Liverpool', find('thegamerslodge.com')], ['Thistle Tavern', 'Aberdeen', 'https://thistletavern.com']]],
  ['Marketplaces and big stores', [['Cardmarket', 'many sellers in one', 'https://www.cardmarket.com'], ['Amazon', '', 'https://www.amazon.co.uk/s?k='], ['eBay', '', 'https://www.ebay.co.uk/sch/i.html?_nkw='], ['Google Shopping', '', 'https://www.google.co.uk/search?tbm=shop&q=']]],
];
export default { boxes: [], cards: [], waiting: [], links, noCards: ['Amazon', 'Binderly', 'Parabox'] };
