// Recomendadores por contenido.
//
// Cada serie es un vector de géneros pesados por IDF (los géneros raros dicen más que
// "Drama"). El perfil de una persona suma esos vectores con un peso por serie:
//   - vista con puntaje: (puntaje − promedio propio suavizado) / 2,25 + 0,15
//   - vista sin puntaje: +0,2 · para ver: +0,35 · "no la vi": 0 (no dice nada del gusto)
//   · "no me interesa": −0,35
// Con los mismos pesos se arma una afinidad por idioma original y por país (ver attrAff).
// El puntaje final mezcla afinidad de géneros (coseno con el perfil), afinidad de idioma
// y país, calidad IMDb bayesiana y cercanía de época, con una penalidad por repetir la
// misma combinación de géneros. Se excluye lo que es de un idioma o país que venís
// descartando o puntuando bajo de forma constante.

import { norm } from "./catalog.js";

const PRIOR = 2.75; // promedio de estrellas que se asume con pocos datos
const C = 7.2; // media del catálogo para el rating bayesiano
const M = 20000; // votos "virtuales" del rating bayesiano

/** Vectores de géneros (se calculan una vez por catálogo). */
export function genreBase(cat) {
  if (genreBase.cat === cat) return genreBase.val;
  const G = cat.genres.length;
  const df = new Float64Array(G);
  cat.series.forEach((s) => s.g.forEach((g) => df[g]++));
  const N = cat.series.length;
  const idf = Array.from(df, (d) => (d ? Math.log(N / d) : 0));
  const short = cat.genres.indexOf("Short");
  if (short >= 0) idf[short] = 0;
  const cache = new Map();
  const vec = (s) => {
    let v = cache.get(s.id);
    if (v) return v;
    let n = 0;
    s.g.forEach((g) => (n += idf[g] * idf[g]));
    n = Math.sqrt(n) || 1;
    v = s.g.filter((g) => idf[g] > 0).map((g) => [g, idf[g] / n]);
    cache.set(s.id, v);
    return v;
  };
  genreBase.cat = cat;
  genreBase.val = { G, vec };
  return genreBase.val;
}

const dot = (p, v) => {
  let z = 0;
  v.forEach(([g, x]) => (z += p[g] * x));
  return z;
};

const quality = (s) => {
  const br = (s.votes * s.rating + M * C) / (s.votes + M);
  return Math.max(0, Math.min(1, (br - 6.5) / 2.5));
};

const clampW = (w) => Math.max(-1.2, Math.min(1.2, w));

const LIKED_MIN = 3.5; // puntaje mínimo para decir "Porque te gustó X"
const ATTR_K = 3; // series "virtuales" neutras: con pocas, el idioma o país casi no pesa
const ATTR_MIN = 3; // series necesarias para que un idioma o país pese
const ATTR_CUT = -0.2; // por debajo de esto (y con ATTR_BLOCK series o más) se excluye
const ATTR_BLOCK = 4;

/** Suma un peso a la afinidad de un idioma o país. */
const bump = (m, k, w) => {
  if (!k) return;
  const o = m.get(k) || { w: 0, n: 0 };
  o.w += w;
  o.n++;
  m.set(k, o);
};

/** Afinidad suavizada de una clave: promedio de pesos tirado hacia 0 con pocas series. */
const keyAff = (m, k) => {
  const o = k && m.get(k);
  if (!o || o.n < ATTR_MIN) return { a: 0, n: o?.n ?? 0 };
  return { a: o.w / (o.n + ATTR_K), n: o.n };
};

/**
 * Afinidad de una serie por su idioma original y sus países, de −1 a 1 aprox.
 * `block` es true si el idioma o algún país viene siempre mal (se excluye la serie).
 */
export function attrAff(pr, s) {
  const l = keyAff(pr.langs, s.lang);
  let ca = 0;
  let cn = 0;
  let block = l.n >= ATTR_BLOCK && l.a <= ATTR_CUT;
  (s.ctry || []).forEach((c) => {
    const x = keyAff(pr.ctrs, c);
    if (!x.n) return;
    ca += x.a;
    cn++;
    if (x.n >= ATTR_BLOCK && x.a <= ATTR_CUT) block = true;
  });
  const c = cn ? ca / cn : 0;
  // Idioma y país suelen ir juntos (ja/JP); se promedian para no contar doble.
  const a = l.n && cn ? (l.a + c) / 2 : l.a || c;
  return { a, block };
}

/**
 * Perfil de gustos de una persona.
 * P = { seen: Set, want: Set, no: Set, r: Map<id, puntaje> }
 */
