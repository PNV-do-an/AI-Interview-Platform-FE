const { createProxyMiddleware } = require('http-proxy-middleware');

// Only forward API calls. Unknown frontend paths such as /my-profile must fall back
// to index.html instead of being proxied to the backend (which returns 500/404).
module.exports = function (app) {
  app.use(
    '/api',
    createProxyMiddleware({
      target: process.env.REACT_APP_PROXY_TARGET || 'http://localhost:8080',
      changeOrigin: true,
    }),
  );
};
