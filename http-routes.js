'use strict';

function handlePublicRoute(req, res, getHealth) {
  let pathname;
  try {
    pathname = new URL(req.url || '/', 'http://localhost').pathname;
  } catch {
    pathname = '';
  }

  // Open the existing WhatsApp pairing page directly at the service root.
  if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
    res.writeHead(302, {
      location: '/pair',
      'cache-control': 'no-store'
    });
    res.end();
    return true;
  }

  if (pathname === '/health' && req.method === 'GET') {
    res.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff'
    });
    res.end(JSON.stringify(getHealth()));
    return true;
  }

  if (pathname === '/health') {
    res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return true;
  }

  res.writeHead(404, {
    'content-type': 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff'
  });
  res.end(JSON.stringify({ error: 'Not found' }));
  return true;
}

module.exports = { handlePublicRoute };
