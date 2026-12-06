// static server that mimics the artifact page policy for /dist/preview/
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const CSP = "default-src 'none'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src data: blob:; media-src data: blob:; connect-src 'self'; worker-src 'self' blob:";
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wav': 'audio/wav', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/frame.html') { r.writeHead(200, { 'content-type': types['.html'] }); return r.end('<!DOCTYPE html><body style="margin:0"><iframe sandbox="allow-scripts allow-same-origin" src="/dist/preview/index.html" style="width:390px;height:844px;border:0"></iframe>'); }
  if (u.endsWith('/')) u += 'index.html';
  const f = path.join(root, u);
  if (!f.startsWith(root) || !fs.existsSync(f)) { console.log('404', u); r.writeHead(404); return r.end(); }
  const h = { 'content-type': types[path.extname(f)] || 'application/octet-stream' };
  if (u.startsWith('/dist/preview/')) h['content-security-policy'] = CSP;
  r.writeHead(200, h); fs.createReadStream(f).pipe(r);
}).listen(8766, () => console.log('up'));