export function profile(cat, P) {
  const B = genreBase(cat);
  const rated = [];
  P.seen.forEach((i) => {
    const r = P.r.get(i);
    if (r != null) rated.push(r);
  });
  const mu = rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : PRIOR;
  const c = (mu * rated.length + PRIOR * 3) / (rated.length + 3);
  const p = new Float64Array(B.G);
  const liked = []; // vistas que gustaron (puntaje alto), para explicar recomendaciones
  const seenU = []; // vistas sin puntaje, para "Porque viste X"
  const langs = new Map();
  const ctrs = new Map();
  let ny = 0;
  let wy = 0;
  const add = (i, w, seen) => {
    const s = cat.byId.get(i);
    if (!s || !w) return;
    w = clampW(w);
    bump(langs, s.lang, w);
    (s.ctry || []).forEach((c) => bump(ctrs, c, w));
    const v = B.vec(s);
    v.forEach(([g, x]) => (p[g] += w * x));
    if (w > 0 && s.year) {
      ny += w * s.year;
      wy += w;
    }
    if (!seen || w <= 0) return;
    const r = P.r.get(i);
    if (r == null) seenU.push({ s, w, r: null, u: true, m: new Map(v) });
    else if (r >= LIKED_MIN && r >= c) liked.push({ s, w, r, m: new Map(v) });
  };
  P.seen.forEach((i) => {
    const r = P.r.get(i);
    add(i, r != null ? (r - c) / 2.25 + 0.15 : 0.2, true);
  });
  P.want.forEach((i) => add(i, 0.35));
  P.nope?.forEach((i) => add(i, -0.35));
  return {
    p,
    pn: Math.sqrt(p.reduce((a, b) => a + b * b, 0)),
    ym: wy ? ny / wy : 0,
    c,
    liked,
    seenU,
    langs,
    ctrs,
    n: P.seen.size + P.want.size + P.no.size + (P.nope?.size ?? 0),
    nr: rated.length,
  };
}

/** La vista que más se parece (por géneros) a una candidata, para el "Porque te gustó X". */
function bestAnchor(v, anchors) {
  let best = null;
  let bs = 0;
  for (const z of anchors) {
    let sim = 0;
    v.forEach(([g, x]) => {
      const y = z.m.get(g);
      if (y) sim += x * y;
    });
    const s2 = sim * sim * z.w;
    if (sim >= 0.55 && s2 > bs) {
      bs = s2;
      best = z;
    }
  }
  return best;
}

/** Baja un poco las que repiten la misma combinación de géneros, para variar. */
function diversify(list) {
  const top = list.slice(0, 500);
  const cnt = new Map();
  top.forEach((o) => {
    const k = o.s.g.join(",");
    const n = cnt.get(k) || 0;
    o.adj = o.sc - 0.035 * n;
    cnt.set(k, n + 1);
  });
  return top.sort((a, b) => b.adj - a.adj);
}

/**
 * Recomendaciones para una persona.
 * `similar`: Map<id, {from: serie, n}> con las series que TMDB recomienda a partir de lo
 * que más le gustó (opcional).
 */
export function recommend(cat, P, similar) {
  const B = genreBase(cat);
  const pr = profile(cat, P);
  const res = { items: [], n: pr.n, nr: pr.nr };
  if (!pr.pn) return res;
  const marked = (id) => P.seen.has(id) || P.want.has(id) || P.no.has(id) || P.nope?.has(id);
  const out = [];
  cat.series.forEach((s) => {
    if (marked(s.id) || s.votes < 3000) return;
    const v = B.vec(s);
    const cs = dot(pr.p, v) / pr.pn;
    const sim = similar?.get(s.id);
    if (cs <= 0.05 && !(sim && cs > -0.05)) return;
    const at = attrAff(pr, s);
    if (at.block) return;
    const era = pr.ym && s.year ? Math.exp(-Math.abs(s.year - pr.ym) / 18) : 0.6;
    const bonus = sim ? 0.09 + 0.03 * Math.min(3, sim.n - 1) : 0;
    out.push({ s, v, cs, at: at.a, sim, sc: 0.62 * cs + 0.25 * at.a + 0.28 * quality(s) + 0.1 * era + bonus });
  });
  out.sort((a, b) => b.sc - a.sc);
  res.items = diversify(out)
    .slice(0, 150)
    .map((o) => ({
      s: o.s,
      match: Math.round(Math.max(0, Math.min(1, o.cs + 0.4 * o.at + (o.sim ? 0.1 : 0))) * 100),
      b: bestAnchor(o.v, pr.liked) ?? bestAnchor(o.v, pr.seenU),
      sim: o.sim?.from ?? null,
      gs: topGenres(o.v, pr.p),
    }));
  return res;
}

const topGenres = (v, p) =>
  v
    .map(([g, x]) => [g, p[g] * x])
    .filter(([, x]) => x > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([g]) => g);

