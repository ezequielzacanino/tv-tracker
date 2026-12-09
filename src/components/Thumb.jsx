import { useEffect, useRef, useState } from "react";
import { knownPoster, posterUrl, useTmdb } from "../lib/tmdb.js";

/** Miniatura del póster en listas; se pide a TMDB recién cuando entra en pantalla. */
export default function Thumb({ tt, title }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const known = knownPoster(tt);
  const data = useTmdb(tt, visible && known === undefined);
  const path = known || data?.poster || null;
  return (
    <span ref={ref} className="thumb">
      {path && <img src={posterUrl(path, "w92")} alt={"Póster de " + title} loading="lazy" />}
    </span>
  );
}
