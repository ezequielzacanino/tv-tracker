// Estado del usuario: estados de cada serie (vista / para ver / no la vi / no me interesa) y puntajes.
//
// Funciona "offline first": todo se guarda al instante en localStorage y, si hay sesión
// de Supabase, se sincroniza en segundo plano. Cada cambio lleva su marca de tiempo (t,
// en ms) y gana la versión más nueva, así que se puede usar desde varios dispositivos.

import { useSyncExternalStore } from "react";
import { supabase } from "./supabase.js";

export const STATUSES = ["seen", "want", "no", "nope", "clear"];

const K_MARKS = "tvt.v1.state";
const K_MARKS_PEND = "tvt.v1.pending";
const K_RATINGS = "tvt.ratings.v1";
const K_RATINGS_PEND = "tvt.ratings.pending";
const K_UID = "tvt.uid";

/** imdb id → { s: estado, t: ms } */
const marks = new Map();
/** imdb id → { r: 0..5 (0 = sin puntaje), t: ms } */
const ratings = new Map();
let pendMarks = new Set();
let pendRatings = new Set();

/** local | syncing | synced | error */
let sync = "local";
/** Usuario de Supabase con sesión, o null. */
let user = null;
let version = 0;
const listeners = new Set();

export function emit() {
  version++;
  listeners.forEach((f) => f());
}
export const subscribe = (f) => (listeners.add(f), () => listeners.delete(f));

/** Re-renderiza cuando cambia cualquier marca, puntaje o estado de sincronización. */
export const useStore = () => useSyncExternalStore(subscribe, () => version);

export const getSync = () => sync;
export const getUser = () => user;

/* ---------- Persistencia local ---------- */

function loadLocal() {
  try {
    JSON.parse(localStorage.getItem(K_MARKS) || "[]").forEach(([id, s, t]) => marks.set(id, { s, t }));
    pendMarks = new Set(JSON.parse(localStorage.getItem(K_MARKS_PEND) || "[]"));
    JSON.parse(localStorage.getItem(K_RATINGS) || "[]").forEach(([id, r, t]) => ratings.set(id, { r, t }));
    pendRatings = new Set(JSON.parse(localStorage.getItem(K_RATINGS_PEND) || "[]"));
  } catch {}
}

let saveTimer;
function saveLocal() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(K_MARKS, JSON.stringify([...marks].map(([id, v]) => [id, v.s, v.t])));
      localStorage.setItem(K_MARKS_PEND, JSON.stringify([...pendMarks]));
      localStorage.setItem(K_RATINGS, JSON.stringify([...ratings].map(([id, v]) => [id, v.r, v.t])));
      localStorage.setItem(K_RATINGS_PEND, JSON.stringify([...pendRatings]));
    } catch {}
  }, 200);
}

/* ---------- Lectura ---------- */

/** Estado de una serie: "seen" | "want" | "no" (no la vi) | "nope" (no me interesa) | null */
export function statusOf(id) {
  const m = marks.get(id);
  return m && m.s !== "clear" ? m.s : null;
}

/** Lista de [id, estado] de todas las series marcadas. */
/** [imdb id, estado, ms de la última marca] de todo lo marcado. */
export function allMarks() {
  const out = [];
  marks.forEach((v, id) => {
    if (v.s !== "clear") out.push([id, v.s, v.t]);
  });
  return out;
}

/** Puntaje de 0,5 a 5, o null. */
export function ratingOf(id) {
  const v = ratings.get(id);
  return v && v.r > 0 ? v.r : null;
}

export function allRatings() {
  const out = new Map();
  ratings.forEach((v, id) => {
    if (v.r > 0) out.set(id, v.r);
  });
  return out;
}

export const fmtRating = (r) =>
  r.toLocaleString("es-AR", { minimumFractionDigits: r % 1 ? 1 : 0, maximumFractionDigits: 1 });

