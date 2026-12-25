/* Server lokal untuk mencoba aplikasi: menyajikan docs/ dan meneruskan /api ke kode server tiruan. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { muat } = require('./muat');
const TIPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const DOCS = path.join(__dirname, '../docs');

function mulai(port) {
  const m = muat();
  m.ctx.setup();
  const s = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    if (u === '/api') {
      let b = ''; q.on('data', (x) => (b += x));
      q.on('end', () => { r.setHeader('Content-Type', 'application/json'); r.end(m.ctx.doPost({ postData: { contents: b } }).s); });
      return;
    }
    if (u === '/js/config.js') { r.setHeader('Content-Type', 'text/javascript'); r.end("window.CONFIG={API_URL:'/api'};"); return; }
    const f = path.join(DOCS, u === '/' ? 'index.html' : u);
    if (!f.startsWith(DOCS) || !fs.existsSync(f)) { r.statusCode = 404; r.end(); return; }
    r.setHeader('Content-Type', TIPE[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
  });
  return new Promise((ok) => s.listen(port, () => ok({ m, tutup: () => s.close() })));
}
module.exports = { mulai };
if (require.main === module) mulai(8080).then(({ m }) => { const a = m.aktivasiLog(); console.log('http://localhost:8080  username: ' + a.user + '  kode: ' + a.kode); });
