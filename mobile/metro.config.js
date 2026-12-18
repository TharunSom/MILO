const http = require("node:http");
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

// Keep Metro in a single worker so Windows 8GB systems don't exhaust commit memory
config.maxWorkers = 1;

const finalConfig = withNativeWind(config, { input: "./global.css" });

const BACKEND_HOST = process.env.MILO_BACKEND_HOST || "127.0.0.1";
const BACKEND_PORT = Number(process.env.MILO_BACKEND_PORT || 8000);
const API_PREFIX = "/milo-api";

const prevEnhanceMiddleware = finalConfig.server?.enhanceMiddleware;

finalConfig.server = {
  ...finalConfig.server,
  enhanceMiddleware: (metroMiddleware, metroServer) => {
    const baseMiddleware = prevEnhanceMiddleware
      ? prevEnhanceMiddleware(metroMiddleware, metroServer)
      : metroMiddleware;

    return (req, res, next) => {
      if (!req.url || !req.url.startsWith(API_PREFIX)) {
        return baseMiddleware(req, res, next);
      }

      if (req.method === "OPTIONS") {
        res.writeHead(204, {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
          "Access-Control-Allow-Headers": "*",
        });
        res.end();
        return;
      }

      const targetPath = req.url.slice(API_PREFIX.length) || "/";
      const proxyHeaders = {
        ...req.headers,
        host: `${BACKEND_HOST}:${BACKEND_PORT}`,
      };
      delete proxyHeaders.connection;
      delete proxyHeaders["keep-alive"];
      delete proxyHeaders["transfer-encoding"];
      delete proxyHeaders.upgrade;

      const proxyReq = http.request(
        {
          hostname: BACKEND_HOST,
          port: BACKEND_PORT,
          path: targetPath,
          method: req.method,
          headers: proxyHeaders,
        },
        (proxyRes) => {
          res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
          proxyRes.pipe(res);
        }
      );

      proxyReq.on("error", () => {
        if (!res.headersSent) {
          res.writeHead(502, { "Content-Type": "application/json" });
        }
        res.end(
          JSON.stringify({
            detail: `MILO backend is not running on ${BACKEND_HOST}:${BACKEND_PORT}. Start uvicorn in Terminal 1.`,
          })
        );
      });

      req.pipe(proxyReq);
    };
  },
};

module.exports = finalConfig;
