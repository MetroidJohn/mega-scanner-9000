// Which of several printings with the same picture is it? Lays their official pictures over the photo (which.js). That takes a moment, so it has a worker of its
// own, and worker.js reads the next card meanwhile.
//
// In:  { id, tell: { photo, map, cols, pockets } }. photo: the sharp one that is kept. map: onto its copy of 1280 pixels. pockets: [{ slot, pose, pictures, corner }],
//      where `pictures` are the official ones of the printings, as files, and `corner` says that only the corner with the symbol of The List counts.
// Out: { id, result: [{ best, sure, lead }] }: the number of the likeliest, or -1 if nothing speaks for any, and how far it is ahead. Or { id, error }.
import { whichPrint, withCorner } from './which.js';

const pixels = async blob => { const b = await createImageBitmap(blob), g = new OffscreenCanvas(b.width, b.height).getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); return g.getImageData(0, 0, b.width, b.height); };
async function tell({ photo, map, cols, pockets }) {
  const img = await pixels(photo), k = Math.max(1, Math.max(img.width, img.height) / 1280), H = map.map((v, i) => i < 6 ? v * k : v), out = [];
  for (const { slot, pose, pictures, corner } of pockets) {
    const all = await Promise.all(pictures.map(pixels)); if (corner) all[1] = withCorner(all[0], all[1]);
    const { best, sure, lead } = all.every(Boolean) ? whichPrint(img, H, slot, all, { cols, pose }) : { best: -1, sure: false, lead: 0 }; out.push({ best: lead > 0 ? best : -1, sure, lead });
  }
  return out;
}

// One after the other, as they were asked
let line = Promise.resolve();
onmessage = ({ data }) => { line = line.then(async () => { try { postMessage({ id: data.id, result: await tell(data.tell) }); } catch (e) { postMessage({ id: data.id, error: e.message }); } }); };
