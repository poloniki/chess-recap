import { card } from '../src/card.js';
import { yearOf } from '../src/sites.js';

export { size } from '../src/card.js';
export const contentType = 'image/png', revalidate = 3600;

export default function Image() {
  const year = String(yearOf(new Date()));
  return card('Your year in chess', [['', year.slice(0, 2)], ['', year.slice(2)]]);
}
