// Scryfall allows two requests for cards per second. Whoever asks more often is shut out for half a minute, and for good if it happens a lot.
// So everything in the app that asks it for cards waits here for its turn.
const GAP = 550, SHUT = 31e3, wait = ms => new Promise(ok => setTimeout(ok, ms));
let line = Promise.resolve(), next = 0;
export const myTurn = () => line = line.then(async () => { while (performance.now() < next) await wait(next - performance.now()); next = performance.now() + GAP; });
// To be called when Scryfall answers with 429, "too many requests".
export const shutOut = () => { next = Math.max(next, performance.now() + SHUT); };
