// RigFit web server: serves the pages in /public and a small JSON API backed by SQLite.
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`RigFit needs Node.js 22.13 or newer (you have ${process.versions.node}). Get it from https://nodejs.org`);
  process.exit(1);
}
// Hide only the notice that Node's built-in SQLite is a newer feature
const emit = process.emitWarning;
process.emitWarning = (w, ...rest) => (String(w).includes('SQLite') ? undefined : emit.call(process, w, ...rest));

const { exec } = await import('node:child_process');
const { createApp } = await import('./src/app.js');
const { openDb } = await import('./src/db.js');

// Only this computer can reach the site. If port 3000 is busy, the next free one is used.
const fixed = Number(process.env.PORT);
const app = createApp(openDb());
function start(port) {
  app.listen(port, '127.0.0.1', () => {
    const url = `http://localhost:${port}`;
    console.log(`\n  RigFit is running. Open ${url}\n  Database: data/rigfit.db   Stop with Ctrl+C\n`);
    if (process.env.RIGFIT_OPEN) openBrowser(url);
  }).on('error', (err) => {
    if (err.code === 'EADDRINUSE' && !fixed && port < 3010) return start(port + 1);
    console.error(err.code === 'EADDRINUSE' ? `Port ${port} is already in use. Close the other window first.` : err.message);
    process.exit(1);
  });
}
start(fixed || 3000);

// The start files ask for this. If it fails, the address is printed above anyway.
function openBrowser(url) {
  const command = { win32: `start "" "${url}"`, darwin: `open "${url}"` }[process.platform] ?? `xdg-open "${url}"`;
  exec(command, () => {});
}
