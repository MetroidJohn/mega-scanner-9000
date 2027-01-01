// The shops of New Zealand, for Shop Search (places.js says what the parts mean). None is read live yet: see shops-us.js.
const links = [
  ['Magic shops', [['Goblin Games', 'Wellington', 'https://goblingames.nz'], ['JB Hi-Fi', '', 'https://www.jbhifi.co.nz/collections/collectibles-merchandise/magic-the-gathering'], ['Pop Stop', 'Auckland', 'https://popstop.co.nz']]],
  ['Marketplaces and big stores', [['eBay Australia', '', 'https://www.ebay.com.au/sch/i.html?_nkw='], ['Google Shopping', '', 'https://www.google.co.nz/search?tbm=shop&q=']]],
];
export default { boxes: [], cards: [], waiting: [], links, noCards: ['JB Hi-Fi', 'Pop Stop'] };
