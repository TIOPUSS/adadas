const http = require('http');
const httpProxy = require('http-proxy');

const FRONTEND_PORT = parseInt(process.env.FRONTEND_PORT || '5001', 10);
const BACKEND_PORT = parseInt(process.env.BACKEND_PORT || '3002', 10);
const PROXY_PORT = parseInt(process.env.PROXY_PORT || '8080', 10);

const proxy = httpProxy.createProxyServer({ ws: true, xfwd: true });

proxy.on('error', (err, req, res) => {
  console.error(`[proxy] Error: ${err.message} | ${req.method} ${req.url}`);
  if (res && res.writeHead) {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Proxy error - backend indisponível' }));
  }
});

const backendPaths = [
  '/socket.io',
  '/dl/',
  '/webhook/',
  '/whatsapp/webhook',
  '/health',
  '/media/',
  '/uploads/',
];

const nextApiPaths = [
  '/api/superadmin',
];

function isNextApiRoute(url) {
  return nextApiPaths.some(p => url.startsWith(p));
}

function isBackendRoute(url) {
  if (url.startsWith('/api/') && !isNextApiRoute(url)) return true;
  return backendPaths.some(p => url.startsWith(p));
}

function createHandler() {
  return (req, res) => {
    if (isBackendRoute(req.url)) {
      if (req.url.startsWith('/api/')) {
        req.url = req.url.replace(/^\/api/, '');
      }
      proxy.web(req, res, { target: `http://127.0.0.1:${BACKEND_PORT}` });
    } else {
      proxy.web(req, res, { target: `http://127.0.0.1:${FRONTEND_PORT}` });
    }
  };
}

function handleUpgrade(req, socket, head) {
  if (req.url.startsWith('/socket.io')) {
    proxy.ws(req, socket, head, { target: `http://127.0.0.1:${BACKEND_PORT}` });
  } else {
    proxy.ws(req, socket, head, { target: `http://127.0.0.1:${FRONTEND_PORT}` });
  }
}

const server = http.createServer(createHandler());
server.on('upgrade', handleUpgrade);
server.listen(PROXY_PORT, '0.0.0.0', () => {
  console.log(`[proxy] Listening on port ${PROXY_PORT}`);
  console.log(`[proxy] Frontend -> 127.0.0.1:${FRONTEND_PORT}`);
  console.log(`[proxy] Backend  -> 127.0.0.1:${BACKEND_PORT}`);
  console.log(`[proxy] Backend routes: ${backendPaths.join(', ')}`);
  console.log(`[proxy] Next.js API routes: ${nextApiPaths.join(', ')}`);
});
