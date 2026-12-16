import { useMemo, useState } from "react";
import { fmtN, genreName, imdbUrl, norm, years } from "../lib/catalog.js";
import { allMarks, fmtRating, ratingOf, ratingSummary, useStore } from "../lib/store.js";
import Stars from "./Stars.jsx";
import StatusButtons from "./StatusButtons.jsx";
import Thumb from "./Thumb.jsx";

export const LISTS = {
  vistas: { status: "seen", title: "Vistas", hue: "teal", icon: "ti-eye-check", empty: "Deslizá a la izquierda las series que ya viste" },
  "para-ver": { status: "want", title: "Para ver", hue: "azul", icon: "ti-bookmark", empty: "Deslizá a la derecha las series que querés ver" },
  "no-vistas": { status: "no", title: "No vistas", icon: "ti-eye-off", empty: "Deslizá hacia abajo las series que no viste" },
  descartadas: { status: "nope", title: "No me interesan", hue: "rojo", icon: "ti-thumb-down", empty: "Después de deslizar hacia abajo, tocá «No me interesa» para mandarla acá" },
};

const PAGE = 150;

const ORDERS = {
  imdb: { label: "Score IMDb", note: "por score IMDb" },
  mine: { label: "Mi puntaje", note: "por tu puntaje", seenOnly: true },
  recent: { label: "Agregadas hace poco", note: "de la última agregada a la primera" },
  alpha: { label: "A-Z", note: "alfabéticamente" },
};
const K_ORDER = "tvt.listOrder.v1";
const coll = new Intl.Collator("es", { sensitivity: "base", numeric: true });

function savedOrder(list, seen) {
  try {
    const o = JSON.parse(localStorage.getItem(K_ORDER) || "{}")[list];
    if (ORDERS[o] && (seen || !ORDERS[o].seenOnly)) return o;
  } catch {
    /* sin localStorage */
  }
  return "imdb";
}

function saveOrder(list, o) {
  try {
    const all = JSON.parse(localStorage.getItem(K_ORDER) || "{}");
    all[list] = o;
    localStorage.setItem(K_ORDER, JSON.stringify(all));
  } catch {
    /* sin localStorage */
  }
}

/** Tabla de una lista (vistas, para ver o no vistas). */
export default function ListView({ cat, list }) {
  const v = useStore();
  const cfg = LISTS[list];
  const seen = cfg.status === "seen";
  const [order, setOrderState] = useState(() => savedOrder(list, seen));
  const setOrder = (o) => {
    setOrderState(o);
    saveOrder(list, o);
  };
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [copied, setCopied] = useState(null);

  const [all, added] = useMemo(() => {
    const t = new Map(allMarks().filter(([, s]) => s === cfg.status).map(([id, , ms]) => [id, ms]));
    return [cat.series.filter((s) => t.has(s.id)), t];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cat, v, cfg.status]);

  const shown = useMemo(() => {
    const nq = norm(q.trim());
    const r = nq ? all.filter((s) => norm(s.title).includes(nq) || norm(s.orig).includes(nq)) : all;
    if (order === "mine") return [...r].sort((a, b) => (ratingOf(b.id) ?? -1) - (ratingOf(a.id) ?? -1));
    if (order === "recent") return [...r].sort((a, b) => (added.get(b.id) ?? 0) - (added.get(a.id) ?? 0));
    if (order === "alpha") return [...r].sort((a, b) => coll.compare(a.title, b.title) || (a.year ?? 0) - (b.year ?? 0));
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, added, q, order, v]);

  const copy = async () => {
    const text =
      cfg.title +
      "\n" +
      shown
        .map((s) => `${s.title} (${years(s)}) · ${s.rating.toFixed(1)}${ratingOf(s.id) ? " · mi puntaje " + fmtRating(ratingOf(s.id)) : ""}`)
        .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied("Copiada");
    } catch {
      setCopied("No se pudo copiar");
    }
    setTimeout(() => setCopied(null), 1800);
  };

  const avg = all.length ? (all.reduce((a, s) => a + s.rating, 0) / all.length).toFixed(2) : "";

  return (
    <section>
      <div className="lv-head">
        <div>
          <h2>{cfg.title}</h2>
          {all.length > 0 && (
            <p>
              {fmtN(all.length)} {all.length === 1 ? "serie" : "series"} · score medio {avg}
              {seen ? ratingSummary() : ""} · ordenadas {ORDERS[order].note}
            </p>
          )}
        </div>
        {all.length > 0 && (
          <div className="lv-tools">
            <select className="inp" value={order} aria-label="Ordenar" onChange={(e) => setOrder(e.target.value)}>
              {Object.entries(ORDERS)
                .filter(([, o]) => seen || !o.seenOnly)
                .map(([k, o]) => (
                  <option key={k} value={k}>
                    {o.label}
                  </option>
                ))}
            </select>
            <input
              className="inp"
              type="search"
              placeholder="Filtrar por título"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setLimit(PAGE);
              }}
            />
            <button className="btn" onClick={copy}>
              <i className={"ti " + (copied ? "ti-check" : "ti-copy")} />
              {copied ?? "Copiar lista"}
            </button>
          </div>
        )}
      </div>
      {all.length ? (
        <>
          <table>
            <thead>
              <tr>
                <th>Serie</th>
                <th className="hide-s">Género</th>
                <th className="n">Score</th>
                <th className="n hide-s">Votos</th>
                <th className="n">
                  <span className="hide-s">Mover</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, limit).map((s) => (
                <tr key={s.id}>
                  <td>
                    <div className="row-t">
                      <Thumb tt={s.tt} title={s.title} />
                      <div>
                        <a className="t" href={imdbUrl(s)} target="_blank" rel="noopener">
                          {s.title}
                        </a>
                        <small className="num">
                          {years(s)}
                          {s.mini ? " · miniserie" : ""}
                        </small>
                        {seen && <Stars id={s.id} title={s.title} />}
                      </div>
                    </div>
                  </td>
                  <td className="hide-s">{s.g.map((g) => genreName(cat, g)).join(", ")}</td>
                  <td className="n">{s.rating.toFixed(1)}</td>
                  <td className="n hide-s">{fmtN(s.votes)}</td>
                  <td className="ac">
                    <StatusButtons id={s.id} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length > limit && (
            <p className="more">
              <button className="btn" onClick={() => setLimit(limit + PAGE)}>
                Mostrar {fmtN(Math.min(PAGE, shown.length - limit))} más
              </button>
            </p>
          )}
        </>
      ) : (
        <div className="lempty">
          <p>
            <b>Lista vacía</b>
          </p>
          <p className="x">{cfg.empty} en Descubrir.</p>
        </div>
      )}
    </section>
  );
}
