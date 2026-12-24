import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// In the page itself, because sharing draws a section again with exactly these styles (picture() in src/panels.js).
const look = readFileSync(join(process.cwd(), 'src/page.css'), 'utf8');

export const viewport = { themeColor: '#e2533d' };

export default function Layout({ children }) {
  return <html lang="en">
    <head>
      <link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;600&family=League+Gothic&display=swap" rel="stylesheet" />
      <style id="look" dangerouslySetInnerHTML={{ __html: look }} />
    </head>
    <body>{children}</body>
  </html>;
}
