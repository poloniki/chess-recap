import { after } from 'next/server';
import { notFound } from 'next/navigation';
import Frame from '../../../src/Frame.js';
import { HOUR, NICKNAME, saved, work } from '../../../src/server.js';
import { SITES, yearOf } from '../../../src/sites.js';

export const maxDuration = 120;

// /lichess/somebody. The recap comes with the page if it was made before; if not, the browser asks for it and shows how it is going.
async function load(params) {
  const { site, name } = await params;
  if (!SITES[site] || !NICKNAME.test(name)) notFound();
  return { site: SITES[site], user: name, year: yearOf(new Date()), found: await saved(SITES[site], name) };
}

export async function generateMetadata({ params }) {
  const { user, year, found } = await load(params), full = x => (x.first + ' ' + x.last).trim(), title = user + '’s ' + year + ' in chess';
  const description = found ? 'Openings like ' + full(found.openings) + ', in the style of ' + full(found.style) + '. And you?' : 'Which legend did you play like this year?';
  return { title, description, openGraph: { title, description, type: 'website' }, twitter: { card: 'summary_large_image' } };
}

export default async function Page({ params }) {
  const all = await load(params), { site, user, found } = all;
  if (found && Date.now() - found.at > HOUR) after(() => work(site, user, found.tz).catch(err => { console.warn(err); })); // the next visitor gets the new one
  return <Frame {...all} />;
}
