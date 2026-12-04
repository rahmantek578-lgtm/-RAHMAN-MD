'use strict';

const endpoint = (process.env.AI_BASE_URL || '').trim().replace(/\/$/, '');
const apiKey = (process.env.AI_API_KEY || '').trim();
const model = (process.env.AI_MODEL || '').trim();

async function askAI(prompt) {
  if (!endpoint || !apiKey || !model) {
    return 'هوش مصنوعی هنوز تنظیم نشده است. مالک باید AI_BASE_URL، AI_API_KEY و AI_MODEL را در تنظیمات محرمانه هاست وارد کند.\nAI is not configured. The owner must set AI_BASE_URL, AI_API_KEY and AI_MODEL in the host secrets.';
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    const response = await fetch(endpoint + '/chat/completions', {
      method: 'POST',
      headers: {
        'authorization': 'Bearer ' + apiKey,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content: 'You are RAHMAN-MD assistant. Reply in the language used by the user. Be helpful, accurate, and safe.'
          },
          { role: 'user', content: prompt }
        ],
        temperature: 0.7
      }),
      signal: controller.signal
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const reason = data.error?.message || ('HTTP ' + response.status);
      return 'خطا از سرویس هوش مصنوعی: ' + reason + '\nAI provider error: ' + reason;
    }

    const answer = data.choices?.[0]?.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) {
      return 'پاسخ معتبری از سرویس دریافت نشد.\nNo valid response was returned by the AI provider.';
    }
    return answer.trim().slice(0, 12000);
  } catch (error) {
    if (error.name === 'AbortError') {
      return 'زمان پاسخ هوش مصنوعی تمام شد. دوباره تلاش کن.\nAI request timed out. Please try again.';
    }
    return 'اتصال به سرویس هوش مصنوعی ناموفق بود. تنظیمات را بررسی کن.\nCould not reach the AI provider. Check its settings.';
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { askAI, isConfigured: Boolean(endpoint && apiKey && model), model };
