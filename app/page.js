import Frame from '../src/Frame.js';
import { yearOf } from '../src/sites.js';

export const revalidate = 3600; // the year changes on its own

export function generateMetadata() {
  const title = 'Your ' + yearOf(new Date()) + ' in chess', description = 'Which legend did you play like this year? Type your Chess.com or Lichess nickname and see your twin, your cursed square, your chess age and the robberies you got away with.';
  return { title, description, openGraph: { title, description, type: 'website' }, twitter: { card: 'summary_large_image' } };
}

export default function Page() {
  return <Frame year={yearOf(new Date())} />;
}
