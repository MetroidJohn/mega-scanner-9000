// Folders for cards, such as "To trade" or a deck you are building. Pure functions on the list of folders, which is kept in the
// settings: [{ id, name, cards }], where `cards` are Scryfall ids, the newest first. A card can be in several folders. How many copies you
// have does not matter here, and a card stays in its folder if it leaves your collection, because it may come back when a page is scanned again.
// A card can also be in a folder without being in your collection. Nothing else knows it then, so the folder keeps what it takes to show it, as `info`: { id: card }.
const LONGEST = 40, same = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }) === 0;
export const tidy = name => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, LONGEST).trim();
// What is kept of cards that are not yours, without those that are in the folder no more.
const KEEP = ['id', 'num', 'name', 'set', 'sn', 'img', 'rarity', 'lang', 'finishes'], known = (info, cards) => { const l = Object.entries(info || {}).filter(([id, c]) => c?.id === id && c.name && c.set && cards.includes(id)).map(([id, c]) => [id, { finishes: [], ...Object.fromEntries(KEEP.filter(k => c[k] != null).map(k => [k, c[k]])) }]); return l.length ? { info: Object.fromEntries(l) } : {}; };
const fitting = ({ info, ...f }) => ({ ...f, ...known(info, f.cards) });
export const know = (list, id, cards) => cards.length ? change(list, id, f => fitting({ ...f, info: { ...f.info, ...Object.fromEntries(cards.map(c => [c.id, c])) } })) : list;
// What was saved, if it still looks as expected.
export const clean = v => (Array.isArray(v) ? v : []).filter(f => f && f.id && tidy(f.name) && Array.isArray(f.cards)).map(f => ({ id: String(f.id), name: tidy(f.name), cards: [...new Set(f.cards.filter(id => typeof id === 'string'))], info: f.info })).map(fitting);

const change = (list, id, fn) => list.map(f => f.id === id ? fn(f) : f);
export const named = (list, name) => list.find(f => same(f.name, tidy(name))) || null;
// Returns { list, folder }. A name that is taken already means that folder. Without a name there is none.
export function make(list, name, id = crypto.randomUUID()) {
  const there = named(list, name); if (there || !tidy(name)) return { list, folder: there };
  const folder = { id, name: tidy(name), cards: [] };
  return { list: [folder, ...list], folder };
}
// The list with another name for that folder, or null if there is no name, or another folder has it.
export function rename(list, id, name) { const there = named(list, name); return !tidy(name) || (there && there.id !== id) ? null : change(list, id, f => ({ ...f, name: tidy(name) })); }
export const remove = (list, id) => list.filter(f => f.id !== id);
export const add = (list, id, cards) => change(list, id, f => ({ ...f, cards: [...new Set([...cards, ...f.cards])] }));
export const takeOut = (list, id, cards) => change(list, id, f => fitting({ ...f, cards: f.cards.filter(c => !cards.includes(c)) }));
// Out of every folder, because the card is not yours any more.
export const leave = (list, cards) => { const gone = new Set(cards); return list.map(f => f.cards.some(c => gone.has(c)) ? fitting({ ...f, cards: f.cards.filter(c => !gone.has(c)) }) : f); };
export const holding = (list, card) => list.filter(f => f.cards.includes(card));
// The app found out that a card is of another printing, `card`: it keeps its place in every folder.
export const follow = (list, from, to, card = null) => list.map(f => !f.cards.includes(from) ? f : fitting({ ...f, cards: [...new Set(f.cards.map(c => c === from ? to : c))], info: f.info?.[from] && card ? { ...f.info, [to]: card } : f.info }));
// A page scanned with "To Folder" on, which has the folder's id as `to`: all cards that are sure on it are put there, also those you only tell later. Each
// pocket remembers which card that was (`filed`), so one that you take out of the folder does not come back, and whether the folder got it from there
// (`brought`): then it goes again if it was the wrong card, unless another pocket of `others` put it there as well. idOf: the card in a pocket.
export function sortIn(list, page, idOf, others = []) {
  if (!list.some(f => f.id === page.to)) return list;
  const pockets = [page, ...others.filter(o => o !== page && o.to === page.to)].flatMap(o => o.slots);
  for (const x of page.slots) {
    const id = (x.status === 'sure' && idOf(x)) || null, was = x.filed || null, brought = x.brought;
    if (id === was) continue;
    delete x.filed; delete x.brought;
    if (was && brought && !pockets.some(o => o.filed === was)) list = takeOut(list, page.to, [was]);
    if (!id) continue;
    x.filed = id; x.brought = !list.find(f => f.id === page.to).cards.includes(id);
    if (x.brought) list = add(list, page.to, [id]);
  }
  return list;
}
// Two lists become one, for example with those from a backup: folders of the same name are one, the others come after yours.
export const join = (mine, theirs) => theirs.reduce((list, f) => {
  const there = named(list, f.name), all = o => fitting({ ...o, cards: [...new Set([...o.cards, ...f.cards])], info: { ...f.info, ...o.info } });
  return there ? change(list, there.id, all) : [...list, { ...f, id: list.some(o => o.id === f.id) ? crypto.randomUUID() : f.id }];
}, mine);
// How many folders of `was` are not in `now`, or not the same.
export const differing = (now, was) => was.filter(f => { const o = named(now, f.name); return !o || o.name !== f.name || o.cards.length !== f.cards.length || !f.cards.every(c => o.cards.includes(c)); }).length;
