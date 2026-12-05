import {
  type AuthRequestLike,
  type AuthResponseLike,
  checkRateLimit,
  extractBearerToken,
  getClientIp,
  verifySessionToken,
} from './authCore.js';

type WhatsAppProvider = 'fonnte' | 'meta' | 'wablas' | 'webhook';

interface ResolvedWhatsAppConfig {
  provider: WhatsAppProvider;
  token: string;
  phoneNumberId?: string;
  apiUrl?: string;
}

interface InvitationRecipientInput {
  key: string;
  nama: string;
  kategori?: string;
  phone: string;
  message?: string;
}

export interface InvitationDeliveryResult {
  key: string;
  nama: string;
  phone: string;
  status: 'sent' | 'failed';
  detail?: string;
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower === '169.254.169.254'
  ) {
    return true;
  }
  if (/^10\./.test(lower) || /^192\.168\./.test(lower) || /^127\./.test(lower)) {
    return true;
  }
  const match172 = lower.match(/^172\.(\d{1,3})\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  if (/^169\.254\./.test(lower)) return true;
  return false;
}

function validateSafeHttpsUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (isPrivateOrLocalHostname(parsed.hostname)) return null;
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function resolveWhatsAppConfig(): ResolvedWhatsAppConfig | null {
  const explicitProvider = (process.env.WHATSAPP_PROVIDER || '').trim().toLowerCase();
  const fonnteToken = (process.env.FONNTE_TOKEN || '').trim();
  const apiToken = (process.env.WHATSAPP_API_TOKEN || '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const rawApiUrl = (process.env.WHATSAPP_API_URL || '').trim();
  const rawWebhookUrl = (process.env.WHATSAPP_WEBHOOK_URL || '').trim();

  if (explicitProvider === 'meta' && apiToken && phoneNumberId) {
    return {
      provider: 'meta',
      token: apiToken,
      phoneNumberId,
    };
  }

  if (explicitProvider === 'wablas' && apiToken && rawApiUrl) {
    const safeUrl = validateSafeHttpsUrl(rawApiUrl);
    if (safeUrl) {
      return {
        provider: 'wablas',
        token: apiToken,
        apiUrl: safeUrl,
      };
    }
  }

  if (explicitProvider === 'webhook' && rawWebhookUrl) {
    const safeUrl = validateSafeHttpsUrl(rawWebhookUrl);
    if (safeUrl) {
      return {
        provider: 'webhook',
        token: apiToken,
        apiUrl: safeUrl,
      };
    }
  }

  if (explicitProvider === 'fonnte') {
    const token = fonnteToken || apiToken;
    if (token) {
      return { provider: 'fonnte', token };
    }
  }

  // Auto-detect when WHATSAPP_PROVIDER is not explicitly set
  if (!explicitProvider) {
    if (apiToken && phoneNumberId) {
      return { provider: 'meta', token: apiToken, phoneNumberId };
    }
    if (apiToken && rawApiUrl) {
      const safeUrl = validateSafeHttpsUrl(rawApiUrl);
      if (safeUrl) return { provider: 'wablas', token: apiToken, apiUrl: safeUrl };
    }
    if (rawWebhookUrl) {
      const safeUrl = validateSafeHttpsUrl(rawWebhookUrl);
      if (safeUrl) return { provider: 'webhook', token: apiToken, apiUrl: safeUrl };
    }
    const fallbackFonnteToken = fonnteToken || apiToken;
    if (fallbackFonnteToken) {
      return { provider: 'fonnte', token: fallbackFonnteToken };
    }
  }

  return null;
}

function normalizePhoneDigits(rawPhone: string): string | null {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits || digits.length < 8 || digits.length > 16) return null;
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return `62${digits}`;
}

