import { useEffect, useMemo, useRef, useState } from "react";
import { fmtN, GENRE_ES, norm, years } from "../lib/catalog.js";
import { activeFilterCount, DEFAULT_FILTERS } from "../lib/filters.js";
import { getMyName, setMyName } from "../lib/juntos.js";
import {
  clearAll,
  exportBackup,
  getSync,
  getUser,
  importBackup,
  signInWithEmail,
  signOut,
  useStore,
} from "../lib/store.js";
import { supabase } from "../lib/supabase.js";
import StatusButtons from "./StatusButtons.jsx";

/** Buscador en todo el catálogo, para marcar series sin pasar por el mazo. */
function Search({ cat }) {
  useStore();
  const [q, setQ] = useState("");
  const results = useMemo(() => {
    const nq = norm(q.trim());
    if (!cat || nq.length < 2) return null;
    return cat.series
      .filter((s) => norm(s.title).includes(nq) || (s.orig && norm(s.orig).includes(nq)))
      .sort((a, b) => b.votes - a.votes)
      .slice(0, 12);
  }, [cat, q]);
  return (
    <div className="fld">
      <label htmlFor="q">Buscar en todo el catálogo</label>
      <input id="q" className="inp" type="search" placeholder="The Wire" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
      {results && (
        <div className="res">
          {results.length ? (
            results.map((s) => (
              <div key={s.id} className="res-row">
                <div className="tx">
                  {s.title}
                  <small className="num">
                    {years(s)} · {s.rating.toFixed(1)}
                  </small>
                </div>
                <StatusButtons id={s.id} />
              </div>
            ))
          ) : (
            <div className="res-row">
              <div className="tx">
                Sin resultados<small>Probá con el título original</small>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: THIS_YEAR - 1949 }, (_, i) => THIS_YEAR - i);

function Filters({ cat, f, setF }) {
  const set = (k, val) => setF({ ...f, [k]: val });
  const genres = cat.genres.filter((g) => g !== "Short");
  // Un toque incluye, el segundo excluye y el tercero lo saca.
  const cycle = (g) => {
    const next = { ...f.genres };
    if (!next[g]) next[g] = 1;
    else if (next[g] === 1) next[g] = -1;
    else delete next[g];
    set("genres", next);
  };
  const n = activeFilterCount(f);
  return (
    <div className="filters">
      <div className="f-head">
        <p className="lab">Filtros del mazo</p>
        {n > 0 && (
          <button className="btn ter sm" onClick={() => setF({ ...DEFAULT_FILTERS, sort: f.sort })}>
            Restablecer ({n})
          </button>
        )}
      </div>
      <div className="fld">
        <label>
          Géneros <span className="hint">· tocar dos veces para excluir</span>
        </label>
        <div className="chips">
          {genres.map((g) => (
            <button
              key={g}
              className={"chip" + (f.genres[g] === 1 ? " inc" : f.genres[g] === -1 ? " exc" : "")}
              aria-pressed={!!f.genres[g]}
              onClick={() => cycle(g)}
            >
              {f.genres[g] === -1 && <i className="ti ti-minus" />}
              {GENRE_ES[g] ?? g}
            </button>
          ))}
        </div>
      </div>
      <div className="two">
        <div className="fld">
          <label htmlFor="f-yf">Desde</label>
          <select id="f-yf" className="inp" value={f.yFrom} onChange={(e) => set("yFrom", +e.target.value)}>
            <option value={0}>Cualquier año</option>
            {YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <div className="fld">
          <label htmlFor="f-yt">Hasta</label>
          <select id="f-yt" className="inp" value={f.yTo} onChange={(e) => set("yTo", +e.target.value)}>
            <option value={0}>Hoy</option>
            {YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="two">
        <div className="fld">
          <label htmlFor="f-score">Score mínimo</label>
          <select id="f-score" className="inp" value={f.score} onChange={(e) => set("score", +e.target.value)}>
            <option value={0}>Cualquiera</option>
            {[7, 7.5, 8, 8.5, 9].map((x) => (
              <option key={x} value={x}>
                {x.toFixed(1)}
              </option>
            ))}
          </select>
        </div>
        <div className="fld">
          <label htmlFor="f-votes">Votos mínimos</label>
          <select id="f-votes" className="inp" value={f.votes} onChange={(e) => set("votes", +e.target.value)}>
            {[1000, 5000, 10000, 50000, 100000].map((x) => (
              <option key={x} value={x}>
                {fmtN(x)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="two">
        <div className="fld">
          <label htmlFor="f-status">Estado</label>
          <select id="f-status" className="inp" value={f.status} onChange={(e) => set("status", e.target.value)}>
            <option value="all">Todas</option>
            <option value="on">En emisión</option>
            <option value="ended">Terminadas</option>
          </select>
        </div>
        <div className="fld">
          <label htmlFor="f-type">Formato</label>
          <select id="f-type" className="inp" value={f.type} onChange={(e) => set("type", e.target.value)}>
            <option value="all">Todos</option>
            <option value="series">Series</option>
            <option value="mini">Miniseries</option>
          </select>
        </div>
      </div>
      <div className="fld">
        <label htmlFor="f-sort">Orden</label>
        <select id="f-sort" className="inp" value={f.sort} onChange={(e) => set("sort", e.target.value)}>
          <option value="score">Score IMDb</option>
          <option value="votes">Más votadas</option>
          <option value="recent">Más recientes</option>
        </select>
      </div>
    </div>
  );
}

const SYNC_LABEL = {
  local: ["ambar", "Guardado solo en este navegador"],
  syncing: ["azul", "Sincronizando…"],
  synced: ["teal", "Guardado en tu cuenta"],
  error: ["rojo", "Error de sincronización · se reintenta al volver a conectarte"],
};

/** Formulario de ingreso con link mágico por mail. */
function SignIn({ onMsg }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState("idle"); // idle | sending | sent
  const send = async (e) => {
    e.preventDefault();
    setState("sending");
    try {
      await signInWithEmail(email.trim());
      setState("sent");
    } catch (err) {
      setState("idle");
      onMsg("No se pudo enviar el mail: " + (err.message || err));
    }
  };
  if (state === "sent")
    return (
      <p className="x auth-note">
        Te mandamos un link a <b>{email}</b>. Abrilo desde este dispositivo para entrar.
      </p>
    );
  return (
    <form className="auth" onSubmit={send}>
      <label htmlFor="auth-mail" className="x">
        Entrá con tu mail para guardar todo en la nube y usar Juntos.
      </label>
      <div className="inrow">
        <input
          id="auth-mail"
          className="inp"
          type="email"
          required
          placeholder="vos@mail.com"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button className="btn sm" type="submit" disabled={state === "sending"}>
          {state === "sending" ? "Enviando…" : "Entrar"}
        </button>
      </div>
    </form>
  );
}

/** Nombre que ve la otra persona en Juntos. */
function NameField({ onMsg }) {
  const [name, setName] = useState(null);
  useEffect(() => {
    getMyName().then(setName);
  }, []);
  if (name == null) return null;
  return (
    <form
      className="inrow"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await setMyName(name);
          onMsg("Nombre guardado");
        } catch {
          onMsg("No se pudo guardar el nombre");
        }
      }}
    >
      <input className="inp" value={name} maxLength={40} aria-label="Tu nombre" placeholder="Tu nombre" onChange={(e) => setName(e.target.value)} />
      <button className="btn sm" type="submit">
        Guardar
      </button>
    </form>
  );
}

function Account() {
  useStore();
  const user = getUser();
  const [msg, setMsg] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const file = useRef(null);
  const [hue, label] = SYNC_LABEL[getSync()] ?? SYNC_LABEL.local;

  const importFile = async (f) => {
    if (!f) return;
    try {
      setMsg(`Importadas ${fmtN(importBackup(await f.text()))} series`);
    } catch {
      setMsg("Archivo no válido");
    }
  };
  const wipe = async () => {
    if (!confirm) {
      setConfirm(true);
      setTimeout(() => setConfirm(false), 5000);
      return;
    }
    setConfirm(false);
    try {
      await clearAll();
      setMsg("Datos borrados");
    } catch (e) {
      setMsg("No se pudo borrar: " + e.message);
    }
  };

  return (
    <div className="acct">
      <p className="lab">Cuenta y datos</p>
      <p className={"save bdg h-" + hue}>{label}</p>
      {supabase &&
        (user ? (
          <>
            <p className="x auth-note">
              Entraste como <b>{user.email}</b>
            </p>
            <NameField onMsg={setMsg} />
          </>
        ) : (
          <SignIn onMsg={setMsg} />
        ))}
      <div className="inrow wrap">
        <button
          className="btn sm"
          onClick={() => navigator.clipboard.writeText(exportBackup()).then(() => setMsg("Respaldo copiado"), () => setMsg("No se pudo copiar"))}
        >
          <i className="ti ti-copy" />
          Copiar respaldo
        </button>
        <button className="btn sm" onClick={() => file.current?.click()}>
          <i className="ti ti-upload" />
          Importar archivo
        </button>
        <button
          className="btn sm"
          title="Pegar un respaldo copiado (por ejemplo, desde la versión anterior de la app)"
          onClick={async () => {
            try {
              setMsg(`Importadas ${fmtN(importBackup(await navigator.clipboard.readText()))} series`);
            } catch {
              setMsg("No hay un respaldo válido en el portapapeles");
            }
          }}
        >
          <i className="ti ti-clipboard" />
          Pegar respaldo
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            importFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      <div className="inrow wrap">
        {user && (
          <button className="btn ter sm" onClick={() => signOut()}>
            Salir
          </button>
        )}
        <button className={"btn ter sm" + (confirm ? " danger" : "")} onClick={wipe}>
          {confirm ? "Confirmar: borrar todo" : "Borrar mis datos"}
        </button>
      </div>
      {msg && <p className="msg">{msg}</p>}
    </div>
  );
}

export default function Sidebar({ cat, f, setF }) {
  const [y, m, d] = cat?.updated.split("-") ?? [];
  return (
    <aside className="side">
      <Search cat={cat} />
      {cat && <Filters cat={cat} f={f} setF={setF} />}
      <Account />
      {cat && (
        <p className="src">
          Catálogo: IMDb non-commercial datasets, actualizado {d}/{m}/{y}. {fmtN(cat.series.length)} series con ≥1 000 votos.
          <br />
          Pósters y sinopsis:{" "}
          <a href="https://www.themoviedb.org" target="_blank" rel="noopener">
            TMDB
          </a>
          . Este producto usa la API de TMDB pero no está avalado ni certificado por TMDB.
        </p>
      )}
    </aside>
  );
}

