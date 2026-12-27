import { resolve } from 'node:path';
import { defineConfig, type Connect, type Plugin } from 'vite';

/** /panel adresini /panel/ adresine yönlendirir (sondaki / olmadan da açılsın). */
const panelRoute: Connect.NextHandleFunction = (req, res, next) => {
  if (req.url === '/panel' || req.url?.startsWith('/panel?')) {
    res.statusCode = 302;
    res.setHeader('Location', req.url.replace('/panel', '/panel/'));
    res.end();
    return;
  }
  next();
};
const panelPlugin: Plugin = {
  name: 'panel-yolu',
  configureServer: (server) => void server.middlewares.use(panelRoute),
  configurePreviewServer: (server) => void server.middlewares.use(panelRoute),
};

export default defineConfig({
  plugins: [panelPlugin],
  server: { port: 5173, strictPort: true },
  build: {
    rollupOptions: {
      input: {
        sahne: resolve(import.meta.dirname, 'index.html'),
        panel: resolve(import.meta.dirname, 'panel/index.html'),
      },
    },
  },
});
