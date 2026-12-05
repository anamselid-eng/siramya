import { handleWhatsAppAction } from '../_lib/whatsappCore.js';

interface VercelRequestLike {
  method?: string;
  query: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string };
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (data: unknown) => void;
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  const rawAction = req.query?.action;
  const action = Array.isArray(rawAction) ? rawAction[0] ?? '' : rawAction ?? '';

  await handleWhatsAppAction(
    action,
    {
      method: req.method,
      ip: req.socket?.remoteAddress,
      headers: req.headers ?? {},
      body: req.body,
    },
    res
  );
}