/**
 * Recomendaciones para ver de a dos. Combina el perfil de cada uno con un vector común
 * (media geométrica de los géneros que les gustan a los dos) reforzado con las series
 * que vieron y puntuaron ambos. Descarta lo que ya vio o no le interesa a cualquiera de los dos.
 */
export function recommendTogether(cat, A, Bp) {
  const B = genreBase(cat);
  const pa = profile(cat, A);
  const pb = profile(cat, Bp);
  const res = { items: [], ok: !!(pa.pn && pb.pn) };
  if (!res.ok) return res;
  const cm = new Float64Array(B.G);
  for (let g = 0; g < B.G; g++) {
    const x = pa.p[g] / pa.pn;
    const y = pb.p[g] / pb.pn;
    cm[g] = x > 0 && y > 0 ? Math.sqrt(x * y) : x < 0 || y < 0 ? Math.min(x, y) * 0.5 : 0;
  }
  const anchors = [];
  A.seen.forEach((i) => {
    if (!Bp.seen.has(i)) return;
    const s = cat.byId.get(i);
    const ra = A.r.get(i);
    const rb = Bp.r.get(i);
    if (!s || ra == null || rb == null) return;
    const lo = Math.min(ra - pa.c, rb - pb.c) / 2.25;
    const v = B.vec(s);
    v.forEach(([g, x]) => (cm[g] += 0.5 * lo * x));
    if (Math.min(ra, rb) >= 3.5) anchors.push({ s, w: lo + 0.2, ra, rb, m: new Map(v) });
  });
  const cn = Math.sqrt(cm.reduce((a, b) => a + b * b, 0)) || 1;
  const ym = pa.ym && pb.ym ? (pa.ym + pb.ym) / 2 : pa.ym || pb.ym;
  const out = [];
  cat.series.forEach((s) => {
    if (A.seen.has(s.id) || Bp.seen.has(s.id) || A.nope?.has(s.id) || Bp.nope?.has(s.id) || s.votes < 3000) return;
    const v = B.vec(s);
    if (!v.length) return;
    const ca = dot(pa.p, v) / pa.pn;
    const cb = dot(pb.p, v) / pb.pn;
    const cc = dot(cm, v) / cn;
    const lo = Math.min(ca, cb);
    const mn = (ca + cb) / 2;
    const wa = A.want.has(s.id);
    const wb = Bp.want.has(s.id);
    if (lo < -0.05 || (mn <= 0.05 && !wa && !wb)) return;
    const ta = attrAff(pa, s);
    const tb = attrAff(pb, s);
    if ((ta.block && !wa) || (tb.block && !wb)) return;
    const aff = 0.4 * cc + 0.42 * lo + 0.18 * mn + 0.15 * Math.min(ta.a, tb.a) + 0.1 * ((ta.a + tb.a) / 2);
    const era = ym && s.year ? Math.exp(-Math.abs(s.year - ym) / 18) : 0.6;
    out.push({ s, v, ca, cb, aff, wa, wb, sc: 0.6 * aff + 0.25 * quality(s) + 0.07 * era + (wa && wb ? 0.14 : wa || wb ? 0.06 : 0) });
  });
  out.sort((a, b) => b.sc - a.sc);
  const pc = (x) => Math.round(Math.max(0, Math.min(1, x)) * 100);
  res.items = diversify(out)
    .slice(0, 150)
    .map((o) => ({
      s: o.s,
      ma: pc(o.ca),
      mb: pc(o.cb),
      match: pc(((o.ca + o.cb) / 2) * 0.5 + o.aff * 0.5 + 0.1),
      b: bestAnchor(o.v, anchors),
      gs: topGenres(o.v, cm),
      wa: o.wa,
      wb: o.wb,
    }));
  return res;
}

/* ---------- Cruce de recomendaciones de TMDB con el catálogo ---------- */

/** Índice título+año → serie, para reconocer las series que devuelve TMDB. */
export function titleIndex(cat) {
  if (titleIndex.cat === cat) return titleIndex.val;
  const idx = new Map();
  const put = (t, s) => {
    if (!t || !s.year) return;
    const k = norm(t) + "|" + s.year;
    const cur = idx.get(k);
    if (!cur || s.votes > cur.votes) idx.set(k, s);
  };
  cat.series.forEach((s) => {
    put(s.title, s);
    put(s.orig, s);
  });
  titleIndex.cat = cat;
  titleIndex.val = idx;
  return idx;
}

export function matchTmdb(cat, x) {
  const idx = titleIndex(cat);
  if (!x.y) return null;
  for (const t of [x.o, x.n]) {
    if (!t) continue;
    for (const y of [x.y, x.y - 1, x.y + 1]) {
      const s = idx.get(norm(t) + "|" + y);
      if (s) return s;
    }
  }
  return null;
}
