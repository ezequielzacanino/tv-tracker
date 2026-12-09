import { useEffect, useMemo, useState } from "react";
import { fmtN, genreName } from "../lib/catalog.js";
import { createRoom, fmtCode, joinRoom, juntos as J, leaveRoom, loadPartner, loadRooms, useJuntos } from "../lib/juntos.js";
import { recommendTogether } from "../lib/recommend.js";
import { fmtRating, getUser, useStore } from "../lib/store.js";
import { supabase } from "../lib/supabase.js";
import { Genres, myProfileData, SeriesRow } from "./Recs.jsx";
import Stars, { StaticStars } from "./Stars.jsx";
import StatusButtons from "./StatusButtons.jsx";

function LinkForms() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [code, setCode] = useState("");
  const [made, setMade] = useState(null);
  const run = async (fn) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      setCode("");
    } catch (e) {
      setErr(typeof e === "string" ? e : "No se pudo guardar. Revisá tu conexión y probá de nuevo.");
    }
    setBusy(false);
  };
  return (
    <div className="jx-link">
      <div className="jx-col">
        <h3>Invitar a alguien</h3>
        <p className="x">Creá un código y pasáselo. Cuando lo ingrese, quedan vinculados.</p>
        <button className="btn" disabled={busy} onClick={() => run(async () => setMade(await createRoom()))}>
          <span>
            <i className="ti ti-link-plus" aria-hidden="true" /> Crear código
          </span>
        </button>
        {made && (
          <p className="jx-made">
            Tu código: <b className="jx-code num">{fmtCode(made)}</b>
          </p>
        )}
      </div>
      <form
        className="jx-col"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) run(() => joinRoom(code));
        }}
      >
        <h3>Tengo un código</h3>
        <p className="x">Ingresá el código que te pasaron.</p>
        <div className="jx-row">
          <input
            className="inp jx-inp num"
            value={code}
            maxLength={12}
            placeholder="XXXX-XXXX"
            aria-label="Código de vínculo"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              setCode(e.target.value);
              setErr(null);
            }}
          />
          <button className="btn" type="submit" disabled={busy || !code.trim()}>
            Vincular
          </button>
        </div>
      </form>
      {err && (
        <p className="jx-err" role="alert">
          {err}
        </p>
      )}
      <p className="jx-priv x">
        <i className="ti ti-eye" aria-hidden="true" /> Al vincularte, la otra persona ve tus series marcadas y tus puntajes. Podés desvincularte cuando quieras.
      </p>
    </div>
  );
}

function SeenTogether({ cat, A, P, nm }) {
  const [n1, s1] = useState(20);
  const [n2, s2] = useState(20);
  const [n3, s3] = useState(20);
  const L = useMemo(() => {
    const both = [];
    const onlyP = [];
    const onlyA = [];
    P.seen.forEach((i) => {
      const s = cat.byId.get(i);
      if (!s) return;
      if (A.seen.has(i)) both.push(s);
      else if (!A.nope?.has(i)) onlyP.push(s);
    });
    A.seen.forEach((i) => {
      const s = cat.byId.get(i);
      if (s && !P.seen.has(i)) onlyA.push(s);
    });
    const avg = (s) => {
      const a = A.r.get(s.id);
      const b = P.r.get(s.id);
      return a != null && b != null ? (a + b) / 2 : (a ?? b ?? -1);
    };
    both.sort((x, y) => avg(y) - avg(x) || y.votes - x.votes);
    onlyP.sort((x, y) => (P.r.get(y.id) ?? 0) - (P.r.get(x.id) ?? 0) || y.votes - x.votes);
    onlyA.sort((x, y) => y.votes - x.votes);
    return { both, onlyP, onlyA };
  }, [cat, A, P]);
  const more = (n, set, len) =>
    len > n && (
      <p className="more">
        <button className="btn" onClick={() => set(n + 20)}>
          Mostrar {fmtN(Math.min(20, len - n))} más
        </button>
      </p>
    );
  return (
    <div>
      <p className="jx-sum">
        <span>
          <b className="num">{fmtN(L.both.length)}</b> vieron los dos
        </span>
        <span>
          <b className="num">{fmtN(L.onlyA.length)}</b> solo vos
        </span>
        <span>
          <b className="num">{fmtN(L.onlyP.length)}</b> solo {nm}
        </span>
      </p>
      <h3 className="jx-h">Vistas por los dos</h3>
      {L.both.length ? (
        <ul className="recs">
          {L.both.slice(0, n1).map((s) => (
            <SeriesRow key={s.id} s={s}>
              <div className="jx-rates">
                <div>
                  <span className="x">Vos</span>
                  <Stars id={s.id} title={s.title} />
                </div>
                <div>
                  <span className="x">{nm}</span>
                  <StaticStars r={P.r.get(s.id)} />
                </div>
              </div>
            </SeriesRow>
          ))}
        </ul>
      ) : (
        <p className="x jx-none">Todavía no tienen series vistas en común.</p>
      )}
      {more(n1, s1, L.both.length)}
      <h3 className="jx-h">Las vio {nm}, ¿vos también?</h3>
      <p className="x jx-sub">Si ya la viste, marcala para que no aparezca en las recomendaciones de los dos.</p>
      {L.onlyP.length ? (
        <ul className="recs">
          {L.onlyP.slice(0, n2).map((s) => (
            <SeriesRow key={s.id} s={s}>
              <div className="foot">
                <span className="aff">
                  {nm}: <StaticStars r={P.r.get(s.id)} />
                </span>
                <StatusButtons id={s.id} />
              </div>
            </SeriesRow>
          ))}
        </ul>
      ) : (
        <p className="x jx-none">Nada pendiente de cruzar.</p>
      )}
      {more(n2, s2, L.onlyP.length)}
      <h3 className="jx-h">Las viste vos y {nm} no</h3>
      {L.onlyA.length ? (
        <ul className="recs">
          {L.onlyA.slice(0, n3).map((s) => (
            <SeriesRow key={s.id} s={s}>
              <div className="foot">
                <span className="aff">
                  Vos: <StaticStars r={A.r.get(s.id)} />
                </span>
              </div>
            </SeriesRow>
          ))}
        </ul>
      ) : (
        <p className="x jx-none">Ninguna.</p>
      )}
      {more(n3, s3, L.onlyA.length)}
    </div>
  );
}

