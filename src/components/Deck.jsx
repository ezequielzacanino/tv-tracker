import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmtN } from "../lib/catalog.js";
import { makePredicate, sortDeck } from "../lib/filters.js";
import { setStatus, statusOf, useStore } from "../lib/store.js";
import { prefetch } from "../lib/tmdb.js";
import Card from "./Card.jsx";
import { LastRated } from "./Stars.jsx";

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Mazo de Descubrir: la tarjeta de arriba, la de atrás, botones y atajos de teclado. */
export default function Deck({ cat, filters, mb }) {
  const v = useStore();
  const [skipped, setSkipped] = useState([]); // ids salteados (van al final del mazo)
  const [history, setHistory] = useState([]); // para deshacer
  const [flying, setFlying] = useState(null);
  const busy = useRef(false);

  const pool = useMemo(() => (cat ? sortDeck(cat.series.filter(makePredicate(cat, filters)), filters) : []), [cat, filters]);
  const rankOf = useMemo(() => new Map(pool.map((s, i) => [s.id, i + 1])), [pool]);
  const deck = useMemo(() => {
    const sk = new Set(skipped);
    const fresh = pool.filter((s) => !statusOf(s.id) && !sk.has(s.id));
    const later = skipped.map((id) => cat?.byId.get(id)).filter((s) => s && rankOf.has(s.id) && !statusOf(s.id));
    return fresh.concat(later);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, skipped, v, cat, rankOf]);
  const top = deck[0];
  const next = deck[1];

  useEffect(() => {
    deck.slice(0, 4).forEach((s) => prefetch(s.tt));
  }, [deck]);

  const decide = useCallback(
    (d) => {
      if (!top || busy.current) return;
      busy.current = true;
      const apply = () => {
        setHistory((h) => [...h.slice(-199), { id: top.id, prev: statusOf(top.id), skip: d === "skip" }]);
        if (d === "skip") setSkipped((l) => [...l.filter((x) => x !== top.id), top.id]);
        else setStatus(top.id, d);
        setFlying(null);
        busy.current = false;
      };
      if (reducedMotion()) return apply();
      setFlying({ id: top.id, d });
      setTimeout(apply, 300);
    },
    [top]
  );

  const undo = useCallback(() => {
    const last = history[history.length - 1];
    if (busy.current || !last) return;
    if (last.skip) setSkipped((l) => l.filter((x) => x !== last.id));
    else setStatus(last.id, last.prev);
    setHistory(history.slice(0, -1));
  }, [history]);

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
    <div>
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
            {next && <Card key={next.id} s={next} cat={cat} rank={rankOf.get(next.id) ?? 0} back />}
            <Card
              key={top.id}
              s={top}
              cat={cat}
              rank={rankOf.get(top.id) ?? 0}
              fly={flying?.id === top.id ? flying.d : null}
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
        <button className="rb sm" disabled={!history.length} onClick={undo} aria-label="Deshacer (Z)" title="Deshacer (Z)">
          <i className="ti ti-arrow-back-up" />
        </button>
        <button className="rb c-seen" disabled={!top} onClick={() => decide("seen")} aria-label="Ya la vi (←)" title="Ya la vi (←)">
          <i className="ti ti-eye-check" />
        </button>
        <button className="rb c-no" disabled={!top} onClick={() => decide("no")} aria-label="No me interesa (↓)" title="No me interesa (↓)">
          <i className="ti ti-x" />
        </button>
        <button className="rb c-want" disabled={!top} onClick={() => decide("want")} aria-label="La quiero ver (→)" title="La quiero ver (→)">
          <i className="ti ti-bookmark" />
        </button>
        <button className="rb sm" disabled={!top} onClick={() => decide("skip")} aria-label="Saltar (↑)" title="Saltar (↑)">
          <i className="ti ti-player-skip-forward" />
        </button>
      </div>
      <div className="acts-l" aria-hidden="true">
        <span>Deshacer</span>
        <span>
          Ya la vi<b className="k">←</b>
        </span>
        <span>
          No me interesa<b className="k">↓</b>
        </span>
        <span>
          La quiero ver<b className="k">→</b>
        </span>
        <span>Saltar</span>
      </div>
      <LastRated cat={cat} history={history} />
      {cat && (
        <p className="pos num">
          {fmtN(deck.length)} por decidir · {fmtN(classified)} de {fmtN(pool.length)} ya clasificadas
        </p>
      )}
    </div>
  );
}
