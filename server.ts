import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { handleAuthAction } from './api/_lib/authCore.js';
import { handleEmailAction } from './api/_lib/emailCore.js';
import { handleRegionsAction } from './api/_lib/regionsCore.js';
import { handleWhatsAppAction } from './api/_lib/whatsappCore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.all('/api/auth/:action', async (req: Request, res: Response) => {
    const action = req.params.action || '';
    await handleAuthAction(
      action,
      {
        method: req.method,
        ip: req.ip,
        headers: req.headers,
        body: req.body,
      },
      res
    );
  });

  app.all('/api/whatsapp/:action', async (req: Request, res: Response) => {
    const action = req.params.action || '';
    await handleWhatsAppAction(
      action,
      {
        method: req.method,
        ip: req.ip,
        headers: req.headers,
        body: req.body,
      },
      res
    );
  });

  app.all('/api/email/:action', async (req: Request, res: Response) => {
    const action = req.params.action || '';
    await handleEmailAction(
      action,
      {
        method: req.method,
        ip: req.ip,
        headers: req.headers,
        body: req.body,
      },
      res
    );
  });

  app.get('/api/regions/:action', async (req: Request, res: Response) => {
    const action = req.params.action || '';
    res.setHeader('Cache-Control', 'public, max-age=86400');
    await handleRegionsAction(
      action,
      {
        method: req.method,
        ip: req.ip,
        headers: req.headers,
        query: req.query as Record<string, string | string[] | undefined>,
      },
      res
    );
  });

  // Error handler for invalid JSON bodies
  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Format payload tidak valid.' });
      return;
    }
    next(err);
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SIPRAMYA server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SIPRAMYA server:', err);
  process.exit(1);
});