/** Series que los dos marcaron "La quiero ver". */
export function mutualWants(cat, A, P) {
  const out = [];
  A.want.forEach((id) => {
    const s = cat.byId.get(id);
    if (s && P.want.has(id)) out.push(s);
  });
  return out.sort((a, b) => b.rating - a.rating || b.votes - a.votes);
}

function RecsTogether({ cat, A, P, nm }) {
  const [n, setN] = useState(30);
  const R = useMemo(() => recommendTogether(cat, A, P), [cat, A, P]);
  const both = useMemo(() => mutualWants(cat, A, P), [cat, A, P]);
  // Las coincidencias van arriba, así que no se repiten en las recomendaciones.
  const items = useMemo(() => R.items.filter((o) => !(o.wa && o.wb)), [R]);
  const matches = both.length > 0 && (
    <div className="jx-matches">
      <h3 className="jx-h">
        <i className="ti ti-heart-handshake" aria-hidden="true" /> Coincidencias
        <span className="x num"> · {fmtN(both.length)}</span>
      </h3>
      <p className="x jx-sub">Las dos personas deslizaron "La quiero ver".</p>
      <ul className="recs">
        {both.map((s) => (
          <SeriesRow key={s.id} s={s}>
            <p className="why">
              <span className="jx-match-tag">
                <i className="ti ti-heart-handshake" aria-hidden="true" /> Coincidencia
              </span>
            </p>
            <Genres cat={cat} s={s} />
            <div className="foot">
              <span className="aff">Vos y {nm} la quieren ver</span>
              <StatusButtons id={s.id} />
            </div>
          </SeriesRow>
        ))}
      </ul>
      {items.length > 0 && <h3 className="jx-h">Más para ver juntos</h3>}
    </div>
  );
  if (!items.length)
    return (
      <div>
        {matches}
        {!both.length && (
          <div className="lempty">
            <p>
              <b>Todavía no hay con qué recomendar</b>
            </p>
            <p className="x">
              {R.ok
                ? "No encontramos series que les gusten a los dos sin que ya las haya visto o descartado alguno de los dos."
                : "Los dos necesitan marcar y puntuar algunas series. Cuantas más, mejor afina."}
            </p>
          </div>
        )}
      </div>
    );
  return (
    <div>
      {matches}
      <ul className="recs">
        {items.slice(0, n).map((o) => (
          <SeriesRow key={o.s.id} s={o.s}>
            <p className="why">
              {o.wa && o.wb ? (
                "Los dos la tienen en Para ver"
              ) : o.b ? (
                <>
                  Porque a los dos les gustó <b>{o.b.s.title}</b> ({fmtRating(o.b.ra)} y {fmtRating(o.b.rb)} ★)
                </>
              ) : o.gs.length ? (
                <>
                  Por el gusto de los dos por <b>{o.gs.map((g) => genreName(cat, g)).join(" y ").toLowerCase()}</b>
                </>
              ) : (
                "Bien puntuada en géneros que les interesan"
              )}
            </p>
            {o.wa !== o.wb && <p className="why x">{o.wa ? "Está en tu lista Para ver" : `Está en la lista Para ver de ${nm}`}</p>}
            <Genres cat={cat} s={o.s} />
            <div className="foot">
              <span className="aff">
                <b>{o.match}%</b> juntos · vos {o.ma}% · {nm} {o.mb}%
              </span>
              <StatusButtons id={o.s.id} />
            </div>
          </SeriesRow>
        ))}
      </ul>
      {items.length > n && (
        <p className="more">
          <button className="btn" onClick={() => setN(n + 30)}>
            Mostrar {fmtN(Math.min(30, items.length - n))} más
          </button>
        </p>
      )}
    </div>
  );
}

