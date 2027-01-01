// The shops of the Netherlands, for Shop Search (places.js says what the parts mean). Links only: no shop there is known to have an open product list.
const links = [
  ['Magic shops', [['Bazaar of Magic', '', 'https://www.bazaarofmagic.eu'], ['De Dondersteen', '', 'https://de-dondersteen.nl'], ['Spellenwinkel', '', 'https://spellenwinkel.nl'], ['Tafelridder', '', 'https://tafelridder.nl']]],
  ['Marketplaces and big stores', [['Cardmarket', 'many sellers in one', 'https://www.cardmarket.com'], ['Amazon', '', 'https://www.amazon.nl/s?k='], ['eBay', '', 'https://www.ebay.nl/sch/i.html?_nkw='], ['Google Shopping', '', 'https://www.google.nl/search?tbm=shop&q=']]],
];
export default { boxes: [], cards: [], waiting: [], links, noCards: ['Amazon'] };
