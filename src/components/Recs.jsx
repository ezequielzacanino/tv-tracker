import { useEffect, useMemo, useState } from "react";
import { fmtN, genreHue, genreName, imdbUrl, years } from "../lib/catalog.js";
import { matchTmdb, recommend } from "../lib/recommend.js";
import { allMarks, allRatings, fmtRating, useStore } from "../lib/store.js";
import { tmdbSimilar } from "../lib/tmdb.js";
import StatusButtons from "./StatusButtons.jsx";
import Thumb from "./Thumb.jsx";

/** Mis marcas y puntajes con la forma que usa el recomendador. */
export function myProfileData() {
  const P = { seen: new Set(), want: new Set(), no: new Set(), nope: new Set(), r: allRatings() };
  allMarks().forEach(([id, s]) => P[s]?.add(id));
  return P;
}

/**
 * Series que TMDB recomienda a partir de las que más te gustaron (4 estrellas o más),
 * cruzadas con el catálogo: Map<id, {from, n}>.
 */
export function useSimilar(cat, P) {
  const seeds = useMemo(() => {
    const out = [];
    if (!cat) return out;
    P.seen.forEach((id) => {
      const r = P.r.get(id);
      const s = cat.byId.get(id);
      if (s && r >= 4) out.push({ s, r });
    });
    return out
      .sort((a, b) => b.r - a.r || b.s.votes - a.s.votes)
      .slice(0, 8)
      .map((x) => x.s);
  }, [cat, P]);
  const key = seeds.map((s) => s.id).join(",");
  const [sim, setSim] = useState(null);
  useEffect(() => {
    if (!cat || !seeds.length) return setSim(null);
    let alive = true;
    Promise.all(seeds.map((s) => tmdbSimilar(s.tt).then((l) => [s, l]))).then((res) => {
      if (!alive) return;
      const m = new Map();
      res.forEach(([from, list]) =>
        (list || []).forEach((x) => {
          const s = matchTmdb(cat, x);
          if (!s) return;
          const cur = m.get(s.id);
          if (cur) cur.n++;
          else m.set(s.id, { from, n: 1 });
        })
      );
      setSim(m.size ? m : null);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cat, key]);
  return sim;
}

export function Genres({ cat, s }) {
  return (
    <div className="gen">
      {s.g
        .filter((g) => cat.genres[g] !== "Short")
        .map((g) => (
          <span key={g} className={"bdg h-" + genreHue(cat, g)}>
            {genreName(cat, g)}
          </span>
        ))}
    </div>
  );
}

/** Fila de serie con miniatura, usada en Para vos y Juntos. */
export function SeriesRow({ s, children }) {
  return (
    <li className="rec">
      <Thumb tt={s.tt} title={s.title} />
      <div className="rec-b">
        <a className="t" href={imdbUrl(s)} target="_blank" rel="noopener">
          {s.title}
        </a>
        <small className="num">
          {years(s)}
          {s.mini ? " · miniserie" : ""} · IMDb {s.rating.toFixed(1)}
        </small>
        {children}
      </div>
    </li>
  );
}

export function Why({ cat, o }) {
  if (o.sim)
    return (
      <>
        Parecida a <b>{o.sim.title}</b>, que te gustó
      </>
    );
  if (o.b?.u)
    return (
      <>
        Porque viste <b>{o.b.s.title}</b>
      </>
    );
  if (o.b)
    return (
      <>
        Porque te gustó <b>{o.b.s.title}</b>
        {o.b.r ? ` (${fmtRating(o.b.r)} ★)` : ""}
      </>
    );
  if (o.gs.length)
    return (
      <>
        Por tu gusto por <b>{o.gs.map((g) => genreName(cat, g)).join(" y ").toLowerCase()}</b>
      </>
    );
  return "Bien puntuada en géneros que te interesan";
}

export default function Recs({ cat }) {
  const v = useStore();
  const [n, setN] = useState(30);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const P = useMemo(() => myProfileData(), [v]);
  const similar = useSimilar(cat, P);
  const R = useMemo(() => recommend(cat, P, similar), [cat, P, similar]);
  return (
    <section>
      <div className="lv-head">
        <div>
          <h2>Para vos</h2>
          <p>
            Según tus puntajes, y los géneros, idiomas y países de lo que viste, querés ver y no te interesa · {fmtN(R.n)} series marcadas, {fmtN(R.nr)} puntuadas
          </p>
        </div>
      </div>
      {R.items.length ? (
        <>
          <ul className="recs">
            {R.items.slice(0, n).map((o) => (
              <SeriesRow key={o.s.id} s={o.s}>
                <p className="why">
                  <Why cat={cat} o={o} />
                </p>
                <Genres cat={cat} s={o.s} />
                <div className="foot">
                  <span className="aff">
                    <b>{o.match}%</b> afinidad
                  </span>
                  <StatusButtons id={o.s.id} />
                </div>
              </SeriesRow>
            ))}
          </ul>
          {R.items.length > n && (
            <p className="more">
              <button className="btn" onClick={() => setN(n + 30)}>
                Mostrar {fmtN(Math.min(30, R.items.length - n))} más
              </button>
            </p>
          )}
        </>
      ) : (
        <div className="lempty">
          <p>
            <b>Todavía no hay con qué recomendar</b>
          </p>
          <p className="x">Marcá series como vistas en Descubrir y puntualas con estrellas en Vistas. Cuantas más puntúes, mejor afina.</p>
        </div>
      )}
    </section>
  );
}
