import { after } from 'next/server';
import { HOUR, NICKNAME, saved, work } from '../../../../../src/server.js';
import { SITES, reason, yearOf } from '../../../../../src/sites.js';

export const maxDuration = 120;

// One line of JSON at a time: { progress }, then { found }, { stop: [giant word, explanation] } or { alone: true }, which means: do it yourself.
export async function GET(request, { params }) {
  const { site: at, name: user } = await params, site = SITES[at];
  if (!site || !NICKNAME.test(user)) return new Response(null, { status: 404 });
  // A tab from before the last update cannot draw what this version finds, but it can still do the work itself.
  if (request.nextUrl.searchParams.get('build') !== process.env.BUILD) return new Response('{"alone":true}\n');
  let tz = request.nextUrl.searchParams.get('tz') || 'UTC';
  try { Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'UTC'; }

  const { readable, writable } = new TransformStream(), out = writable.getWriter(), encoder = new TextEncoder();
  const tell = x => { out.write(encoder.encode(JSON.stringify(x) + '\n')).catch(() => {}); }; // the visitor may be gone; the result is kept anyway
  after((async () => {
    try {
      const kept = await saved(site, user);
      tell({ found: kept && Date.now() - kept.at < HOUR ? kept : await work(site, user, tz, (...progress) => tell({ progress })) });
    } catch (err) {
      const stop = reason(err, user, site, yearOf(new Date()));
      if (!stop) console.warn(err);
      tell(stop ? { stop } : { alone: true });
    }
    out.close().catch(() => {});
  })());
  return new Response(readable, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } });
}
