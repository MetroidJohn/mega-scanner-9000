// What is missing from a set. Used by the app and by the page that a link for friends opens (friends.js).
export const front = c => c.name.split(' // ')[0], BASIC = /^(Snow-Covered )?(Plains|Island|Swamp|Mountain|Forest|Wastes)$/;
// Which cards of a set are missing, as positions in its list. Of each name only the first version counts, because the later ones are special prints,
// and basic lands do not count. A card that you only have in another version is still missing.
export function missing(cards, have) {
  const names = new Set();
  return [...cards.keys()].filter(i => { const name = front(cards[i]), first = !names.has(name); names.add(name); return first && !BASIC.test(name) && !have(cards[i]); });
}
// The same for people to look at (`lacking` in look.js). cards: the list of the set. own: the cards of it that are there. each: what a card costs.
export function lackOf(cards, own, each) {
  const nums = new Set(own.map(c => c.num));
  return missing(cards, c => nums.has(c.num)).map(i => { const c = cards[i]; return { num: c.num, name: front(c), each: each(c), official: c.img.replace('/small/', '/normal/'), other: own.find(o => front(o) === front(c))?.num }; });
}
