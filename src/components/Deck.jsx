import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmtN } from "../lib/catalog.js";
import { makePredicate, sortDeck } from "../lib/filters.js";
import { recommend } from "../lib/recommend.js";
import { setStatus, statusOf, useStore } from "../lib/store.js";
import { prefetch } from "../lib/tmdb.js";
import Card from "./Card.jsx";
import { myProfileData, useSimilar } from "./Recs.jsx";
import { LastRated } from "./Stars.jsx";
import "./deck-recs.css";

/** Cada cuántas tarjetas aparece una de "Para vos". */
const EVERY = 5;

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Mazo de Descubrir: la tarjeta de arriba, la de atrás, botones y atajos de teclado. */
export default function Deck({ cat, filters, mb }) {
  const v = useStore();
  const [skipped, setSkipped] = useState([]); // ids salteados (van al final del mazo)
  // Historial para deshacer. Vive en un ref para que dos "deshacer" seguidos no lean
  // una versión vieja; el estado solo sirve para re-renderizar (habilitar el botón).
  const history = useRef([]);
  const [, setHistLen] = useState(0);
  const [flying, setFlying] = useState(null);
  const [fx, setFx] = useState(null); // { d, k }: estela y destello del botón
  const [back, setBack] = useState(null); // { id, d, k }: tarjeta que vuelve al deshacer
  const pending = useRef(null); // decisión animándose: { timer, apply }

  const pool = useMemo(() => (cat ? sortDeck(cat.series.filter(makePredicate(cat, filters)), filters) : []), [cat, filters]);
  const rankOf = useMemo(() => new Map(pool.map((s, i) => [s.id, i + 1])), [pool]);
  const deck = useMemo(() => {
    const sk = new Set(skipped);
    const fresh = pool.filter((s) => !statusOf(s.id) && !sk.has(s.id));
    const later = skipped.map((id) => cat?.byId.get(id)).filter((s) => s && rankOf.has(s.id) && !statusOf(s.id));
    return fresh.concat(later);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, skipped, v, cat, rankOf]);

  // Recomendaciones intercaladas: una de "Para vos" cada EVERY tarjetas.
  const recsOn = filters.recs !== false;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const P = useMemo(() => myProfileData(), [v]);
  const similar = useSimilar(recsOn ? cat : null, P);
  const R = useMemo(() => (cat && recsOn ? recommend(cat, P, similar) : null), [cat, P, similar, recsOn]);
  const count = useRef(0); // decisiones desde la última recomendada
  const [, setCountV] = useState(0);
  const setCount = (n) => {
    count.current = n;
    setCountV(n);
  };
  const [shown, setShown] = useState(() => new Set()); // recomendadas ya decididas o salteadas
  // La recomendada elegida queda fija hasta que se decide o se saltea. Si no, cada
  // puntaje (o marca) recalcula Para vos, cambia la elegida y la tarjeta de arriba
  // se reemplaza por otra sin que la hayas tocado.
  const picked = useRef(null);
  const upcoming = useMemo(() => {
    if (!R) return (picked.current = null);
    const sk = new Set(skipped);
    const ok = (o) => !statusOf(o.s.id) && !shown.has(o.s.id) && !sk.has(o.s.id);
    if (picked.current && ok(picked.current)) return picked.current;
    // Preferir una que pase los filtros del mazo; si no hay, cualquiera.
    picked.current = R.items.find((o) => ok(o) && rankOf.has(o.s.id)) ?? R.items.find(ok) ?? null;
    return picked.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [R, shown, skipped, rankOf, v]);
  const cards = useMemo(() => {
    if (!upcoming) return deck;
    const rest = deck.filter((s) => s.id !== upcoming.s.id);
    const at = Math.max(0, Math.min(rest.length, EVERY - 1 - count.current));
    return [...rest.slice(0, at), upcoming.s, ...rest.slice(at)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck, upcoming, count.current]);
  const recOf = (s) => (upcoming && s?.id === upcoming.s.id ? upcoming : null);

  const top = cards[0];
  const next = cards[1];

  useEffect(() => {
    cards.slice(0, 4).forEach((s) => prefetch(s.tt));
  }, [cards]);

  const pushHistory = (entry) => {
    history.current = [...history.current.slice(-199), entry];
    setHistLen(history.current.length);
  };

  const decide = useCallback(
    (d) => {
      if (!top) return;
      // Si la anterior todavía se está animando, se aplica ya para no perderla.
      if (pending.current) {
        clearTimeout(pending.current.timer);
        pending.current.apply();
      }
      const id = top.id;
      // El estado previo se lee ahora, antes de cambiarlo (no dentro de un updater de
      // React, que puede correr después y guardar el estado nuevo).
      const isRec = upcoming?.s.id === id;
      const entry = { id, d, prev: statusOf(id), skip: d === "skip", isRec, rec: isRec ? upcoming : null, prevCount: count.current };
      const apply = () => {
        pending.current = null;
        pushHistory(entry);
        if (isRec) {
          setShown((sh) => new Set(sh).add(id));
          setCount(0);
        } else setCount(count.current + 1);
        if (d === "skip") setSkipped((l) => [...l.filter((x) => x !== id), id]);
        else setStatus(id, d);
        setFlying(null);
      };
      setFx({ d, k: Date.now() });
      if (reducedMotion()) return apply();
      setFlying({ id, d });
      setBack(null);
      pending.current = { timer: setTimeout(apply, 300), apply, id, d };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [top, upcoming]
  );

  const undo = useCallback(() => {
    // Deshacer mientras la tarjeta vuela: se cancela la decisión y vuelve sola.
    if (pending.current) {
      const { timer, id, d } = pending.current;
      clearTimeout(timer);
      pending.current = null;
      setFlying(null);
      setBack({ id, d, k: Date.now() });
      setFx({ d: "undo", k: Date.now() });
      return;
    }
    const last = history.current[history.current.length - 1];
    if (!last) return;
    history.current = history.current.slice(0, -1);
    setHistLen(history.current.length);
    if (last.skip) setSkipped((l) => l.filter((x) => x !== last.id));
    else setStatus(last.id, last.prev);
    setCount(last.prevCount);
    // La recomendada deshecha vuelve a ser la elegida (si no, quedaría otra arriba).
    if (last.isRec) picked.current = last.rec;
    if (last.isRec)
      setShown((sh) => {
        const n = new Set(sh);
        n.delete(last.id);
        return n;
      });
    setBack({ id: last.id, d: last.d, k: Date.now() });
    setFx({ d: "undo", k: Date.now() });
  }, []);

  useEffect(() => () => pending.current && clearTimeout(pending.current.timer), []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest("input,select,textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
      const fn = {
        ArrowLeft: () => decide("seen"),
        ArrowRight: () => decide("want"),
        ArrowDown: () => decide("no"),
        ArrowUp: () => decide("skip"),
        z: undo,
        Z: undo,
        Backspace: undo,
      }[e.key];
      if (fn) {
        e.preventDefault();
        fn();
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [decide, undo]);

  const classified = pool.length - pool.filter((s) => !statusOf(s.id)).length;

  return (
    <div className="deck-col">
      <div className="deck">
        {!cat ? (
          <div className="skel">
            <i style={{ width: "40%" }} />
            <i style={{ width: "80%", height: 28 }} />
            <i style={{ width: "60%" }} />
            <i style={{ width: "70%" }} />
            <p className="num">Cargando catálogo… {mb.toFixed(1)} MB</p>
          </div>
        ) : top ? (
          <>
            {fx && fx.d !== "undo" && (
              <div key={fx.k} className={"trail t-" + fx.d} aria-hidden="true" onAnimationEnd={() => setFx(null)} />
            )}
            {next && <Card key={next.id} s={next} cat={cat} rank={rankOf.get(next.id) ?? 0} rec={recOf(next)} back />}
            <Card
              key={top.id}
              s={top}
              cat={cat}
              rank={rankOf.get(top.id) ?? 0}
              rec={recOf(top)}
              fly={flying?.id === top.id ? flying.d : null}
              enter={back?.id === top.id ? back : null}
              onDecide={decide}
            />
          </>
        ) : (
          <div className="empty">
            <p className="t">No quedan series en este mazo</p>
            <p className="x">Aflojá algún filtro para seguir: votos mínimos, géneros o años.</p>
          </div>
        )}
      </div>
      <div className="acts">
        <button key={"u" + (fx?.d === "undo" ? fx.k : "")} className={"rb sm c-undo" + (fx?.d === "undo" ? " flash" : "")} disabled={!history.current.length && !flying} onClick={undo} aria-label="Deshacer (Z)" title="Deshacer (Z)">
          <i className="ti ti-arrow-back-up" />
        </button>
        <button key={"seen" + (fx?.d === "seen" ? fx.k : "")} className={"rb c-seen" + (fx?.d === "seen" ? " flash" : "")} disabled={!top} onClick={() => decide("seen")} aria-label="Ya la vi (←)" title="Ya la vi (←)">
          <i className="ti ti-eye-check" />
        </button>
        <button key={"no" + (fx?.d === "no" ? fx.k : "")} className={"rb c-no" + (fx?.d === "no" ? " flash" : "")} disabled={!top} onClick={() => decide("no")} aria-label="No la vi (↓)" title="No la vi (↓)">
          <i className="ti ti-eye-off" />
        </button>
        <button key={"want" + (fx?.d === "want" ? fx.k : "")} className={"rb c-want" + (fx?.d === "want" ? " flash" : "")} disabled={!top} onClick={() => decide("want")} aria-label="La quiero ver (→)" title="La quiero ver (→)">
          <i className="ti ti-bookmark" />
        </button>
        <button key={"skip" + (fx?.d === "skip" ? fx.k : "")} className={"rb sm c-skip" + (fx?.d === "skip" ? " flash" : "")} disabled={!top} onClick={() => decide("skip")} aria-label="Saltar (↑)" title="Saltar (↑)">
          <i className="ti ti-player-skip-forward" />
        </button>
      </div>
      <div className="acts-l" aria-hidden="true">
        <span>Deshacer</span>
        <span>
          Ya la vi<b className="k">←</b>
        </span>
        <span>
          No la vi<b className="k">↓</b>
        </span>
        <span>
          La quiero ver<b className="k">→</b>
        </span>
        <span>Saltar</span>
      </div>
      {/* Espacio fijo debajo de los botones: el puntaje (o "No me interesa") de la
          última, y si no hay nada que preguntar, cuántas quedan. Así el mazo no salta. */}
      <div className="deck-foot">
        <LastRated cat={cat} history={history.current} />
        {cat && (
          <p className="pos num">
            {fmtN(deck.length)} por decidir · {fmtN(classified)} de {fmtN(pool.length)} ya clasificadas
          </p>
        )}
      </div>
    </div>
  );
}
