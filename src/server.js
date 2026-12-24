// What only the server does: read a year, work out the recap and keep it.
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { getCache } from '@vercel/functions';
import { unpack } from './ideas.js';
import { recap } from './recap.js';
import { proper, readYear, slug, yearOf } from './sites.js';

export const NICKNAME = /^[\w-]{2,30}$/, HOUR = 36e5;

let data; // the 48, unpacked once per server
const legends = () => data ||= readFile('public/legends.bin').then(file => unpack(JSON.parse(gunzipSync(file))));

// Saved results outlive a new version of the site, so BUILD is in the name: other code may find other things.
const store = () => globalThis.recaps ||= getCache({ namespace: 'recap-' + process.env.BUILD }), name = (site, user) => [slug(site), user.toLowerCase(), yearOf(new Date())].join('-');
export const saved = (site, user) => store().get(name(site, user)).catch(err => { console.error(err); });

// No patience here: a server that is told to slow down leaves it to the visitor's browser, which has its own limit.
async function get(url, options) {
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(9e4), ...options });
  if (r.status === 404) throw 'missing';
  if (!r.ok) throw Error(url + ' ' + r.status);
  return r;
}

// `progress` hears what is being read, how many games so far and how far along it is.
export async function work(site, user, tz, progress = () => {}) {
  const year = yearOf(new Date()), D = await legends(), all = await readYear(site, user, year, progress, 0, get);
  if (!proper(all).length) throw 'none';
  const steps = recap(all.sort((a, b) => a.time - b.time), D, { user, site, year, tz });
  let step;
  while (!(step = steps.next()).done) { progress(null, all.length, step.value); await new Promise(setImmediate); }
  const found = { ...step.value, at: Date.now() };
  await store().set(name(site, user), found, { ttl: 30 * 86400, tags: ['recaps'] }).catch(err => { console.error(err); }); // then the next visitor waits too
  return found;
}
