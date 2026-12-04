'use strict';

const PROVIDERS = {
  openai: { kind: 'openai', url: process.env.OPENAI_BASE_URL || process.env.AI_BASE_URL, key: process.env.OPENAI_API_KEY || process.env.AI_API_KEY, model: process.env.OPENAI_MODEL || process.env.AI_MODEL },
  gemini: { kind: 'gemini', url: process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com', key: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || 'gemini-2.0-flash' },
  deepseek: { kind: 'openai', url: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1', key: process.env.DEEPSEEK_API_KEY, model: process.env.DEEPSEEK_MODEL || 'deepseek-chat' },
  claude: { kind: 'anthropic', url: process.env.CLAUDE_BASE_URL || 'https://api.anthropic.com', key: process.env.CLAUDE_API_KEY, model: process.env.CLAUDE_MODEL },
  grok: { kind: 'openai', url: process.env.GROK_BASE_URL || 'https://api.x.ai/v1', key: process.env.GROK_API_KEY, model: process.env.GROK_MODEL || 'grok-2-latest' }
};
const DEFAULT_PROVIDER = String(process.env.AI_PROVIDER || 'openai').toLowerCase();

function getConfig(provider = DEFAULT_PROVIDER) {
  const selected = PROVIDERS[provider] ? provider : DEFAULT_PROVIDER;
  const value = PROVIDERS[selected] || {};
  return { provider: selected, kind: value.kind, endpoint: String(value.url || '').trim().replace(/\/$/, ''), apiKey: String(value.key || '').trim(), model: String(value.model || '').trim() };
}

async function askAI(prompt, provider = DEFAULT_PROVIDER) {
  const settings = getConfig(provider);
  const { endpoint, apiKey, model } = settings;
  if (!endpoint || !apiKey || !model) return 'این سرویس هوش مصنوعی تنظیم نشده است. کلید، نشانی و مدل آن را در متغیرهای محرمانه هاست وارد کن.\nThis AI provider is not configured. Add its URL, API key and model to host secrets.';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    let url, headers, body;
    if (settings.kind === 'gemini') {
      url = endpoint.includes(':generateContent') ? endpoint : endpoint + '/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
      if (!url.includes('key=')) url += (url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(apiKey);
      headers = { 'content-type': 'application/json' };
      body = { systemInstruction: { parts: [{ text: 'You are RAHMAN-MD assistant. Reply in the language used by the user. Be accurate and safe.' }] }, contents: [{ role: 'user', parts: [{ text: String(prompt).slice(0, 12000) }] }] };
    } else if (settings.kind === 'anthropic') {
      url = endpoint.endsWith('/v1/messages') ? endpoint : endpoint + '/v1/messages';
      headers = { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' };
      body = { model, max_tokens: 1200, system: 'You are RAHMAN-MD assistant. Reply in the language used by the user. Be accurate and safe.', messages: [{ role: 'user', content: String(prompt).slice(0, 12000) }] };
    } else {
      url = endpoint + '/chat/completions';
      headers = { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' };
      body = { model, messages: [{ role: 'system', content: 'You are RAHMAN-MD assistant. Reply in the language used by the user. Be helpful, accurate, and safe.' }, { role: 'user', content: String(prompt).slice(0, 12000) }], temperature: 0.7 };
    }
    const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: controller.signal });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const reason = data.error?.message || data.message || ('HTTP ' + response.status);
      return 'خطای سرویس ' + settings.provider + ': ' + reason + '\n' + settings.provider + ' provider error: ' + reason;
    }
    let answer;
    if (settings.kind === 'gemini') answer = data.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('');
    else if (settings.kind === 'anthropic') answer = data.content?.filter(part => part.type === 'text').map(part => part.text).join('');
    else answer = data.choices?.[0]?.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) return 'پاسخ معتبری دریافت نشد.\nNo valid response was returned.';
    return answer.trim().slice(0, 12000);
  } catch (error) {
    return error.name === 'AbortError' ? 'زمان پاسخ هوش مصنوعی تمام شد. دوباره تلاش کن.\nAI request timed out.' : 'اتصال به سرویس ناموفق بود؛ تنظیمات را بررسی کن.\nCould not reach the provider; check its settings.';
  } finally { clearTimeout(timeout); }
}
function isConfigured(provider = DEFAULT_PROVIDER) {
  const value = getConfig(provider);
  return Boolean(value.endpoint && value.apiKey && value.model);
}
module.exports = { askAI, isConfigured, defaultProvider: DEFAULT_PROVIDER, getModel: provider => getConfig(provider).model, providers: Object.keys(PROVIDERS) };
