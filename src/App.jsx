import { useEffect, useMemo, useState } from "react";
import Deck from "./components/Deck.jsx";
import Juntos from "./components/Juntos.jsx";
import ListView, { LISTS } from "./components/ListView.jsx";
import Logo from "./components/Logo.jsx";
import Recs from "./components/Recs.jsx";
import Sidebar from "./components/Sidebar.jsx";
import ThemeToggle from "./components/ThemeToggle.jsx";
import { fmtN, loadCatalog } from "./lib/catalog.js";
import { activeFilterCount, loadFilters, saveFilters } from "./lib/filters.js";
import { allMarks, useStore } from "./lib/store.js";

/** Sección según el hash de la URL (#descubrir, #vistas, #para-ver, ...). */
const routeFromHash = () => {
  const h = location.hash.slice(1);
  return h in LISTS || h === "para-vos" || h === "juntos" ? h : "descubrir";
};

export default function App() {
  const [cat, setCat] = useState(null);
  const [mb, setMb] = useState(0);
  const [failed, setFailed] = useState(false);
  const [route, setRoute] = useState(routeFromHash);
  const [filters, setFilters] = useState(loadFilters);
  const [panel, setPanel] = useState(false);
  const v = useStore();

  useEffect(() => {
    loadCatalog(setMb).then(setCat, () => setFailed(true));
  }, []);
  useEffect(() => {
    const onHash = () => setRoute(routeFromHash());
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => saveFilters(filters), [filters]);

  const counts = useMemo(() => {
    const c = { seen: 0, want: 0, no: 0 };
    allMarks().forEach(([id, s]) => {
      if (!cat || cat.byId.has(id)) c[s]++;
    });
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, cat]);
  const nFilters = activeFilterCount(filters);

  let main;
  if (failed)
    main = (
      <div className="lempty">
        <p>
          <b>No se pudo cargar el catálogo</b>
        </p>
        <p className="x">Recargá la página para reintentar.</p>
      </div>
    );
  else if (route === "descubrir")
    main = (
      <section className={"disc" + (panel ? " panel-open" : "")}>
        <button className="btn filt-toggle" aria-expanded={panel} onClick={() => setPanel(!panel)}>
          <i className={"ti " + (panel ? "ti-x" : "ti-adjustments-horizontal")} />
          {panel ? "Cerrar filtros" : "Buscar y filtrar"}
          {nFilters > 0 && !panel && <span className="dot num">{nFilters}</span>}
        </button>
        <Deck cat={cat} filters={filters} mb={mb} />
        <Sidebar cat={cat} f={filters} setF={setFilters} />
      </section>
    );
  else if (!cat) main = <p className="pos num">Cargando catálogo… {mb.toFixed(1)} MB</p>;
  else if (route === "para-vos") main = <Recs cat={cat} />;
  else if (route === "juntos") main = <Juntos cat={cat} />;
  else main = <ListView key={route} cat={cat} list={route} />;

  return (
    <>
      <header className="top">
        <a className="brand" href="#descubrir">
          <Logo />
          <h1>TV Tracker</h1>
        </a>
        <ThemeToggle />
        <nav aria-label="Secciones">
          <a href="#descubrir" aria-current={route === "descubrir" ? "page" : undefined}>
            Descubrir
          </a>
          {Object.entries(LISTS).map(([key, l]) => (
            <a key={key} href={"#" + key} aria-current={route === key ? "page" : undefined}>
              <span className={"bdg h-" + l.hue}>{l.title}</span>
              <span className="num">{fmtN(counts[l.status])}</span>
            </a>
          ))}
          <a href="#para-vos" aria-current={route === "para-vos" ? "page" : undefined}>
            <span className="bdg h-violeta">Para vos</span>
          </a>
          <a href="#juntos" aria-current={route === "juntos" ? "page" : undefined}>
            <span className="bdg h-ambar">Juntos</span>
          </a>
        </nav>
      </header>
      <main>{main}</main>
    </>
  );
}
