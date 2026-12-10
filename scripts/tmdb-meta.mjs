// Idioma original y país de origen de cada serie del catálogo, sacados de TMDB.
// Escribe public/meta.json, que la app usa para los filtros de idioma y país.
//
//   TMDB_API_KEY=... node scripts/tmdb-meta.mjs          → solo las series que faltan
//   TMDB_API_KEY=... node scripts/tmdb-meta.mjs --all    → vuelve a consultar todas
//
// Lo corre la GitHub Action "Datos de TMDB" (.github/workflows/tmdb-meta.yml).

import { readFileSync, writeFileSync, existsSync } from "node:fs";

const KEY = process.env.TMDB_API_KEY;
if (!KEY) {
  console.error("Falta TMDB_API_KEY");
  process.exit(1);
}
const OUT = new URL("../public/meta.json", import.meta.url);
const CAT = new URL("../public/series.json", import.meta.url);
const ALL = process.argv.includes("--all");
const CONCURRENCY = 12;

const tt = (id) => "tt" + String(id).padStart(7, "0");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function find(id) {
  const url = new URL(`https://api.themoviedb.org/3/find/${tt(id)}`);
  url.searchParams.set("external_source", "imdb_id");
  const headers = { accept: "application/json" };
  if (KEY.startsWith("eyJ")) headers.authorization = "Bearer " + KEY;
  else url.searchParams.set("api_key", KEY);
  for (let attempt = 0; attempt < 6; attempt++) {
    const r = await fetch(url, { headers });
    if (r.status === 429 || r.status >= 500) {
      await sleep(1000 * (attempt + 1));
      continue;
    }
    if (!r.ok) throw new Error(`TMDB ${r.status} en ${tt(id)}`);
    const show = (await r.json()).tv_results?.[0];
    // "en|US,GB": idioma original | países de origen. "" si TMDB no la tiene.
    return show ? `${show.original_language || ""}|${(show.origin_country || []).join(",")}` : "";
  }
  throw new Error(`TMDB no responde (${tt(id)})`);
}

const ids = JSON.parse(readFileSync(CAT, "utf8"))
  .slice(1)
  .map((r) => r[0]);
const prev = existsSync(OUT) && !ALL ? JSON.parse(readFileSync(OUT, "utf8")).m : {};
const m = {};
const todo = [];
for (const id of ids) {
  if (prev[id] != null) m[id] = prev[id];
  else todo.push(id);
}
console.log(`${ids.length} series, ${todo.length} para consultar`);

let done = 0;
let failed = 0;
async function worker() {
  while (todo.length) {
    const id = todo.shift();
    try {
      m[id] = await find(id);
    } catch (e) {
      failed++;
      console.warn(e.message);
    }
    if (++done % 500 === 0) console.log(`${done}…`);
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));

writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString().slice(0, 10), m }));
console.log(`Listo: ${Object.keys(m).length} series en public/meta.json (${failed} errores)`);
