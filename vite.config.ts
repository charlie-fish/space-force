import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const art = JSON.parse(readFileSync("src/art-data.json", "utf8"));
const hashes: Record<string, string> = {};
for (const section of [
  art.systems,
  art.cards,
  art.aids,
  art.backs,
  art.features,
  { cover: art.cover, firstPlayer: art.firstPlayer },
])
  for (const item of Object.values(section) as { image: string }[])
    hashes[item.image] = createHash("sha256")
      .update(readFileSync(`public${item.image}`))
      .digest("hex")
      .slice(0, 12);

export default defineConfig({
  base: "./",
  define: { __ART_HASHES__: JSON.stringify(hashes) },
  server: {
    proxy: { "/api": { target: "http://127.0.0.1:3000", changeOrigin: false } },
  },
  build: { target: "es2020", modulePreload: false },
});
