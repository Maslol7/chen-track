// A small stand-in for the Firebase Realtime Database REST API, for the cloud test.
// Same rules as the real database: read and write only below chen-house/<code of 20+ characters>.
// Answers browser preflight (CORS) the way Firebase does. GET /__dump gives everything.
const http = require('http');
const port = +(process.argv[2] || 8767);
let root = {};
const parts = (u) => u.replace(/^\/+|\/+$/g, '').replace(/\.json$/, '').split('/').filter(Boolean).map(decodeURIComponent);
function get(p) { let n = root; for (const k of p) { if (n == null || typeof n !== 'object') return null; n = n[k]; } return n === undefined ? null : n; }
function put(p, v) {
  if (!p.length) { root = v; return; }
  let n = root;
  for (const k of p.slice(0, -1)) { if (n[k] == null || typeof n[k] !== 'object') n[k] = {}; n = n[k]; }
  if (v === null) delete n[p[p.length - 1]]; else n[p[p.length - 1]] = v;
}
const allowed = (p) => p[0] === 'chen-house' && p.length >= 2 && p[1].length >= 20;
http.createServer((q, r) => {
  const cors = { 'access-control-allow-origin': q.headers.origin || '*', 'access-control-allow-methods': 'OPTIONS,GET,POST,PUT,DELETE,PATCH', 'access-control-allow-headers': 'content-type' };
  const send = (code, obj) => { r.writeHead(code, Object.assign({ 'content-type': 'application/json' }, cors)); r.end(JSON.stringify(obj)); };
  if (q.method === 'OPTIONS') { r.writeHead(200, cors); return r.end(); }
  const url = new URL(q.url, 'http://x');
  if (url.pathname === '/__dump') return send(200, root);
  if (url.pathname === '/__reset') { root = {}; return send(200, null); }
  const p = parts(url.pathname);
  if (!allowed(p)) return send(401, { error: 'Permission denied' });
  let body = '';
  q.on('data', (c) => (body += c));
  q.on('end', () => {
    try {
      if (q.method === 'GET') {
        const v = get(p);
        if (url.searchParams.get('shallow') === 'true' && v && typeof v === 'object') return send(200, Object.fromEntries(Object.keys(v).map((k) => [k, true])));
        return send(200, v);
      }
      const v = body ? JSON.parse(body) : null;
      if (q.method === 'PUT') { put(p, v); return send(200, v); }
      if (q.method === 'PATCH') { const cur = get(p) || {}; put(p, Object.assign(typeof cur === 'object' ? cur : {}, v)); return send(200, v); }
      if (q.method === 'POST') { const k = '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); put(p.concat(k), v); return send(200, { name: k }); }
      if (q.method === 'DELETE') { put(p, null); return send(200, null); }
      send(405, { error: 'method' });
    } catch (e) { send(400, { error: String(e.message) }); }
  });
}).listen(port, () => console.log('rtdb mock up on', port));
