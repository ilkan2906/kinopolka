import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Пока без R2/D1: сайт статический, а API-роуты ходят в TMDb напрямую.
// Если понадобится кэш ISR между запросами, сюда добавляется
// incrementalCache из @opennextjs/cloudflare/overrides.
export default defineCloudflareConfig({});