/** Texto con la cantidad de vistas puntuadas y el promedio. */
export function ratingSummary() {
  const a = [];
  ratings.forEach((v, id) => {
    if (v.r > 0 && statusOf(id) === "seen") a.push(v.r);
  });
  if (!a.length) return "";
  const avg = Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10;
  return ` · ${a.length} puntuadas, tu promedio ${fmtRating(avg)} ★`;
}

/* ---------- Escritura ---------- */

/** Cambia el estado de una serie (null para quitarlo). */
export function setStatus(id, s) {
  marks.set(id, { s: s ?? "clear", t: Date.now() });
  pendMarks.add(id);
  saveLocal();
  emit();
  flush();
}

/** Cambia el puntaje (0 o null para borrarlo). */
export function setRating(id, r) {
  ratings.set(id, { r: r || 0, t: Date.now() });
  pendRatings.add(id);
  saveLocal();
  emit();
  flush();
}

/** Mezcla un registro remoto: gana el más nuevo. Devuelve true si cambió el local. */
function mergeMark(id, s, t) {
  const cur = marks.get(id);
  if (!cur || t > cur.t) {
    marks.set(id, { s, t });
    pendMarks.delete(id);
    return true;
  }
  if (cur.t > t) pendMarks.add(id);
  return false;
}

function mergeRating(id, r, t) {
  const cur = ratings.get(id);
  if (!cur || t > cur.t) {
    ratings.set(id, { r, t });
    pendRatings.delete(id);
    return true;
  }
  if (cur.t > t) pendRatings.add(id);
  return false;
}

/* ---------- Sincronización con Supabase ---------- */

const PAGE = 1000;

/** Trae todas las filas de una tabla para un usuario, paginando. */
export async function fetchAll(table, columns, userId) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .eq("user_id", userId)
      .order("imdb_id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

async function pull() {
  if (!user) return;
  sync = "syncing";
  emit();
  try {
    const [m, r] = await Promise.all([
      fetchAll("marks", "imdb_id,status,t", user.id),
      fetchAll("ratings", "imdb_id,rating,t", user.id),
    ]);
    const seenM = new Set();
    const seenR = new Set();
    m.forEach((row) => {
      if (!STATUSES.includes(row.status)) return;
      seenM.add(row.imdb_id);
      mergeMark(row.imdb_id, row.status, Number(row.t));
    });
    r.forEach((row) => {
      seenR.add(row.imdb_id);
      mergeRating(row.imdb_id, Number(row.rating), Number(row.t));
    });
    // Lo que hay local y no en la nube (por ejemplo, lo marcado antes de entrar) se sube.
    marks.forEach((_, id) => seenM.has(id) || pendMarks.add(id));
    ratings.forEach((_, id) => seenR.has(id) || pendRatings.add(id));
    sync = "synced";
    saveLocal();
    emit();
    await flush();
  } catch (e) {
    console.error("TV Tracker: no se pudo sincronizar", e);
    sync = "error";
    emit();
  }
}

let flushing = false;
const BATCH = 500;

async function flush() {
  if (!user || flushing || sync === "syncing" || (!pendMarks.size && !pendRatings.size)) return;
  flushing = true;
  try {
    const ids = [...pendMarks];
    for (let i = 0; i < ids.length; i += BATCH) {
      const chunk = ids.slice(i, i + BATCH).filter((id) => marks.has(id));
      const rows = chunk.map((id) => ({ user_id: user.id, imdb_id: id, status: marks.get(id).s, t: marks.get(id).t }));
      if (rows.length) {
        const { error } = await supabase.from("marks").upsert(rows);
        if (error) throw error;
      }
      rows.forEach((row) => marks.get(row.imdb_id)?.t === row.t && pendMarks.delete(row.imdb_id));
    }
    const rids = [...pendRatings];
    for (let i = 0; i < rids.length; i += BATCH) {
      const chunk = rids.slice(i, i + BATCH).filter((id) => ratings.has(id));
      const rows = chunk.map((id) => ({ user_id: user.id, imdb_id: id, rating: ratings.get(id).r, t: ratings.get(id).t }));
      if (rows.length) {
        const { error } = await supabase.from("ratings").upsert(rows);
        if (error) throw error;
      }
      rows.forEach((row) => ratings.get(row.imdb_id)?.t === row.t && pendRatings.delete(row.imdb_id));
    }
    sync = "synced";
  } catch (e) {
    console.error("TV Tracker: no se pudo guardar en la nube", e);
    sync = "error";
  } finally {
    flushing = false;
    saveLocal();
    emit();
    if (sync === "synced" && (pendMarks.size || pendRatings.size)) setTimeout(flush, 500);
  }
}

/** Si en este navegador entra otra cuenta, se limpia el estado local de la anterior. */
function uidGuard(uid) {
  try {
    const prev = localStorage.getItem(K_UID);
    if (prev && prev !== uid) {
      marks.clear();
      ratings.clear();
      pendMarks.clear();
      pendRatings.clear();
      saveLocal();
    }
    localStorage.setItem(K_UID, uid);
  } catch {}
}

const authListeners = new Set();
export const onUserChange = (f) => (authListeners.add(f), () => authListeners.delete(f));

function setUser(u) {
  const changed = (u?.id ?? null) !== (user?.id ?? null);
  user = u;
  if (!changed) return;
  if (u) {
    uidGuard(u.id);
    pull();
  } else {
    sync = "local";
  }
  emit();
  authListeners.forEach((f) => f(u));
}

export function initStore() {
  loadLocal();
  if (!supabase) return;
  supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
  supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
  // Al volver a la pestaña, traer lo que se haya marcado desde otro dispositivo.
  let last = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && user && Date.now() - last > 60_000) {
      last = Date.now();
      pull();
    }
  });
  addEventListener("online", () => flush());
}

