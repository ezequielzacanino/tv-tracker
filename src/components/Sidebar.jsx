import { useMemo, useState } from "react";
import { countryName, fmtN, GENRE_ES, langName, norm, years } from "../lib/catalog.js";
import { activeFilterCount, DEFAULT_FILTERS } from "../lib/filters.js";
import { useStore } from "../lib/store.js";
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

/** Opciones de idioma o país ordenadas por cuántas series tienen: [[código, n]]. */
function useCounts(cat, pick) {
  return useMemo(() => {
    const c = new Map();
    cat.series.forEach((s) => pick(s).forEach((k) => k && c.set(k, (c.get(k) || 0) + 1)));
    return [...c].sort((a, b) => b[1] - a[1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cat]);
}

const TOP = 10;

/** Chips de selección múltiple (idiomas o países), con "Ver todos". */
function MultiChips({ id, label, options, selected, nameOf, onChange }) {
  const [all, setAll] = useState(false);
  const sel = new Set(selected);
  const shown = all ? options : options.filter(([k], i) => i < TOP || sel.has(k));
  const toggle = (k) => onChange(sel.has(k) ? selected.filter((x) => x !== k) : [...selected, k]);
  return (
    <div className="fld" role="group" aria-labelledby={id}>
      <label id={id}>
        {label} <span className="hint">· podés elegir varios</span>
      </label>
      <div className="chips">
        {shown.map(([k, n]) => (
          <button key={k} className={"chip" + (sel.has(k) ? " inc" : "")} aria-pressed={sel.has(k)} onClick={() => toggle(k)} title={`${fmtN(n)} series`}>
            {nameOf(k)}
          </button>
        ))}
        {options.length > TOP && (
          <button className="chip more" onClick={() => setAll(!all)}>
            {all ? "Ver menos" : `Ver todos (${options.length})`}
          </button>
        )}
      </div>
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
  const langOpts = useCounts(cat, (s) => [s.lang]);
  const ctryOpts = useCounts(cat, (s) => s.ctry || []);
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
      {cat.hasMeta && (
        <>
          <MultiChips id="f-lang" label="Idioma original" options={langOpts} selected={f.langs || []} nameOf={langName} onChange={(v) => set("langs", v)} />
          <MultiChips id="f-ctry" label="País" options={ctryOpts} selected={f.countries || []} nameOf={countryName} onChange={(v) => set("countries", v)} />
        </>
      )}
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
      <label className="fld rec-tg">
        <input type="checkbox" checked={f.recs !== false} onChange={(e) => set("recs", e.target.checked)} />
        <span>
          Incluir recomendaciones <span className="hint">· cada 5 tarjetas, una de Para vos</span>
        </span>
      </label>
      <div className="fld">
        <label htmlFor="f-sort">Orden</label>
        <select id="f-sort" className="inp" value={f.sort} onChange={(e) => set("sort", e.target.value)}>
          <option value="votes">Más votadas</option>
          <option value="score">Score IMDb</option>
          <option value="recent">Más recientes</option>
        </select>
      </div>
    </div>
  );
}

export default function Sidebar({ cat, f, setF }) {
  const [y, m, d] = cat?.updated.split("-") ?? [];
  return (
    <aside className="side">
      <Search cat={cat} />
      {cat && <Filters cat={cat} f={f} setF={setF} />}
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

