'use strict';

const attempts = new Map();
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 3;

const fs = require('node:fs');
const path = require('node:path');
const PAGE = fs.readFileSync(path.join(__dirname, 'public', 'pair-panel.html'), 'utf8');

function send(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(data));
}

function rateAllowed(ip) {
  const now = Date.now();
  const recent = (attempts.get(ip) || []).filter(t => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) return false;
  recent.push(now);
  attempts.set(ip, recent);
  if (attempts.size > 1500) {
    for (const [key, values] of attempts) if (!values.length || now - values[values.length - 1] > WINDOW_MS) attempts.delete(key);
  }
  return true;
}

function createPairPanel({ createSession }) {
  return async function handle(req, res) {
    let pathname;
    try { pathname = new URL(req.url || '/', 'http://localhost').pathname; }
    catch { pathname = ''; }
    if (pathname === '/pair' || pathname === '/pair/') {
      if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'" });
      res.end(PAGE);
      return true;
    }
    if (pathname !== '/pair/api/create') return false;
    if (req.method !== 'POST') { send(res, 405, { error: 'Method not allowed' }); return true; }
    const ip = String(req.socket?.remoteAddress || 'unknown');
    if (!rateAllowed(ip)) { send(res, 429, { error: 'از این اتصال درخواست زیادی فرستاده شده است. یک ساعت بعد دوباره تلاش کن. / Rate limit reached; try again later.' }); return true; }
    let raw = '';
    let tooLarge = false;
    req.on('data', chunk => {
      if (tooLarge) return;
      raw += chunk;
      if (raw.length > 4096) {
        tooLarge = true;
        send(res, 413, { error: 'درخواست بیش از حد بزرگ است. / Request too large.' });
        req.destroy();
      }
    });
    req.on('end', async () => {
      if (tooLarge) return;
      try {
        const data = JSON.parse(raw || '{}');
        const result = await createSession(data.phoneNumber, data.ownerNumber);
        send(res, 201, result);
      } catch (error) {
        send(res, 400, { error: error.message || 'درخواست نامعتبر است. / Invalid request.' });
      }
    });
    return true;
  };
}

module.exports = { createPairPanel };