/* ---------- Cuenta ---------- */

export async function signInWithEmail(email) {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: location.origin + location.pathname },
  });
  if (error) throw error;
}

export async function signOut() {
  await supabase.auth.signOut();
}

/** Borra todas las marcas y puntajes (locales y en la nube). */
export async function clearAll() {
  if (user) {
    const a = await supabase.from("marks").delete().eq("user_id", user.id);
    if (a.error) throw a.error;
    const b = await supabase.from("ratings").delete().eq("user_id", user.id);
    if (b.error) throw b.error;
  }
  marks.clear();
  ratings.clear();
  pendMarks.clear();
  pendRatings.clear();
  saveLocal();
  emit();
}

/* ---------- Respaldo ---------- */

export function exportBackup() {
  return JSON.stringify({
    app: "tv-tracker",
    v: 1,
    ratings: [...ratings].filter(([, v]) => v.r > 0).map(([id, v]) => ({ imdb: id, r: v.r, t: v.t })),
    items: [...marks].map(([id, v]) => ({ imdb: id, s: v.s, t: v.t })),
  });
}

/** Importa un respaldo (también los del artifact de Claude). Devuelve cuántas series entraron. */
export function importBackup(text) {
  const data = JSON.parse(text);
  if (Array.isArray(data.ratings)) {
    data.ratings.forEach((x) => {
      if (!x || typeof x.imdb !== "number" || typeof x.r !== "number") return;
      const r = Math.round(Math.min(5, Math.max(0, x.r)) * 2) / 2;
      if (mergeRating(x.imdb, r, x.t || Date.now())) pendRatings.add(x.imdb);
    });
  }
  let n = 0;
  (data.items || []).forEach((d) => {
    if (typeof d.imdb !== "number" || !STATUSES.includes(d.s)) return;
    if (mergeMark(d.imdb, d.s, d.t || Date.now())) {
      pendMarks.add(d.imdb);
      n++;
    }
  });
  saveLocal();
  emit();
  flush();
  return n;
}
