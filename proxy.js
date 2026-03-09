const http = require('http');
const httpProxy = require('http-proxy');

const FRONTEND_PORT = 5001;
const BACKEND_PORT = 3002;
const PROXY_PORTS = [5000, 3001];

const proxy = httpProxy.createProxyServer({ ws: true, xfwd: true });

proxy.on('error', (err, req, res) => {
  if (res.writeHead) {
    res.writeHead(502, { 'Content-Type': 'text/plain' });
    res.end('Proxy error');
  }
});

const backendPaths = [
  '/api/',
  '/socket.io',
  '/dl/',
  '/webhook/',
  '/whatsapp/webhook',
  '/health',
  '/media/',
  '/uploads/',
];

function isBackendRoute(url) {
  return backendPaths.some(p => url.startsWith(p));
}

function createHandler() {
  return (req, res) => {
    if (isBackendRoute(req.url)) {
      proxy.web(req, res, { target: `http://localhost:${BACKEND_PORT}` });
    } else {
      proxy.web(req, res, { target: `http://localhost:${FRONTEND_PORT}` });
    }
  };
}

function handleUpgrade(req, socket, head) {
  if (req.url.startsWith('/socket.io')) {
    proxy.ws(req, socket, head, { target: `http://localhost:${BACKEND_PORT}` });
  } else {
    proxy.ws(req, socket, head, { target: `http://localhost:${FRONTEND_PORT}` });
  }
}

for (const port of PROXY_PORTS) {
  const server = http.createServer(createHandler());
  server.on('upgrade', handleUpgrade);
  server.listen(port, '0.0.0.0', () => {
    console.log(`Proxy listening on port ${port}`);
  });
}

console.log(`  Frontend -> localhost:${FRONTEND_PORT}`);
console.log(`  Backend -> localhost:${BACKEND_PORT}`);
console.log(`  Backend routes: ${backendPaths.join(', ')}`);
