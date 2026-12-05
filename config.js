'use strict';

function cleanNumber(value = '') {
  return String(value).replace(/[^0-9]/g, '');
}

const requestedMode = String(process.env.MODE || 'private').toLowerCase();

module.exports = Object.freeze({
  botName: 'RAHMAN-MD',
  ownerName: process.env.OWNER_NAME || 'RAIS RAHMAN',
  ownerNumber: cleanNumber(process.env.OWNER_NUMBER || ''),
  phoneNumber: cleanNumber(process.env.PHONE_NUMBER || ''),
  prefix: process.env.PREFIX || '.',
  mode: requestedMode === 'public' ? 'public' : 'private',
  sessionDir: process.env.SESSION_DIR || 'session',
  port: Number.parseInt(process.env.PORT || '3000', 10),
  adminToken: String(process.env.ADMIN_TOKEN || '')
});
