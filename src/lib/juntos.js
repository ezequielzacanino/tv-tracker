// Listas conjuntas: dos personas se vinculan con un código de 8 caracteres y cada una
// puede leer las marcas y puntajes de la otra (lo permiten las políticas RLS mientras
// compartan un vínculo). Crear, unirse y salir pasa por funciones RPC de Postgres.

import { useSyncExternalStore } from "react";
import { supabase } from "./supabase.js";
import { fetchAll, getUser, onUserChange } from "./store.js";

const J = {
  loading: false,
  loaded: false,
  err: null,
  /** [{ code, partner: {id, name} | null }] */
  rooms: [],
  /** id de la otra persona → { seen, want, no, nope, r, at } */
  partners: new Map(),
};
let v = 0;
const ls = new Set();
const emit = () => {
  v++;
  ls.forEach((f) => f());
};
export const useJuntos = () => useSyncExternalStore((f) => (ls.add(f), () => ls.delete(f)), () => v);
export const juntos = J;

export const fmtCode = (c) => c.slice(0, 4) + "-" + c.slice(4);
const normCode = (c) => (c || "").toUpperCase().replace(/[^0-9A-Z]/g, "");

onUserChange(() => {
  J.loaded = false;
  J.rooms = [];
  J.partners.clear();
  emit();
});

/** Carga los vínculos propios y los nombres de las otras personas. */
export async function loadRooms() {
  const me = getUser();
  if (!me || J.loading) return;
  J.loading = true;
  J.err = null;
  emit();
  try {
    const { data: mine, error } = await supabase.from("room_members").select("code").eq("user_id", me.id);
    if (error) throw error;
    const codes = mine.map((r) => r.code);
    let others = [];
    if (codes.length) {
      const q = await supabase.from("room_members").select("code,user_id").in("code", codes).neq("user_id", me.id);
      if (q.error) throw q.error;
      others = q.data;
    }
    const ids = [...new Set(others.map((o) => o.user_id))];
    const names = new Map();
    if (ids.length) {
      const p = await supabase.from("profiles").select("id,name").in("id", ids);
      if (!p.error) p.data.forEach((x) => names.set(x.id, x.name));
    }
    J.rooms = codes.map((code) => {
      const o = others.find((x) => x.code === code);
      return { code, partner: o ? { id: o.user_id, name: names.get(o.user_id) || "" } : null };
    });
    J.loaded = true;
  } catch (e) {
    console.error(e);
    J.err = "No se pudieron cargar tus vínculos. Recargá la página para reintentar.";
  } finally {
    J.loading = false;
    emit();
  }
}

/** Trae las marcas y puntajes de la otra persona de un vínculo. */
export async function loadPartner(id, force = false) {
  const cur = J.partners.get(id);
  if (cur && !force && (cur.loading || Date.now() - cur.at < 60_000)) return;
  J.partners.set(id, { ...(cur || { seen: new Set(), want: new Set(), no: new Set(), nope: new Set(), r: new Map() }), loading: true, at: Date.now() });
  emit();
  try {
    const [m, r] = await Promise.all([
      fetchAll("marks", "imdb_id,status", id),
      fetchAll("ratings", "imdb_id,rating", id),
    ]);
    const P = { seen: new Set(), want: new Set(), no: new Set(), nope: new Set(), r: new Map(), loading: false, at: Date.now() };
    m.forEach((x) => P[x.status]?.add(x.imdb_id));
    r.forEach((x) => Number(x.rating) > 0 && P.r.set(x.imdb_id, Number(x.rating)));
    J.partners.set(id, P);
  } catch (e) {
    console.error(e);
    J.partners.set(id, { ...J.partners.get(id), loading: false, err: true });
  }
  emit();
}

const MESSAGES = {
  not_found: "No encontramos ese código. Revisalo o pedí uno nuevo.",
  already_member: "Ya estás en ese vínculo.",
  room_full: "Ese código ya lo usaron dos personas.",
  too_many: "Llegaste al máximo de vínculos. Desvinculate de alguno para sumar otro.",
};
const friendly = (e) => {
  const k = Object.keys(MESSAGES).find((m) => String(e?.message || "").includes(m));
  return k ? MESSAGES[k] : "No se pudo guardar. Revisá tu conexión y probá de nuevo.";
};

export async function createRoom() {
  const { data, error } = await supabase.rpc("create_room");
  if (error) throw friendly(error);
  await loadRooms();
  return data;
}

export async function joinRoom(raw) {
  const code = normCode(raw);
  if (code.length !== 8) throw "El código tiene 8 letras o números.";
  if (J.rooms.some((r) => r.code === code)) throw MESSAGES.already_member;
  const { error } = await supabase.rpc("join_room", { p_code: code });
  if (error) throw friendly(error);
  await loadRooms();
}

export async function leaveRoom(code) {
  const { error } = await supabase.rpc("leave_room", { p_code: code });
  if (error) throw friendly(error);
  await loadRooms();
}

/** Nombre visible propio (tabla profiles). */
export async function getMyName() {
  const me = getUser();
  if (!me) return "";
  const { data } = await supabase.from("profiles").select("name").eq("id", me.id).maybeSingle();
  return data?.name || "";
}

export async function setMyName(name) {
  const me = getUser();
  const { error } = await supabase.from("profiles").upsert({ id: me.id, name: name.trim().slice(0, 40) });
  if (error) throw error;
}
