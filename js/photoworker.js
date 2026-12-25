// Makes the photos of captured cards for auto.js, one after the other, so that autoworker.js can look at the next picture meanwhile.
// In: { what, key, answer, extra } from autoworker.js. Out: { what, key, card }, see photoOf of cutout.js.
import { photoOf } from './cutout.js';
let line = Promise.resolve();
onmessage = ({ data: { what, key, answer, extra } }) => { line = line.then(async () => postMessage({ what, key, card: await photoOf(answer, extra) })).catch(e => postMessage({ trouble: e.message })); };
