// The shops of Canada, for Shop Search. places.js says what the parts of this file mean, and loads it when it is needed.
//
// Shops listed in `boxes` and `cards` publish their product lists for other web pages to read, and their terms do not forbid
// automated reading (checked December 2026). Shops whose terms do forbid it only ever get a link.
// Delivery to Ontario is from each shop's own shipping page. `all` and `to` are from the shops' shipping policies, read on 1 January 2027. Where
// neither says anything about a province, the price of delivery there is not known: a price for Ontario is never passed off as one for it.

// Most shops add a list for each new set, so tools/find_lists.mjs looks once a day for the ones that are needed. `lists` here is what is read without its answer.
const boxes = [
  { name: "L'Atelier TCG", city: 'Laval', region: 'QC', site: 'https://ateliertcg.com', html: ['/en/magic/booster-boxes/', '/en/magic/collector-booster-boxes/', '/en/magic/bundles/', '/en/magic/commander-decks/'] },
  { name: 'Rémi Card Trader', city: 'Saint-Hubert', region: 'QC', site: 'https://remicardtrader.ca', lists: ['cartes-magic-the-gathering'], free: 175, fee: 15, all: true, to: { 'NT NU YT': { fee: 100 } } },
  { name: 'Zone 151', city: 'Victoriaville', region: 'QC', site: 'https://zone151.ca', lists: ['magic-booster-display', 'magic-collector-booster-box', 'magic-draft-booster', 'magic-commander-deck', 'magic-bundles', 'magic1'], free: 200, all: true },
  { name: 'Taps Games', city: 'Alberta', region: 'AB', site: 'https://tapsgames.com', lists: ['mtg-sealed-boxes', 'magic-the-gathering-commander-sealed-product', 'mtg-aetherdrift'], free: 75, to: { 'AB SK': { free: 50 }, 'BC MB QC': { free: 75 }, 'NB NL NS NT NU PE YT': { free: 150 } } },
  { name: 'Top Shelf', city: 'Oakville', region: 'ON', site: 'https://topshelfco.ca', lists: ['magic-the-gathering-mtg'], free: 249 },
  { name: 'A & C Games', city: 'Toronto', region: 'ON', site: 'https://acgamesonline.com', lists: ['magic-the-gathering-sealed-product', 'mtg-sealed-commander-decks'], free: 170 },
  { name: 'La Pioche', city: 'Québec City', region: 'QC', site: 'https://boutiquelapioche.com', lists: ['magic-the-gathering-produits-scelles'], free: 150, fee: 16.99, to: { QC: { free: 125, fee: 12.99 }, 'AB BC MB NB NS PE SK': { free: 300, fee: 27.99 }, 'NL NT NU YT': { fee: 34.99 } } },
  { name: 'Le Coin du Jeu', city: 'Quebec', region: 'QC', site: 'https://www.lecoindujeu.ca', lists: ['booster-boxes-and-bundles', 'commander-decks', 'magic-the-gathering-sealed-canada'], free: 150, fee: 20 },
  { name: 'House of Cards', city: 'Abbotsford, BC', region: 'BC', site: 'https://houseofcards.ca', lists: ['booster-boxes', 'bundles', 'commander-preconstructed-decks'] },
  { name: 'La Boîte Mystère', city: 'Laval', region: 'QC', site: 'https://laboitemystere.com', lists: ['mtg-booster-box', 'mtg-pre-order', 'magic-single', 'mtg-commander-decks', 'mtg-star-trek', 'the-hobbit-mtg', 'mtg-marvel-super-heroes', 'magic-the-gathering-teenage-mutant-ninja-turtles', 'spiderman-mtg', 'avatar-mtg', 'final-fantasy-mtg', 'reality-fracture', 'lorwyn-eclipsed', 'secrets-of-strixhaven'], free: 450 }, // its site does not name provinces; a customer confirmed Ontario
  { name: 'GameZilla', city: 'Saint John', region: 'NB', site: 'https://gamezilla.ca', lists: ['sealed-mtg-all-products', 'collector-booster-box', 'mtg-commander-decks'] },
  { name: 'Collect-Edition', city: 'Candiac', region: 'QC', site: 'https://collect-edition.com', lists: ['gaming-magic-the-gathering-booster-boxes', 'gaming-magic-the-gathering-bundle', 'gaming-magic-the-gathering-preconstructed-decks-commander-edh', 'pre-order-magic-the-gathering'], free: 800, fee: 19.99, to: { 'NB NL NS PE QC': { free: 800, fee: 19.99 }, 'AB BC MB SK': { free: 1000, fee: 29.99 } } },
  { name: 'Cardboard Memories', city: 'Brampton', region: 'ON', site: 'https://www.cardboardmemories.ca', lists: ['magic-the-gathering-boxes', 'magic-the-gathering-decks', 'magic-the-gathering'], free: 199.99 },
  { name: 'EA Collectibles', city: 'London', region: 'ON', site: 'https://www.eacollectibles.com', lists: ['mtg-sealed-products', 'mtg-booster-box', 'mtg-collector-booster', 'mtg-bundle', 'mtg-commanders', 'mtg-pre-orders'], free: 200, all: true },
  { name: 'La Crypte', city: 'Saguenay', region: 'QC', site: 'https://cryptmtg.com', lists: ['mtg-scelle', 'mtg-preconstruits', 'mtg-precommandes'], free: 200 },
  { name: 'Heroes World', city: 'Richmond Hill', region: 'ON', site: 'https://heroesworld.ca', lists: ['magic-the-gathering', 'mtg-preorders'] },
  { name: 'TPM', city: 'Québec City', region: 'QC', site: 'https://boutique-tpm.com', lists: ['cartes-cartes-de-magic'], fee: 14.9, all: true },
];

