// The shops of Australia, for Shop Search (places.js says what the parts mean).
//
// Checked on 1 January 2027: the terms of Urban Empire Collectables, Games Empire and The Cardhub (/policies/terms-of-service) forbid "to spam, phish, pharm, pretext, spider,
// crawl, or scrape". Those of Good Games say nothing of the kind, and its robots.txt allows the lists, but the lists themselves could not be seen yet.
const find = site => `https://${site}/search?q=`;
const waiting = [
  { id: 'goodgames', name: 'Good Games', city: 'many cities', site: 'https://www.goodgames.com.au', free: 75, fee: 9.5 }, // goodgames.com.au/policies/shipping-policy; to New Zealand from $18, by weight
];
const links = [
  ['Magic shops', [['Decked Out Gaming', '', 'https://www.deckedoutgaming.com/catalog'], ['Eternal Magic', 'Perth, WA', 'https://eternalmagic.cc', 'WA'], ['Games Empire', 'Castle Hill, NSW', find('gamesempire.com.au'), 'NSW'], ['Mind Games', 'Melbourne, VIC', 'https://www.m-g.com.au', 'VIC'], ['More Than Meeples', '', 'https://morethanmeeples.com.au'], ['MTG Mate', '', 'https://www.mtgmate.com.au'], ['TCG Singles', '', 'https://tcgsingles.com.au'],
    ['The Cardhub', '', find('thecardhubaustralia.com.au')], ['Urban Empire Collectables', 'Newcastle, NSW', find('urbanempirecollectables.com'), 'NSW']]],
  ['Marketplaces and big stores', [['Amazon', '', 'https://www.amazon.com.au/s?k='], ['eBay', '', 'https://www.ebay.com.au/sch/i.html?_nkw='], ['Google Shopping', '', 'https://www.google.com.au/search?tbm=shop&q=']]],
];
export default { boxes: [], cards: [], waiting, links, noCards: ['Amazon'] };
