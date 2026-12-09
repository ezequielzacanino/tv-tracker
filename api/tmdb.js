// Función serverless de Vercel: consulta TMDB sin exponer la API key en el navegador.
//
//   GET /api/tmdb?id=tt0903747            → { tmdb, poster, overview, name }
//   GET /api/tmdb?id=tt0903747&similar=1  → { similar: [{ n, o, y }] }
//
// Las respuestas se cachean en la CDN de Vercel, así que cada serie se consulta pocas veces.

const API = "https://api.themoviedb.org/3";

function tmdbFetch(path, params = {}) {
  const key = process.env.TMDB_API_KEY;
  const url = new URL(API + path);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const headers = { accept: "application/json" };
  // El "API Read Access Token" (v4) es un JWT largo; la "API Key" (v3) es corta.
  if (key.startsWith("eyJ")) headers.authorization = "Bearer " + key;
  else url.searchParams.set("api_key", key);
  return fetch(url, { headers });
}

async function findShow(tt) {
  const r = await tmdbFetch(`/find/${tt}`, { external_source: "imdb_id", language: "es-AR" });
  if (!r.ok) throw new Error("TMDB " + r.status);
  const data = await r.json();
  return data.tv_results?.[0] ?? null;
}

export default async function handler(req, res) {
  if (!process.env.TMDB_API_KEY) {
    res.setHeader("cache-control", "no-store");
    return res.status(503).json({ error: "Falta configurar TMDB_API_KEY" });
  }
  const tt = String(req.query.id || "");
  if (!/^tt\d{7,10}$/.test(tt)) return res.status(400).json({ error: "id inválido" });

  try {
    const show = await findShow(tt);
    if (req.query.similar) {
      let similar = [];
      if (show) {
        const r = await tmdbFetch(`/tv/${show.id}/recommendations`, { language: "es-AR", page: "1" });
        if (r.ok) {
          const data = await r.json();
          similar = (data.results || []).map((x) => ({
            n: x.name,
            o: x.original_name,
            y: x.first_air_date ? +x.first_air_date.slice(0, 4) : null,
          }));
        }
      }
      res.setHeader("cache-control", "public, s-maxage=604800, stale-while-revalidate=86400");
      return res.status(200).json({ similar });
    }
    res.setHeader("cache-control", "public, s-maxage=2592000, stale-while-revalidate=86400");
    return res.status(200).json(
      show
        ? { tmdb: show.id, poster: show.poster_path, overview: show.overview || "", name: show.name || "" }
        : { tmdb: null, poster: null, overview: "", name: "" }
    );
  } catch (e) {
    res.setHeader("cache-control", "no-store");
    return res.status(502).json({ error: String(e.message || e) });
  }
}