async function dispatchSingleWhatsAppMessage(
  config: ResolvedWhatsAppConfig,
  phone: string,
  message: string,
  recipientMeta: { key: string; nama: string; kategori?: string; agendaName?: string }
): Promise<{ ok: boolean; detail?: string }> {
  if (config.provider === 'fonnte') {
    const form = new URLSearchParams();
    form.set('target', phone);
    form.set('message', message);
    form.set('countryCode', '62');
    form.set('delay', '1');

    const response = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: {
        Authorization: config.token,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      status?: boolean;
      reason?: string;
      detail?: string;
    };
    if (!response.ok || payload.status === false) {
      return {
        ok: false,
        detail: payload.reason || payload.detail || `HTTP ${response.status}`,
      };
    }
    return { ok: true, detail: 'Terkirim via Fonnte' };
  }

  if (config.provider === 'meta') {
    const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(
      config.phoneNumberId || ''
    )}/messages`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: phone,
        type: 'text',
        text: {
          preview_url: false,
          body: message,
        },
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    if (!response.ok || payload.error) {
      return {
        ok: false,
        detail: payload.error?.message || `HTTP ${response.status}`,
      };
    }
    return { ok: true, detail: 'Terkirim via WhatsApp Cloud API' };
  }

  if (config.provider === 'wablas') {
    const endpoint = `${config.apiUrl}/api/send-message`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: config.token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        phone,
        message,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      status?: boolean;
      message?: string;
    };
    if (!response.ok || payload.status === false) {
      return {
        ok: false,
        detail: payload.message || `HTTP ${response.status}`,
      };
    }
    return { ok: true, detail: 'Terkirim via Wablas' };
  }

  // Custom HTTPS webhook
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.token) {
    headers.Authorization = `Bearer ${config.token}`;
  }
  const response = await fetch(config.apiUrl!, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      phone,
      message,
      recipient: {
        key: recipientMeta.key,
        nama: recipientMeta.nama,
        kategori: recipientMeta.kategori ?? '',
      },
      agendaName: recipientMeta.agendaName ?? '',
    }),
  });
  if (!response.ok) {
    return { ok: false, detail: `Webhook HTTP ${response.status}` };
  }
  return { ok: true, detail: 'Terkirim via Webhook WhatsApp' };
}

export async function handleWhatsAppAction(
  action: string,
  req: AuthRequestLike,
  res: AuthResponseLike
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    const session = token ? verifySessionToken(token) : null;
    if (!session) {
      res.status(401).json({ error: 'Sesi tidak valid. Silakan masuk kembali.' });
      return;
    }

    const clientIp = getClientIp(req);
    if (!checkRateLimit(`wa:${session.uid}:${clientIp}`, 30, 5 * 60 * 1000)) {
      res.status(429).json({
        error: 'Terlalu banyak permintaan pengiriman WhatsApp. Tunggu beberapa saat.',
      });
      return;
    }

    const config = resolveWhatsAppConfig();

    if (action === 'status') {
      if (req.method !== 'GET') {
        res.status(405).json({ error: 'Method tidak diizinkan.' });
        return;
      }
      res.status(200).json({
        ok: true,
        configured: Boolean(config),
        provider: config?.provider ?? null,
      });
      return;
    }

    if (action === 'send-invitations') {
      if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method tidak diizinkan.' });
        return;
      }

      if (!config) {
        res.status(200).json({
          ok: false,
          configured: false,
          provider: null,
          error: 'Gateway WhatsApp server belum dikonfigurasi.',
        });
        return;
      }

      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
        agendaName?: unknown;
        defaultMessage?: unknown;
        recipients?: unknown;
      };

      const agendaName =
        typeof body.agendaName === 'string' ? body.agendaName.trim().slice(0, 200) : '';
      const defaultMessage =
        typeof body.defaultMessage === 'string' ? body.defaultMessage.trim().slice(0, 2500) : '';

      if (!Array.isArray(body.recipients) || body.recipients.length === 0) {
        res.status(400).json({ error: 'Pilih minimal satu penerima dengan nomor WhatsApp.' });
        return;
      }
      if (body.recipients.length > 100) {
        res.status(400).json({ error: 'Maksimal 100 penerima dalam satu kali pengiriman.' });
        return;
      }

      const sanitizedRecipients: InvitationRecipientInput[] = [];
      for (const raw of body.recipients) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Record<string, unknown>;
        const key = typeof item.key === 'string' ? item.key.trim().slice(0, 100) : '';
        const nama = typeof item.nama === 'string' ? item.nama.trim().slice(0, 120) : '';
        const kategori =
          typeof item.kategori === 'string' ? item.kategori.trim().slice(0, 40) : undefined;
        const rawPhone = typeof item.phone === 'string' ? item.phone.trim() : '';
        const customMessage =
          typeof item.message === 'string' ? item.message.trim().slice(0, 2500) : '';

        const normalizedPhone = normalizePhoneDigits(rawPhone);
        const textToSend = customMessage || defaultMessage;
        if (!key || !nama || !normalizedPhone || !textToSend) continue;

        sanitizedRecipients.push({
          key,
          nama,
          kategori,
          phone: normalizedPhone,
          message: textToSend,
        });
      }

      if (sanitizedRecipients.length === 0) {
        res.status(400).json({ error: 'Tidak ada nomor WhatsApp penerima yang valid.' });
        return;
      }

      const results: InvitationDeliveryResult[] = [];
      for (const rec of sanitizedRecipients) {
        try {
          const outcome = await dispatchSingleWhatsAppMessage(
            config,
            rec.phone,
            rec.message || defaultMessage,
            {
              key: rec.key,
              nama: rec.nama,
              kategori: rec.kategori,
              agendaName,
            }
          );
          results.push({
            key: rec.key,
            nama: rec.nama,
            phone: rec.phone,
            status: outcome.ok ? 'sent' : 'failed',
            detail: outcome.detail,
          });
        } catch (err) {
          results.push({
            key: rec.key,
            nama: rec.nama,
            phone: rec.phone,
            status: 'failed',
            detail: err instanceof Error ? err.message : 'Gagal menghubungi gateway WhatsApp.',
          });
        }
      }

      const sentCount = results.filter((r) => r.status === 'sent').length;
      const failedCount = results.length - sentCount;

      res.status(200).json({
        ok: sentCount > 0,
        configured: true,
        provider: config.provider,
        sentCount,
        failedCount,
        results,
      });
      return;
    }

    res.status(404).json({ error: 'Endpoint WhatsApp tidak ditemukan.' });
  } catch (err) {
    console.error('[SIPRAMYA WA API ERROR]', err);
    res.status(500).json({ error: 'Terjadi kesalahan pada layanan pengiriman WhatsApp.' });
  }
}
