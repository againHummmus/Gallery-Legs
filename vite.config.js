import { defineConfig } from 'vite';

// The museum's servers sit behind Cloudflare, which challenges anonymous image
// requests. The API docs ask clients to identify themselves with this header
// (https://api.artic.edu/docs/#authentication). A browser can't send it to the
// image host directly because the CORS preflight is challenged, hence the proxy.
const AIC_USER_AGENT = process.env.AIC_USER_AGENT || 'gallery-legs';

const aic = (target, prefix) => ({
  target,
  changeOrigin: true,
  rewrite: (path) => path.slice(prefix.length),
  headers: { 'AIC-User-Agent': AIC_USER_AGENT },
  configure: (proxy) => {
    proxy.on('proxyReq', (req) => {
      for (const name of ['cookie', 'origin', 'referer']) req.removeHeader(name);
    });
  },
});

const proxy = {
  '/aic-api': aic('https://api.artic.edu', '/aic-api'),
  '/aic-images': aic('https://www.artic.edu', '/aic-images'),
};

export default defineConfig({
  server: { proxy },
  preview: { proxy },
});