export default function Juntos({ cat }) {
  useJuntos();
  const v = useStore();
  const user = getUser();
  const [sel, setSel] = useState(null);
  const [tab, setTab] = useState("recs");
  const [busy, setBusy] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const A = useMemo(() => myProfileData(), [v]);

  useEffect(() => {
    if (user && !J.loaded) loadRooms();
  }, [user]);

  const rooms = J.rooms;
  const cur = rooms.find((r) => r.code === sel) || rooms[0];
  const pid = cur?.partner?.id;
  const P = pid ? J.partners.get(pid) : null;
  const nMatch = P && P.want ? mutualWants(cat, A, P).length : 0;
  const nm = cur?.partner?.name || "tu dupla";

  useEffect(() => {
    if (pid) loadPartner(pid);
  }, [pid]);

  // Mientras se espera que la otra persona use el código, revisar cada 10 segundos.
  const waiting = cur && !cur.partner;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(loadRooms, 10_000);
    return () => clearInterval(t);
  }, [waiting]);

  const head = (
    <div className="lv-head">
      <div>
        <h2>Juntos</h2>
        <p>Vinculate con otra persona para cruzar lo que ya vieron y encontrar series para ver juntos.</p>
      </div>
    </div>
  );

  if (!supabase || !user)
    return (
      <section>
        {head}
        <div className="lempty">
          <p>
            <b>Las listas conjuntas necesitan tu cuenta</b>
          </p>
          <p className="x">
            {supabase ? (
              <>
                Entrá con tu mail desde <a href="#cuenta">Cuenta y datos</a> (el ícono de persona, arriba a la derecha).
              </>
            ) : (
              "Esta instalación no tiene Supabase configurado."
            )}
          </p>
        </div>
      </section>
    );

  if (!J.loaded)
    return (
      <section>
        {head}
        {J.err ? <p className="jx-err">{J.err}</p> : <p className="pos">Cargando vínculos…</p>}
      </section>
    );

  const leave = async (code) => {
    setBusy(true);
    try {
      await leaveRoom(code);
    } catch {}
    setBusy(false);
  };

  return (
    <section className="jx">
      {head}
      {J.err && <p className="jx-err">{J.err}</p>}
      {rooms.length > 1 && (
        <div className="jx-pick" role="tablist" aria-label="Vínculos">
          {rooms.map((r) => (
            <button key={r.code} role="tab" aria-selected={r === cur} className={"chip" + (r === cur ? " inc" : "")} onClick={() => setSel(r.code)}>
              {r.partner ? "Con " + (r.partner.name || "tu dupla") : "Código " + fmtCode(r.code)}
            </button>
          ))}
        </div>
      )}
      {waiting && (
        <div className="jx-wait">
          <p>
            Esperando que alguien ingrese el código <b className="jx-code num">{fmtCode(cur.code)}</b>
          </p>
          <button className="btn ter sm" disabled={busy} onClick={() => leave(cur.code)}>
            Cancelar código
          </button>
        </div>
      )}
      {cur?.partner && (
        <div className="jx-room">
          <div className="jx-top">
            <p>
              Vinculado con <b>{nm}</b>
              {P && !P.loading && (
                <span className="x num">
                  {" "}
                  · {fmtN(P.seen.size)} vistas, {fmtN(P.r.size)} puntuadas
                </span>
              )}
            </p>
            <span className="inrow">
              <button className="btn ter sm" disabled={P?.loading} onClick={() => loadPartner(pid, true)} title="Traer lo último que marcó">
                <i className="ti ti-refresh" aria-hidden="true" /> Actualizar
              </button>
              <button className="btn ter sm danger" disabled={busy} onClick={() => leave(cur.code)}>
                Desvincular
              </button>
            </span>
          </div>
          <div className="jx-tabs" role="tablist">
            <button role="tab" aria-selected={tab === "recs"} className={"chip" + (tab === "recs" ? " inc" : "")} onClick={() => setTab("recs")}>
              Para ver juntos
              {nMatch > 0 && <span className="jx-badge num">{nMatch}</span>}
            </button>
            <button role="tab" aria-selected={tab === "seen"} className={"chip" + (tab === "seen" ? " inc" : "")} onClick={() => setTab("seen")}>
              Ya vistas
            </button>
          </div>
          {!P || (P.loading && !P.seen.size) ? (
            <p className="pos">Cargando lo que marcó {nm}…</p>
          ) : P.err ? (
            <p className="jx-err">No se pudieron traer las series de {nm}. Probá con Actualizar.</p>
          ) : tab === "recs" ? (
            <RecsTogether cat={cat} A={A} P={P} nm={nm} />
          ) : (
            <SeenTogether cat={cat} A={A} P={P} nm={nm} />
          )}
        </div>
      )}
      <LinkForms />
    </section>
  );
}