// LETTER and PARCEL stand where a shop has that, but tells the price only at checkout; then it is an assumption.
const LETTER = 3.5, PARCEL = 15, letter = { about: LETTER }, parcel = { about: PARCEL };
const cards = [
  { id: 'f2f', name: 'Face to Face', city: 'Toronto, Montreal', region: 'ON QC', site: 'https://facetofacegames.com', ship: [[200, letter]], all: true },
  { id: 'pioche', name: 'La Pioche', city: 'Québec City', region: 'QC', site: 'https://boutiquelapioche.com', ship: [[150, 16.99]], to: { QC: [[60, 14.99], [125, 12.99]], 'AB BC MB NB NS PE SK': [[300, 27.99]], 'NL NT NU YT': [[Infinity, 34.99]] } },
  { id: 'coin', name: 'Le Coin du Jeu', city: 'Quebec', region: 'QC', site: 'https://www.lecoindujeu.ca', ship: [[100, 3], [150, 12]] },
  { id: 'house', name: 'House of Cards', city: 'Abbotsford, BC', region: 'BC', site: 'https://houseofcards.ca', ship: [[Infinity, letter]] },
  { id: 'gamezilla', name: 'GameZilla', city: 'New Brunswick', region: 'NB', site: 'https://gamezilla.ca', ship: [[Infinity, letter]] },
  { id: 'collect', name: 'Collect-Edition', city: 'Candiac', region: 'QC', site: 'https://collect-edition.com', ship: [[70, 3.99], [800, 9.99]], to: { 'NB NL NS PE QC': [[70, 3.99], [800, 9.99]], 'AB BC MB SK': [[70, 4.99], [1000, 9.99]] } },
  { id: 'crypte', name: 'La Crypte', city: 'Saguenay', region: 'QC', site: 'https://cryptmtg.com', ship: [[200, letter]] },
  { id: 'ea', name: 'EA Collectibles', city: 'London', region: 'ON', site: 'https://www.eacollectibles.com', ship: [[200, parcel]], all: true },
  { id: 'waypoint', name: 'Waypoint Games', city: 'Hamilton', region: 'ON', site: 'https://waypointgames.ca', ship: [[Infinity, letter]] },
  { id: 'mmc', name: 'Magic Market Canada', city: 'Ontario', region: 'ON', site: 'https://magicmarketcanada.com', ship: [[60, 5], [200, parcel]] },
  { id: 'caster', name: 'Card Caster', city: 'Blainville', region: 'QC', site: 'https://www.cardcastergames.com', ship: [[80, 4.99], [Infinity, 9.99]], all: true },
];

// Asked product by product (facetoface.js)
const faceToFace = { name: 'Face to Face', city: 'Toronto, Montreal', region: 'ON QC', site: 'https://facetofacegames.com', free: 200, all: true };

