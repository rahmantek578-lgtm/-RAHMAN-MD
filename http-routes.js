'use strict';

const HOME_PAGE = '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RAHMAN-MD</title><body style="font-family:system-ui;max-width:650px;margin:40px auto;padding:20px;background:#0b1220;color:#eef2ff"><h1>🤖 RAHMAN-MD</h1><p>سرور ربات فعال است. / Bot server is running.</p><p><a style="color:#38bdf8" href="/pair">پنل اتصال واتساپ / WhatsApp Pairing</a></p><p><a style="color:#38bdf8" href="/health">وضعیت سرویس / Service health</a></p></body></html>';

function handlePublicRoute(req, res, getHealth) {
  let pathname;
  try {
    pathname = new URL(req.url || '/', 'http://localhost').pathname;
  } catch {
    pathname = '';
  }

  if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff'
    });
    res.end(HOME_PAGE);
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
