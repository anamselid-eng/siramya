import {
  type AuthRequestLike,
  type AuthResponseLike,
  checkRateLimit,
  extractBearerToken,
  getClientIp,
  isEmailDeliveryConfigured,
  isResendConfigured,
  isSmtpConfigured,
  sendTransactionalEmail,
  verifySessionToken,
} from './authCore.js';

interface EmailInvitationRecipientInput {
  key: string;
  nama: string;
  kategori?: string;
  email: string;
  message?: string;
}

export interface EmailDeliveryResult {
  key: string;
  nama: string;
  email: string;
  status: 'sent' | 'failed';
  detail?: string;
}

function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

function isUsableAdminEmail(email?: string): email is string {
  if (!email) return false;
  const trimmed = email.trim().toLowerCase();
  return isValidEmailAddress(trimmed) && !trimmed.endsWith('.local');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildInvitationHtml(options: {
  recipientName: string;
  recipientCategory?: string;
  namaGugusDepan: string;
  agendaName: string;
  tanggal: string;
  waktu?: string;
  lokasi?: string;
  catatan?: string;
  senderName: string;
  senderEmail?: string;
}): string {
  const safeName = escapeHtml(options.recipientName);
  const safeCategory = options.recipientCategory ? escapeHtml(options.recipientCategory) : '';
  const safeGudep = escapeHtml(options.namaGugusDepan || 'SIPRAMYA');
  const safeAgenda = escapeHtml(options.agendaName || 'Kegiatan Pramuka');
  const safeTanggal = escapeHtml(options.tanggal || '-');
  const safeWaktu = options.waktu ? escapeHtml(options.waktu) : '';
  const safeLokasi = options.lokasi ? escapeHtml(options.lokasi) : '-';
  const safeCatatan = options.catatan ? escapeHtml(options.catatan) : '';
  const safeSenderName = escapeHtml(options.senderName || 'Admin SIPRAMYA');
  const safeSenderEmail = options.senderEmail ? escapeHtml(options.senderEmail) : '';

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 580px; margin: 0 auto; background: #14050A; color: #F8EEF1; border: 1px solid #3D1A26; border-radius: 16px; padding: 28px;">
      <div style="font-size: 12px; letter-spacing: 0.1em; text-transform: uppercase; color: #FDA4AF; font-weight: 700;">
        ${safeGudep}
      </div>
      <h2 style="margin: 8px 0 6px; font-size: 20px; color: #FFFFFF;">
        Undangan Kegiatan: ${safeAgenda}
      </h2>
      <p style="font-size: 14px; line-height: 1.6; color: #DFC7CF; margin: 12px 0 18px;">
        Salam Pramuka, <strong>${safeName}</strong>${safeCategory ? ` (${safeCategory})` : ''}.<br/>
        Dengan hormat kami mengundang Kakak/Adik untuk menghadiri agenda kegiatan berikut:
      </p>
      <div style="background: #220911; border: 1px solid #800020; border-radius: 12px; padding: 16px; margin-bottom: 18px;">
        <table style="width: 100%; border-collapse: collapse; font-size: 13px; color: #F8EEF1;">
          <tr>
            <td style="padding: 5px 0; color: #B894A1; width: 110px;">Kegiatan</td>
            <td style="padding: 5px 0; font-weight: 600;">${safeAgenda}</td>
          </tr>
          <tr>
            <td style="padding: 5px 0; color: #B894A1;">Tanggal</td>
            <td style="padding: 5px 0;">${safeTanggal}</td>
          </tr>
          ${
            safeWaktu
              ? `<tr><td style="padding: 5px 0; color: #B894A1;">Waktu</td><td style="padding: 5px 0;">${safeWaktu}</td></tr>`
              : ''
          }
          <tr>
            <td style="padding: 5px 0; color: #B894A1;">Lokasi</td>
            <td style="padding: 5px 0;">${safeLokasi}</td>
          </tr>
        </table>
      </div>
      ${
        safeCatatan
          ? `<div style="background: #1B080F; border-left: 3px solid #C81E4B; padding: 12px 14px; border-radius: 6px; margin-bottom: 18px; font-size: 13px; color: #E5CDD5; white-space: pre-line;"><strong>Catatan:</strong><br/>${safeCatatan}</div>`
          : ''
      }
      <p style="font-size: 13px; line-height: 1.5; color: #B894A1; margin: 0 0 16px;">
        Terima kasih atas kehadiran dan partisipasinya.
      </p>
      <div style="border-top: 1px solid #3D1A26; padding-top: 12px; font-size: 12px; color: #B894A1;">
        Dikirim oleh Admin WebApp: <strong style="color: #FFFFFF;">${safeSenderName}</strong>${
          safeSenderEmail ? ` (&lt;${safeSenderEmail}&gt;)` : ''
        }
      </div>
    </div>
  `;
}

export async function handleEmailAction(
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
    if (!checkRateLimit(`email:${session.uid}:${clientIp}`, 25, 5 * 60 * 1000)) {
      res.status(429).json({
        error: 'Terlalu banyak permintaan pengiriman email. Tunggu beberapa saat.',
      });
      return;
    }

    const configured = isEmailDeliveryConfigured();
    const provider = isResendConfigured() ? 'resend' : isSmtpConfigured() ? 'smtp' : null;
    const sessionAdminEmail = isUsableAdminEmail(session.email) ? session.email : null;

    if (action === 'status') {
      if (req.method !== 'GET') {
        res.status(405).json({ error: 'Method tidak diizinkan.' });
        return;
      }
      res.status(200).json({
        ok: true,
        configured,
        provider,
        defaultSenderEmail: sessionAdminEmail,
        defaultSenderName: session.sub || 'Admin SIPRAMYA',
      });
      return;
    }

    if (action === 'send-invitations') {
      if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method tidak diizinkan.' });
        return;
      }

      if (!configured) {
        res.status(200).json({
          ok: false,
          configured: false,
          provider: null,
          error: 'Layanan email server belum dikonfigurasi.',
        });
        return;
      }

      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
        agendaName?: unknown;
        tanggal?: unknown;
        waktu?: unknown;
        lokasi?: unknown;
        catatan?: unknown;
        namaGugusDepan?: unknown;
        senderName?: unknown;
        senderEmail?: unknown;
        defaultMessage?: unknown;
        recipients?: unknown;
      };

      const agendaName =
        typeof body.agendaName === 'string' ? body.agendaName.trim().slice(0, 200) : '';
      const tanggal = typeof body.tanggal === 'string' ? body.tanggal.trim().slice(0, 120) : '';
      const waktu = typeof body.waktu === 'string' ? body.waktu.trim().slice(0, 120) : '';
      const lokasi = typeof body.lokasi === 'string' ? body.lokasi.trim().slice(0, 200) : '';
      const catatan = typeof body.catatan === 'string' ? body.catatan.trim().slice(0, 1000) : '';
      const namaGugusDepan =
        typeof body.namaGugusDepan === 'string'
          ? body.namaGugusDepan.trim().slice(0, 160)
          : 'SIPRAMYA';
      const rawSenderName =
        typeof body.senderName === 'string' ? body.senderName.trim().slice(0, 100) : '';
      const rawSenderEmail =
        typeof body.senderEmail === 'string' ? body.senderEmail.trim().toLowerCase() : '';
      const defaultMessage =
        typeof body.defaultMessage === 'string' ? body.defaultMessage.trim().slice(0, 2500) : '';

      const senderName = rawSenderName || session.sub || 'Admin SIPRAMYA';
      const senderEmail = isUsableAdminEmail(rawSenderEmail)
        ? rawSenderEmail
        : sessionAdminEmail || undefined;

      if (!Array.isArray(body.recipients) || body.recipients.length === 0) {
        res.status(400).json({ error: 'Pilih minimal satu penerima yang memiliki email.' });
        return;
      }
      if (body.recipients.length > 100) {
        res.status(400).json({ error: 'Maksimal 100 penerima email dalam satu kali pengiriman.' });
        return;
      }

      const sanitizedRecipients: EmailInvitationRecipientInput[] = [];
      for (const raw of body.recipients) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Record<string, unknown>;
        const key = typeof item.key === 'string' ? item.key.trim().slice(0, 100) : '';
        const nama = typeof item.nama === 'string' ? item.nama.trim().slice(0, 120) : '';
        const kategori =
          typeof item.kategori === 'string' ? item.kategori.trim().slice(0, 40) : undefined;
        const email = typeof item.email === 'string' ? item.email.trim().toLowerCase() : '';
        const customMessage =
          typeof item.message === 'string' ? item.message.trim().slice(0, 2500) : '';

        if (!key || !nama || !isValidEmailAddress(email)) continue;
        const textToSend = customMessage || defaultMessage;
        if (!textToSend) continue;

        sanitizedRecipients.push({
          key,
          nama,
          kategori,
          email,
          message: textToSend,
        });
      }

      if (sanitizedRecipients.length === 0) {
        res.status(400).json({ error: 'Tidak ada alamat email penerima yang valid.' });
        return;
      }

      const subject = `Undangan Kegiatan ${agendaName || 'Pramuka'} — ${namaGugusDepan}`;
      const results: EmailDeliveryResult[] = [];

      for (const rec of sanitizedRecipients) {
        try {
          const htmlBody = buildInvitationHtml({
            recipientName: rec.nama,
            recipientCategory: rec.kategori,
            namaGugusDepan,
            agendaName,
            tanggal,
            waktu,
            lokasi,
            catatan,
            senderName,
            senderEmail,
          });
          await sendTransactionalEmail({
            toEmail: rec.email,
            subject,
            textBody: rec.message || defaultMessage,
            htmlBody,
            fromName: senderName,
            fromEmail: senderEmail,
            replyTo: senderEmail,
          });
          results.push({
            key: rec.key,
            nama: rec.nama,
            email: rec.email,
            status: 'sent',
            detail: `Terkirim ke ${rec.email}`,
          });
        } catch (err) {
          results.push({
            key: rec.key,
            nama: rec.nama,
            email: rec.email,
            status: 'failed',
            detail: err instanceof Error ? err.message : 'Gagal mengirim email.',
          });
        }
      }

      const sentCount = results.filter((r) => r.status === 'sent').length;
      const failedCount = results.length - sentCount;

      res.status(200).json({
        ok: sentCount > 0,
        configured: true,
        provider,
        senderName,
        senderEmail: senderEmail ?? null,
        sentCount,
        failedCount,
        results,
      });
      return;
    }

    res.status(404).json({ error: 'Endpoint email tidak ditemukan.' });
  } catch (err) {
    console.error('[SIPRAMYA EMAIL API ERROR]', err);
    res.status(500).json({ error: 'Terjadi kesalahan pada layanan pengiriman email.' });
  }
}