// Shops that also sell sealed Magic and deliver, but are only linked: their terms do not allow automated reading, or their pages do not permit
// it (checked December 2026).
const find = site => `https://${site}/search?q=`, find2 = site => `https://${site}/products/search?q=`;
const links = [
  ['Ontario', [['401 Games', 'Toronto', find('store.401games.ca')], ['Atlas Collectables', 'Waterloo', find2('www.atlascollectables.com')], ['Black Knight Games', 'Hamilton', find('blackknightgames.ca')], ['Board Game Bliss', 'Toronto', find('www.boardgamebliss.com')], ['Brimstone Games', 'Windsor', find('brimstonegames.ca')], ['Chimera Gaming', 'Kitchener', find('chimeragamingonline.com')],
    ['Danireon', 'Ottawa', find('www.danireon.com')], ['Deck Out Gaming', 'Oshawa', find('deckoutgaming.ca')], ['Destination Retro', 'Chatham', find('destinationretro.ca')], ['Dolly’s', 'Toronto', find2('www.dollys.ca')], ['Empire Trading', 'Ottawa', find('www.empiretradings.com')], ['Enter the Battlefield', 'Newmarket', find('enterthebattlefield.ca')], ['Game Knight', 'London', find('www.gameknightleagues.com')], ['GT Games', 'Carleton Place', find('gtgames.ca')],
    ['Hairy Tarantula', 'Toronto', find('hairyt.com')], ['Hobbiesville', 'Ottawa and Toronto', find('www.hobbiesville.com')], ['J&J Cards', 'Waterloo', 'https://shop.jjcards.com/search.asp?keyword='], ['Legends Warehouse', 'Vaughan', find('legendswarehouse.ca')], ['OMG Games', 'Barrie', find('omggames.ca')], ['Ryujin Hobbies', 'Kemptville', find('ryujinhobbies.ca')], ['Sequence Gaming', 'Brampton', find2('www.sequencecomics.ca')], ['Skyfox Games', 'Oshawa', find('skyfoxgames.com')],
    ['The CG Realm', 'Windsor', find('www.thecgrealm.com')], ['Tistaminis', 'Hamilton', find('tistaminis.com')], ['Titan Toyz', 'Toronto', find('titantoyz.com')], ['Untouchables', 'Mississauga', find('untouchables.ca')], ['Wizard’s Tower', 'Ottawa', find('wizardtower.com')]]],
  ['Québec', [['Abyss', 'Montréal', find('abyssgamestore.ca')], ['Always Games', 'Laval', find('alwaysgames.ca')], ['Card Brawlers', 'Montréal', find('cardbrawlers.com')], ['Carta Magica', 'Montréal', 'https://www.cartamagica.com/products/search?q='], ['Multivers', 'Sainte-Anne-des-Plaines', find('www.multivers.ca')], ['Multizone', 'Gatineau', find('multizone.ca')], ['The Mythic Store', 'Québec City', find('themythicstore.com')], ['Topdeck Hero', 'Montréal', find2('www.topdeckhero.com')]]],
  ['The rest of Canada', [['Boardgames.ca', 'St. Albert', find2('boardgames.ca')], ['Border City Games', 'Lloydminster', find('bordercitygames.ca')], ['Desert City Games', 'Kamloops', find('www.desertcitygamestcg.ca')], ['Everything Games', 'Victoria', find('www.everythinggames.ca')], ['Exor Games', 'Charlottetown', find('exorgames.com')], ['Fusion Gaming', 'Winnipeg', find('fusiongamingonline.com')], ['GameKnight', 'Winnipeg', find('gameknight.ca')], ['GamesLand', 'Edmonton', find('gamesland.ca')], ['P-Rex Hobby', 'Richmond, BC', find('www.prexhobby.com')]]],
  ['Big stores', [['Amazon', '', 'https://www.amazon.ca/s?k='], ['Best Buy', '', 'https://www.bestbuy.ca/en-ca/search?search='], ['eBay', '', 'https://www.ebay.ca/sch/i.html?_nkw='], ['Google Shopping', '', 'https://www.google.ca/search?tbm=shop&q=']]],
];
// More shops with single cards that are only linked: their terms do not allow automated reading, or
// they have no pages that could be read, or, like Taps Games, their list of pages cannot be read from GitHub, where tools/find_cards.mjs runs.
const cardLinks = {
  Ontario: [['Black Rose Hobbies', 'Toronto', 'https://blackrosehobbies.com/search?q='], ['Dark Fox TCG', 'Hamilton (singles over $20 ship free)', 'https://www.darkfoxtcg.com/search?q='], ['Event Horizon Hobbies', 'Midland', 'https://www.eventhorizonhobbies.com/search?q='],
    ['L.A. Mood', 'London', 'https://lamoodcomics.ca/search?q='], ['MTG North', 'Goderich', 'https://www.mtgnorth.ca/products/search?q='], ['Red Dragon', 'Ottawa', 'https://red-dragon.ca/search?q='], ['The Mana Lounge', 'London', 'https://www.manalounge.ca/search?q=']],
  Québec: [['Cartes Leo', 'Lachute (singles over $30 ship free)', 'https://cartesleo.ca/search?q='], ['Jeux 3 Dragons', 'Sainte-Thérèse', 'https://www.3dragons.ca/search?q='], ['Kingdom of the Titans', 'Chicoutimi (singles over $25 ship free)', 'https://kingdomtitans.cards/search?q=']],
  'The rest of Canada': [['HFX Games', 'Dartmouth', 'https://hfxgames.com/search?q='], ['Taps Games', 'Alberta (over $75 ships free)', 'https://tapsgames.com/search?q='], ['The Comic Hunter', 'Moncton', 'https://www.comichunter.net/products/search?q='], ['TKO Toy Co', '', 'https://tkotoyco.com/search?q=']],
};
// Which provinces a heading stands for. The one with yours comes first.
const where = { Ontario: 'ON', Québec: 'QC', 'The rest of Canada': 'AB BC MB NB NL NS NT NU PE SK YT' };

export default { boxes, cards, faceToFace, links, cardLinks, where, noCards: ['Amazon', 'Best Buy'] };
