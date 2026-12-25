// Live price and stock of sealed boxes and Commander decks at Face to Face Games (facetofacegames.com). Their product addresses are built from the names
// of set and product. Single cards are in cardshops.js.
const SITE = 'https://facetofacegames.com';
export const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f'’".,!]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
async function product(url) {
  const r = await fetch(`${url}.js?country=CA`, { signal: AbortSignal.timeout?.(15e3) }); // Canadian dollars, wherever the phone is
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Store answered ${r.status}`);
  const p = await r.json();
  return { url, offers: p.variants.map(v => ({ condition: v.title, price: v.price / 100, stock: v.available })) };
}

// A sealed box by its TCGplayer name. The store says "Box" where TCGplayer says "Display".
export const boxName = name => name.replace(/\bDisplay( Box)?\b/, 'Box');
// Boxes and decks are not remembered here: the page keeps them, and asks again on Refresh.
const first = async handles => { for (const h of handles) { const p = await product(`${SITE}/products/${h}`); if (p) return p; } return null; };
export const lookUpBox = name => {
  const short = name.replace(/^(Universes Beyond:|Magic: The Gathering)\s+/i, '');
  return first([...new Set([slug(boxName(short)), slug(boxName(name))])]);
};

// A Commander deck, or all of a set's decks. `deck` comes from deckTitle; `count` is how many decks the set has.
export function lookUpDeck(set, deck, count) {
  const start = `${slug(set)}-commander-commander-deck`, dear = { collector: ['collectors-edition'], premium: ['premium-edition', 'collectors-edition'], game: ['game-edition'] }[deck.edition] || [''];
  // "FINAL FANTASY VII Limit Break" is "VII Limit Break" there.
  const n = deck.count || count, name = slug(deck.deck.toLowerCase().startsWith(set.toLowerCase()) ? deck.deck.slice(set.length) : deck.deck);
  // A sealed box holds at least four decks, so for a set with two there is nothing to ask for.
  if (deck.kind !== 'deck') return first(n < (deck.kind === 'box' ? 4 : 2) ? [] : dear.flatMap(d => ['s', ''].map(many => `${start}${many}${d && `-${d}`}-set-of-${n}`)));
  return first(dear.flatMap(d => d ? [`${start}-${d}-${name}`, `${start}-${name}-${d}`] : [`${start}-${name}`]));
}
