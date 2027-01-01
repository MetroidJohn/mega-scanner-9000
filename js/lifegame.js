// What the life counter keeps track of. life.js draws it.
//
// A game: { kind, players: [{ life, poison, from }] }. from[j] is the commander damage that this player has taken from player j.
export const KINDS = { commander: { name: 'Commander', life: 40, least: 2, most: 6 }, duel: { name: '1v1 Standard', life: 20, least: 2, most: 2 } };
export const LETHAL = 21, POISONED = 10;
export const newGame = (kind, n) => ({ kind, players: Array.from({ length: n }, () => ({ life: KINDS[kind].life, poison: 0, from: Array(n).fill(0) })) });
// What was saved, if it still makes sense, else null.
export function clean(v) {
  const k = KINDS[v?.kind], n = v?.players?.length, whole = x => Number.isInteger(x), count = x => whole(x) && x >= 0;
  return k && n >= k.least && n <= k.most && v.players.every(p => p && whole(p.life) && count(p.poison) && p.from?.length === n && p.from.every(count)) ? v : null;
}
export const started = g => g.players.some(p => p.life !== KINDS[g.kind].life || p.poison || p.from.some(Boolean));
// Who sits where, as rows of the screen: the players across, who read it upside down, and those on this side. The numbers go around the table.
export function seats(n) {
  const all = [...Array(n).keys()], across = Math.ceil(n / 2);
  return { across: all.slice(0, across), here: all.slice(across).reverse() };
}
export const gain = (g, i, d) => { g.players[i].life += d; };
export const poison = (g, i, d) => { const p = g.players[i]; p.poison = Math.max(0, p.poison + d); };
// Commander damage is damage, so it costs life as well. Taken back, it gives the life back.
export function strike(g, i, j, d) {
  const p = g.players[i], was = p.from[j];
  p.from[j] = Math.max(0, was + d); p.life -= p.from[j] - was;
}
// A name as it is kept: short enough for the field. Without one, a player is a number. `brief` is for where there is hardly any room.
export const tidy = name => [...String(name ?? '').replace(/\s+/g, ' ').trim()].slice(0, 14).join('').trim();
export const called = (names, i) => tidy(names?.[i]) || `Player ${i + 1}`;
export const brief = (names, i) => { const n = tidy(names?.[i]); return n ? [...n].slice(0, 3).join('').trim() : `P${i + 1}`; };
// Why a player is out of the game, or null.
export const out = p => p.from.some(d => d >= LETHAL) ? `${LETHAL} commander damage` : p.poison >= POISONED ? `${POISONED} poison` : p.life <= 0 ? 'No life left' : null;
