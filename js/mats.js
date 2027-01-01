// Pictures of your own on the fields of the life counter, like play mats. They stay on this phone: the pictures in a database of their own (mats in store.js), and in
// the settings which player has which, and what part of each shows: { seats: { player: id }, at: { id: [x, y] in percent } }.
import { settings, mats as box } from './store.js';
const MOST = 1600; // pixels along the longer edge: sharp on any phone, and a few hundred KB
const urls = new Map(); let now = { seats: {}, at: {} }, ready = null;
const keep = () => settings.set('mats', JSON.stringify(now));
export const load = () => ready ||= (async () => {
  try { const v = JSON.parse(settings.get('mats')); if (v?.seats && v.at) now = { seats: { ...v.seats }, at: { ...v.at } }; } catch { /* none yet */ }
  for (const { id, blob } of await box.all().catch(() => [])) urls.set(id, URL.createObjectURL(blob));
})();
export const all = () => [...urls.keys()].sort((a, b) => b - a);
export const of = player => urls.has(now.seats[player]) ? now.seats[player] : null;
export const place = id => now.at[id] || [50, 50];
export const url = id => urls.get(id);
export function give(player, id) { if (id) now.seats[player] = id; else delete now.seats[player]; keep(); }
export function move(id, x, y) { const in100 = v => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10; now.at[id] = [in100(x), in100(y)]; keep(); }
// Takes in a picture, made smaller. Gives its id.
export async function add(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, MOST / Math.max(bmp.width, bmp.height)), c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const blob = await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('No picture')), 'image/jpeg', .86)), id = Date.now();
  await box.put({ id, blob }); urls.set(id, URL.createObjectURL(blob)); return id;
}
export async function drop(id) {
  await box.remove(id); URL.revokeObjectURL(urls.get(id)); urls.delete(id); delete now.at[id];
  for (const p in now.seats) if (now.seats[p] === id) delete now.seats[p];
  keep();
}
// Puts the picture of a player onto an element, or takes it off.
export function dress(e, id) {
  e.classList.toggle('mat', !!id); e.style.setProperty('--mat', id ? `url("${url(id)}")` : ''); if (id) { const [x, y] = place(id); e.style.backgroundPosition = `${x}% ${y}%`; } else e.style.backgroundPosition = '';
}
