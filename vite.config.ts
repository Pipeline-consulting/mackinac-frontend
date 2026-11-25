import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { sentryVitePlugin } from "@sentry/vite-plugin";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiProxyTarget = env.MACKINAC_API_PROXY_TARGET;
  const apiProxy = apiProxyTarget
    ? {
        "/__mackinac_api": {
          target: apiProxyTarget,
          changeOrigin: true,
          secure: true,
          ws: true,
          rewrite: (requestPath: string) => requestPath.replace(/^\/__mackinac_api/, ""),
          configure: (proxy) => {
            proxy.on("proxyReq", (proxyReq) => proxyReq.removeHeader("origin"));
            proxy.on("proxyReqWs", (proxyReq) => proxyReq.removeHeader("origin"));
          },
        },
      }
    : undefined;

  return {
    server: {
      host: "0.0.0.0",
      port: 8080,
      proxy: apiProxy,
    },
    plugins: [
      react(),
      mode === 'development' &&
      componentTagger(),
      process.env.SENTRY_AUTH_TOKEN &&
        sentryVitePlugin({
          org: process.env.SENTRY_ORG,
          project: process.env.SENTRY_PROJECT,
          authToken: process.env.SENTRY_AUTH_TOKEN,
        }),
    ].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    build: {
      outDir: 'dist',
      assetsDir: 'assets',
      sourcemap: "hidden",
      rollupOptions: {
        output: {
          manualChunks: undefined,
        },
      },
    },
  };
});
