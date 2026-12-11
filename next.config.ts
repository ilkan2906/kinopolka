import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

// Только для `next dev`: подключает локальные биндинги Cloudflare
// (wrangler.jsonc). На сборку для Netlify и Cloudflare не влияет.
if (process.env.NODE_ENV === "development") {
  initOpenNextCloudflareForDev();
}

const nextConfig: NextConfig = {
  /* config options here */
  // Cloudflare Workers (OpenNext) ещё не поддерживает Cache Components/PPR:
  // со включёнными опциями главная страница зависает. При сборке под
  // Cloudflare (CF_BUILD=1) выключаем их, для Netlify всё остаётся как было.
  cacheComponents: process.env.CF_BUILD !== "1",
  partialPrefetching: process.env.CF_BUILD !== "1",
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
