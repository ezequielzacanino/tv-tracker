import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** Cliente de Supabase, o null si no hay variables configuradas (modo solo local). */
export const supabase = url && key ? createClient(url, key) : null;
