// Filtros del mazo de Descubrir (se guardan en localStorage).

export const DEFAULT_FILTERS = {
  votes: 10000,
  score: 0,
  genres: {}, // nombre de género → 1 (incluir) o -1 (excluir)
  yFrom: 0,
  yTo: 0,
  type: "all", // all | series | mini
  status: "all", // all | on | ended
  langs: [], // idiomas originales (códigos ISO 639-1); vacío = todos
  countries: [], // países de origen (ISO 3166-1); vacío = todos
  sort: "votes", // votes | score | recent
  recs: true, // intercalar series de "Para vos" en el mazo
};

const KEY = "tvt.filters.v4";
const OLD_KEY = "tvt.filters.v3"; // hasta que el orden por defecto pasó a "Más votadas"

export function loadFilters() {
  try {
    const cur = localStorage.getItem(KEY);
    if (cur) return { ...DEFAULT_FILTERS, ...JSON.parse(cur) };
    // Filtros viejos: se conservan, pero el orden pasa al nuevo por defecto.
    const { sort, ...old } = JSON.parse(localStorage.getItem(OLD_KEY) || "{}");
    return { ...DEFAULT_FILTERS, ...old };
  } catch {
    return DEFAULT_FILTERS;
  }
}

export function saveFilters(f) {
  try {
    localStorage.setItem(KEY, JSON.stringify(f));
  } catch {}
}

export function activeFilterCount(f) {
  return (
    (f.votes !== DEFAULT_FILTERS.votes ? 1 : 0) +
    (f.score ? 1 : 0) +
    Object.keys(f.genres).length +
    (f.yFrom || f.yTo ? 1 : 0) +
    (f.type !== "all" ? 1 : 0) +
    (f.status !== "all" ? 1 : 0) +
    (f.recs === false ? 1 : 0) +
    (f.langs?.length || 0) +
    (f.countries?.length || 0)
  );
}

export function makePredicate(cat, f) {
  const inc = new Set();
  const exc = new Set();
  cat.genres.forEach((name, i) => {
    if (f.genres[name] === 1) inc.add(i);
    else if (f.genres[name] === -1) exc.add(i);
  });
  const langs = new Set(f.langs || []);
  const ctrs = new Set(f.countries || []);
  return (s) =>
    !(
      (langs.size && !langs.has(s.lang)) ||
      (ctrs.size && !s.ctry?.some((c) => ctrs.has(c))) ||
      s.votes < f.votes ||
      s.rating < f.score ||
      (inc.size && !s.g.some((g) => inc.has(g))) ||
      (exc.size && s.g.some((g) => exc.has(g))) ||
      (f.yFrom && (s.year ?? 0) < f.yFrom) ||
      (f.yTo && (s.year ?? 9999) > f.yTo) ||
      (f.type !== "all" && s.mini !== (f.type === "mini")) ||
      (f.status === "on" && (s.mini || s.end != null)) ||
      (f.status === "ended" && !s.mini && s.end == null)
    );
}

export function sortDeck(list, f) {
  if (f.sort === "votes") list.sort((a, b) => b.votes - a.votes);
  else if (f.sort === "recent") list.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || b.rating - a.rating);
  return list; // "score": el catálogo ya viene ordenado por score
}
