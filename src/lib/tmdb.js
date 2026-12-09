// Pósters, sinopsis y series recomendadas de TMDB, vía /api/tmdb.

import { useEffect, useState } from "react";

const IMG = "https://image.tmdb.org/t/p/";
export const posterUrl = (path, size = "w500") => IMG + size + path;

const K_POSTERS = "tvt.posters.v2";
let posters = {}; // tt → ruta del póster ("" si no tiene)
try {
  posters = JSON.parse(localStorage.getItem(K_POSTERS) || "{}");
} catch {}

let saveT;
function savePosters() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try {
      localStorage.setItem(K_POSTERS, JSON.stringify(posters));
    } catch {}
  }, 500);
}

/** Si la API no está configurada (503) o falla seguido, se deja de consultar. */
let disabled = false;
let failures = 0;

/* Cola con pocas consultas en paralelo para no saturar. */
const MAX = 6;
let running = 0;
const queue = [];
function enqueue(fn) {
  return new Promise((resolve) => {
    queue.push(() => fn().then(resolve, () => resolve(null)));
    pump();
  });
}
function pump() {
  while (running < MAX && queue.length) {
    const job = queue.shift();
    running++;
    job().finally(() => {
      running--;
      pump();
    });
  }
}

async function get(url) {
  if (disabled) return null;
  const r = await fetch(url);
  if (r.status === 503 || r.status === 404) {
    disabled = true; // sin key o sin función (por ejemplo con `vite` a secas)
    return null;
  }
  if (!r.ok) {
    if (++failures > 5) disabled = true;
    return null;
  }
  if (!(r.headers.get("content-type") || "").includes("json")) {
    disabled = true;
    return null;
  }
  failures = 0;
  return r.json();
}

const info = new Map(); // tt → Promise<{poster, overview, name} | null>

/** Datos de TMDB de una serie (con caché). */
export function tmdbInfo(tt) {
  if (!info.has(tt)) {
    info.set(
      tt,
      enqueue(() => get(`/api/tmdb?id=${tt}`)).then((d) => {
        if (!d) {
          info.delete(tt);
          return null;
        }
        posters[tt] = d.poster || "";
        savePosters();
        return d;
      })
    );
  }
  return info.get(tt);
}

/** Póster ya conocido: ruta, "" si no tiene, undefined si no se sabe. */
export const knownPoster = (tt) => posters[tt];

/** Precarga el póster de una serie que va a aparecer pronto. */
export function prefetch(tt) {
  tmdbInfo(tt).then((d) => {
    if (d?.poster) new Image().src = posterUrl(d.poster);
  });
}

/** Hook: datos de TMDB de una serie cuando `enabled` es true. */
export function useTmdb(tt, enabled = true) {
  const [data, setData] = useState(null);
  useEffect(() => {
    setData(null);
    if (!tt || !enabled) return;
    let alive = true;
    tmdbInfo(tt).then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, [tt, enabled]);
  return data;
}

/* ---------- Series parecidas (para el recomendador) ---------- */

const K_SIM = "tvt.similar.v1";
let simCache = {};
try {
  simCache = JSON.parse(localStorage.getItem(K_SIM) || "{}");
} catch {}
const WEEK = 7 * 864e5;

/** Recomendaciones de TMDB para una serie: [{n, o, y}] (nombre, original, año). */
export async function tmdbSimilar(tt) {
  const c = simCache[tt];
  if (c && Date.now() - c.t < WEEK) return c.l;
  const d = await enqueue(() => get(`/api/tmdb?id=${tt}&similar=1`));
  if (!d) return null;
  simCache[tt] = { t: Date.now(), l: d.similar };
  // Se guardan como mucho 60 series para no llenar el localStorage.
  const keys = Object.keys(simCache);
  if (keys.length > 60) keys.sort((a, b) => simCache[a].t - simCache[b].t).slice(0, keys.length - 60).forEach((k) => delete simCache[k]);
  try {
    localStorage.setItem(K_SIM, JSON.stringify(simCache));
  } catch {}
  return d.similar;
}
