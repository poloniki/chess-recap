import { notFound } from 'next/navigation';
import { card } from '../../../src/card.js';
import { NICKNAME, saved } from '../../../src/server.js';
import { SITES, yearOf } from '../../../src/sites.js';

export { size } from '../../../src/card.js';
export const contentType = 'image/png', dynamic = 'force-dynamic';

export default async function Image({ params }) {
  const { site, name } = await params;
  if (!SITES[site] || !NICKNAME.test(name)) notFound();
  const found = await saved(SITES[site], name), year = String(yearOf(new Date()));
  return card(name + '’s ' + year + ' in chess', found ? [['Openings like', found.openings.last], ['In the style of', found.style.last]] : [['', year.slice(0, 2)], ['', year.slice(2)]]);
}
