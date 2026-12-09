import { useRef, useState } from "react";
import { fmtRating, ratingOf, setRating, setStatus, statusOf, useStore } from "../lib/store.js";

const STAR = "M12 2.6l2.85 6.03 6.6.8-4.87 4.57 1.27 6.55L12 17.3l-5.85 3.25 1.27-6.55L2.55 9.43l6.6-.8z";

/** Puntaje de 0,5 a 5 estrellas, de media en media. Tocar la misma lo borra. */
export default function Stars({ id, title, lg }) {
  useStore();
  const value = ratingOf(id) ?? 0;
  const [hover, setHover] = useState(null);
  const drag = useRef(null);
  const shown = hover ?? value;

  const fromPointer = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.min(Math.max(e.clientX - r.left, 0), r.width - 0.01);
    return Math.max(0.5, Math.ceil((x / r.width) * 10) / 2);
  };
  const onKey = (e) => {
    const m = {
      ArrowRight: Math.min(5, value + 0.5),
      ArrowUp: Math.min(5, value + 0.5),
      ArrowLeft: Math.max(0, value - 0.5),
      ArrowDown: Math.max(0, value - 0.5),
      Home: 0,
      End: 5,
      Delete: 0,
      Backspace: 0,
      0: 0,
      1: 1,
      2: 2,
      3: 3,
      4: 4,
      5: 5,
    }[e.key];
    if (m !== undefined) {
      e.preventDefault();
      e.stopPropagation();
      setRating(id, m);
    }
  };
  const txt = value ? fmtRating(value) + " de 5 estrellas" : "Sin puntaje";

  return (
    <span className={"stars-w" + (lg ? " lg" : "")}>
      <span
        className="stars"
        role="slider"
        tabIndex={0}
        aria-label={"Tu puntaje para " + title}
        aria-valuemin={0}
        aria-valuemax={5}
        aria-valuenow={value}
        aria-valuetext={txt}
        title={value ? txt + " · tocá la misma para borrar" : "Tocá o deslizá para puntuar de media en media estrella"}
        // Se puede tocar una estrella o deslizar el dedo (o el mouse apretado) sobre
        // ellas: el puntaje sigue al dedo y se guarda al soltar.
        onPointerDown={(e) => {
          if (e.button > 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, moved: false };
          setHover(fromPointer(e));
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d) {
            if (Math.abs(e.clientX - d.x) > 4) d.moved = true;
            setHover(fromPointer(e));
          } else if (e.pointerType === "mouse") setHover(fromPointer(e));
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          if (!d) return;
          drag.current = null;
          const r = fromPointer(e);
          // Tocar (sin deslizar) la estrella del puntaje actual lo borra.
          setRating(id, !d.moved && r === value ? 0 : r);
          setHover(null);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setHover(null);
        }}
        onPointerLeave={() => !drag.current && setHover(null)}
        onKeyDown={onKey}
      >
        {[0, 1, 2, 3, 4].map((i) => {
          const fill = Math.max(0, Math.min(1, shown - i));
          return (
            <span key={i} className={"st" + (hover != null ? " hv" : "")}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={STAR} className="o" />
              </svg>
              <span className="fl" style={{ width: fill * 100 + "%" }}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={STAR} />
                </svg>
              </span>
            </span>
          );
        })}
      </span>
      <span className="st-v num" aria-hidden="true">
        {shown ? fmtRating(shown) : ""}
      </span>
    </span>
  );
}

/** Debajo del mazo: "¿Qué tal X?" para puntuar la última que marcaste como vista. */
export function LastRated({ cat, history }) {
  useStore();
  const last = history[history.length - 1];
  if (!cat || !last || last.skip) return null;
  const st = statusOf(last.id);
  const s = cat.byId.get(last.id);
  if (!s) return null;
  // Después de "No la vi": botón para pasarla a "No me interesa" (resta en Para vos).
  if (last.d === "no" && (st === "no" || st === "nope")) {
    const on = st === "nope";
    return (
      <div className="rate-last">
        <p>
          <span className="q">No viste </span>
          <b>{s.title}</b>
        </p>
        <button
          className={"btn nope-b c-nope" + (on ? " on" : "")}
          aria-pressed={on}
          onClick={() => setStatus(s.id, on ? "no" : "nope")}
          title={on ? "Volver a «No la vi»" : "Marcarla como «No me interesa»"}
        >
          <i className={"ti " + (on ? "ti-check" : "ti-thumb-down")} />
          No me interesa
        </button>
      </div>
    );
  }
  if (st !== "seen") return null;
  return (
    <div className="rate-last">
      <p>
        <span className="q">¿Qué tal </span>
        <b>{s.title}</b>
        <span className="q">?</span>
      </p>
      <Stars id={s.id} title={s.title} lg />
    </div>
  );
}

/** Puntaje de solo lectura (el de la otra persona en Juntos). */
export function StaticStars({ r }) {
  return r != null ? <span className="jx-st num">{fmtRating(r)} ★</span> : <span className="jx-st x">sin puntaje</span>;
}
