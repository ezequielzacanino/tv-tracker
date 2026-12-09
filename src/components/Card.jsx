import { useLayoutEffect, useRef, useState } from "react";
import { fmtN, genreHue, genreName, GENRE_HUE, imdbUrl, years } from "../lib/catalog.js";
import { knownPoster, posterUrl, useTmdb } from "../lib/tmdb.js";
import { Why } from "./Recs.jsx";

/** Fondo geométrico generado a partir del id (se ve mientras carga el póster o si no hay). */
function CardArt({ s, genres }) {
  const a = GENRE_HUE[genres[s.g[0]]] ?? "teal";
  const b = GENRE_HUE[genres[s.g[1]]] ?? (a === "teal" ? "azul" : "teal");
  let seed = (s.id * 2654435761) >>> 0;
  const rnd = () => {
    seed ^= seed << 13;
    seed >>>= 0;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    seed >>>= 0;
    return seed / 4294967296;
  };
  const COLS = 4;
  const ROWS = 6;
  const cw = 300 / COLS;
  const ch = 450 / ROWS;
  const rects = [`var(--${a})`, `var(--${b}-soft)`, `var(--${a}-soft)`, `var(--${b})`, "var(--ink)"].map((fill, i) => {
    const w = 1 + Math.floor(rnd() * 2);
    const h = 1 + Math.floor(rnd() * 3);
    const x = Math.floor(rnd() * (COLS - w + 1));
    const y = Math.floor(rnd() * (ROWS - h + 1));
    if (i === 4 && rnd() < 0.5) return null;
    return <rect key={i} x={x * cw} y={y * ch} width={w * cw} height={h * ch} rx="10" style={{ fill }} />;
  });
  return (
    <svg className="art-bg" viewBox="0 0 300 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="300" height="450" style={{ fill: `var(--${a}-soft)` }} />
      {rects}
    </svg>
  );
}

const FLY = {
  seen: "translate(-130vw,60px) rotate(-22deg)",
  want: "translate(130vw,60px) rotate(22deg)",
  no: "translate(0,120vh)",
  skip: "translate(0,-120vh)",
};

/**
 * Tarjeta del mazo. Se arrastra: izquierda = ya la vi, derecha = la quiero ver,
 * abajo = no me interesa.
 */
export default function Card({ s, cat, rank, rec, back, fly, enter, onDecide }) {
  const tm = useTmdb(s.tt, !back || knownPoster(s.tt) === undefined);
  const poster = tm?.poster || knownPoster(s.tt) || null;
  const [loaded, setLoaded] = useState(false);
  const el = useRef(null);
  const drag = useRef(null);
  const [hint, setHint] = useState(null);

  const down = (e) => {
    if (back || e.target.closest("a,button")) return;
    drag.current = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
    el.current.classList.remove("snap");
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    d.dx = e.clientX - d.x;
    d.dy = e.clientY - d.y;
    el.current.style.transform = `translate(${d.dx}px,${d.dy}px) rotate(${d.dx * 0.06}deg)`;
    const downward = d.dy > 0 && d.dy > Math.abs(d.dx);
    setHint(
      downward
        ? { d: "no", o: Math.min(1, d.dy / 90) }
        : d.dx < 0
          ? { d: "seen", o: Math.min(1, -d.dx / 100) }
          : { d: "want", o: Math.min(1, d.dx / 100) }
    );
  };
  const up = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    let decision = null;
    if (d.dy > 90 && d.dy > Math.abs(d.dx)) decision = "no";
    else if (d.dx < -100) decision = "seen";
    else if (d.dx > 100) decision = "want";
    if (decision) onDecide?.(decision);
    else {
      el.current.classList.add("snap");
      el.current.style.transform = "";
      setHint(null);
    }
  };

  // Al deshacer, la tarjeta vuelve desde el lado por donde se fue.
  useLayoutEffect(() => {
    const c = el.current;
    if (!enter || !c) return;
    c.classList.remove("snap");
    c.style.transition = "none";
    c.style.transform = FLY[enter.d] ?? FLY.skip;
    c.style.opacity = "0";
    c.getBoundingClientRect(); // fuerza el reflow para que arranque desde afuera
    c.style.transition = "transform .42s cubic-bezier(.2,.9,.3,1.12), opacity .3s ease-out";
    c.style.transform = "";
    c.style.opacity = "";
    const t = setTimeout(() => (c.style.transition = ""), 460);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enter?.k]);

  const genres = s.g.filter((g) => cat.genres[g] !== "Short");
  const altTitle = tm?.name && tm.name !== s.title ? tm.name : s.orig;

  return (
    <div
      ref={el}
      className={"card" + (rec ? " is-rec" : "") + (back ? " back" : "") + (fly ? " fly" : "") + (poster ? " has-poster" : "")}
      style={fly ? { transform: FLY[fly], opacity: 0 } : undefined}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <CardArt s={s} genres={cat.genres} />
      {poster && (
        <img
          className={"poster" + (loaded ? " on" : "")}
          src={posterUrl(poster, "w500")}
          srcSet={`${posterUrl(poster, "w500")} 1x, ${posterUrl(poster, "w780")} 2x`}
          alt={"Póster de " + s.title}
          draggable={false}
          onLoad={() => setLoaded(true)}
        />
      )}
      {rec ? (
        <span className="rec-tag" title="Recomendada para vos">
          <i className="ti ti-sparkles" aria-hidden="true" /> Para vos
        </span>
      ) : (
        rank > 0 && <span className="rank num">#{fmtN(rank)}</span>
      )}
      <a className="imdb" href={imdbUrl(s)} target="_blank" rel="noopener" aria-label="Abrir en IMDb">
        <span className="num">{s.rating.toFixed(1)}</span>IMDb
      </a>
      <div className="sheet">
        {rec && (
          <p className="rec-why">
            <Why cat={cat} o={rec} /> · <b>{rec.match}%</b> afinidad
          </p>
        )}
        <h2 className="ttl">{s.title}</h2>
        {altTitle && <p className="orig">{altTitle}</p>}
        <p className="meta">
          <span className="num">{years(s)}</span>
          <span>{s.mini ? "Miniserie" : "Serie"}</span>
          {s.rt ? <span>{s.rt} min</span> : null}
          <span className="num">{fmtN(s.votes)} votos</span>
        </p>
        <div className="gen">
          {genres.map((g) => (
            <span key={g} className={"bdg h-" + genreHue(cat, g)}>
              {genreName(cat, g)}
            </span>
          ))}
        </div>
        {!back && tm?.overview && <p className="ov">{tm.overview}</p>}
      </div>
      {!back && (
        <>
          <span className="stamp l" style={{ opacity: hint?.d === "seen" ? hint.o : 0 }}>
            Ya la vi
          </span>
          <span className="stamp r" style={{ opacity: hint?.d === "want" ? hint.o : 0 }}>
            La quiero ver
          </span>
          <span className="stamp d" style={{ opacity: hint?.d === "no" ? hint.o : 0 }}>
            No me interesa
          </span>
        </>
      )}
    </div>
  );
}
