// Catálogo de series (datasets no comerciales de IMDb) y utilidades de formato.

export const toTT = (id) => "tt" + String(id).padStart(7, "0");

/** Descarga public/series.json informando el progreso en MB. */
export async function loadCatalog(onProgress) {
  const res = await fetch("/series.json");
  if (!res.ok) throw new Error("catálogo " + res.status);
  let text;
  if (res.body && onProgress) {
    const reader = res.body.getReader();
    const chunks = [];
    let bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      bytes += value.length;
      onProgress(bytes / 1048576);
    }
    text = await new Blob(chunks).text();
  } else {
    text = await res.text();
  }
  const data = JSON.parse(text);
  const meta = data[0];
  // Campos: id, title, original, mini, year, end, rating, votes, genres, runtime
  const series = data.slice(1).map((r) => ({
    id: r[0],
    tt: toTT(r[0]),
    title: r[1],
    orig: r[2],
    mini: r[3] === 1,
    year: r[4],
    end: r[5],
    rating: r[6],
    votes: r[7],
    g: r[8],
    rt: r[9],
  }));
  const extra = await loadMeta();
  if (extra)
    series.forEach((s) => {
      const v = extra[s.id];
      if (!v) return;
      const [lang, ctry] = v.split("|");
      s.lang = lang || null;
      s.ctry = ctry ? ctry.split(",") : [];
    });
  return {
    series,
    byId: new Map(series.map((s) => [s.id, s])),
    genres: meta.genres,
    updated: meta.updated,
    hasMeta: !!extra,
  };
}

/** Idioma original y países de cada serie (public/meta.json, de TMDB). Opcional. */
async function loadMeta() {
  try {
    const r = await fetch("/meta.json");
    if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) return null;
    return (await r.json()).m;
  } catch {
    return null;
  }
}

const langNames = new Intl.DisplayNames(["es"], { type: "language" });
const regionNames = new Intl.DisplayNames(["es"], { type: "region" });
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
const safe = (fn, code) => {
  try {
    return cap(fn.of(code) || code);
  } catch {
    return code;
  }
};
/** Nombre en castellano de un código de idioma ("ja" → "Japonés"). */
export const langName = (code) => safe(langNames, code);
/** Nombre en castellano de un código de país ("KR" → "Corea del Sur"). */
export const countryName = (code) => safe(regionNames, code);

export const GENRE_ES = {
  Action: "Acción",
  Adventure: "Aventura",
  Animation: "Animación",
  Biography: "Biografía",
  Comedy: "Comedia",
  Crime: "Policial",
  Documentary: "Documental",
  Drama: "Drama",
  Family: "Familiar",
  Fantasy: "Fantasía",
  "Game-Show": "Concursos",
  History: "Historia",
  Horror: "Terror",
  Music: "Música",
  Musical: "Musical",
  Mystery: "Misterio",
  News: "Noticias",
  "Reality-TV": "Reality",
  Romance: "Romance",
  "Sci-Fi": "Ciencia ficción",
  Short: "Corto",
  Sport: "Deporte",
  "Talk-Show": "Talk show",
  Thriller: "Suspenso",
  War: "Bélica",
  Western: "Western",
};

/** Color de cada género (clases h-teal, h-azul, etc.). */
export const GENRE_HUE = {
  Drama: "teal",
  Documentary: "teal",
  Biography: "teal",
  Sport: "teal",
  History: "azul",
  "Sci-Fi": "azul",
  Mystery: "azul",
  War: "azul",
  Crime: "rojo",
  Thriller: "rojo",
  Horror: "rojo",
  Romance: "rojo",
  Comedy: "ambar",
  Family: "ambar",
  Action: "ambar",
  Adventure: "ambar",
  Western: "ambar",
  Animation: "violeta",
  Fantasy: "violeta",
  Music: "violeta",
  Musical: "violeta",
};

export const genreName = (cat, g) => GENRE_ES[cat.genres[g]] ?? cat.genres[g];
export const genreHue = (cat, g) => GENRE_HUE[cat.genres[g]] ?? "teal";

/** 12345 → "12 345" */
export const fmtN = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/** Rango de años: "2008–2013", "2020–" o "1977" para miniseries. */
export const years = (s) =>
  s.year ? (s.mini || s.end === s.year ? String(s.year) : `${s.year}–${s.end ?? ""}`) : "";

/** Normaliza para búsquedas: sin tildes y en minúsculas. */
export const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const imdbUrl = (s) => `https://www.imdb.com/title/${s.tt}/`;
