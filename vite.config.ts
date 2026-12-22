import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { searchYoutubeCandidates } from './server/ytSearchCore';

function ytSearchMiddlewarePlugin(): Plugin {
  const attach = (middlewares: {
    use: (
      path: string,
      fn: (
        req: { url?: string },
        res: {
          statusCode: number;
          setHeader: (k: string, v: string) => void;
          end: (b: string) => void;
        }
      ) => void
    ) => void;
  }) => {
    middlewares.use('/api/yt-search', async (req, res) => {
      try {
        const parsed = new URL(req.url || '/', 'http://localhost');
        const q = parsed.searchParams.get('q') || '';
        const dur = Number(parsed.searchParams.get('dur') || '0') || 0;
        const candidates = q.trim().length >= 2 ? await searchYoutubeCandidates(q, dur) : [];
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ videoId: candidates[0]?.videoId || null, candidates }));
      } catch {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ videoId: null, candidates: [] }));
      }
    });
  };

  return {
    name: 'waxline-yt-search-api',
    configureServer(server) {
      attach(server.middlewares);
    },
    configurePreviewServer(server) {
      attach(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), ytSearchMiddlewarePlugin()],
});
