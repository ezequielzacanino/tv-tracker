import { useEffect, useRef, useState } from "react";
import { allMarks } from "../lib/store.js";
import Logo from "./Logo.jsx";
import "./welcome.css";

const KEY = "tvt.welcome.v1";

/**
 * Se muestra una sola vez: si este dispositivo nunca lo cerró y todavía no hay
 * ninguna serie marcada (quien ya usa la app no lo ve, aunque estrene celular,
 * una vez que se sincronizan sus marcas).
 */
const shouldShow = () => {
  try {
    if (localStorage.getItem(KEY)) return false;
  } catch {
    return false;
  }
  return allMarks().length === 0;
};

const SWIPES = [
  ["c-seen", "ti-arrow-left", "Ya la vi", "y después le ponés estrellas"],
  ["c-want", "ti-arrow-right", "La quiero ver", "va a tu lista Para ver"],
  ["c-no", "ti-arrow-down", "No la vi", "y si no te interesa, tocá «No me interesa»"],
  ["c-skip", "ti-arrow-up", "Saltar", "vuelve a aparecer más adelante"],
];

/** Cartel de bienvenida para quien entra por primera vez. */
export default function Welcome() {
  const [open, setOpen] = useState(shouldShow);
  const btn = useRef(null);

  const close = () => {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {}
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    btn.current?.focus();
    const onKey = (e) => e.key === "Escape" && close();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;
  return (
    <div className="wel-bg" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="wel" role="dialog" aria-modal="true" aria-labelledby="wel-t">
        <div className="wel-h">
          <Logo size={40} />
          <div>
            <h2 id="wel-t">Bienvenido a TV Tracker</h2>
            <p>Para guardar las series que viste y las que querés ver</p>
          </div>
        </div>

        <p className="wel-lab">Deslizá cada tarjeta (ajustá según tus preferencias):</p>
        <ul className="wel-sw">
          {SWIPES.map(([c, icon, t, x]) => (
            <li key={t}>
              <span className={"wel-ic " + c}>
                <i className={"ti " + icon} aria-hidden="true" />
              </span>
              <span>
                <b>{t}</b> · {x}
              </span>
            </li>
          ))}
        </ul>

        <ul className="wel-more">
          <li>
            <i className="ti ti-sparkles h-violeta" aria-hidden="true" />
            <span>
              <b>Para vos</b> te recomienda series según lo que viste y puntuaste.
            </span>
          </li>
          <li>
            <i className="ti ti-user" aria-hidden="true" />
            <span>
              <b>Cuenta</b>: ingresá con tu mail para poder usar «Juntos» y no perder tu información.
            </span>
          </li>
          <li>
            <i className="ti ti-users h-ambar" aria-hidden="true" />
            <span>
              <b>Juntos</b>: vinculate con alguien con un código y recibí recomendaciones para ver juntos.
            </span>
          </li>
          <li>
            <i className="ti ti-device-mobile-plus" aria-hidden="true" />
            <span>
              <b>Instala como app!</b> En el navegador del celular, tocá Compartir (iPhone) o el menú ⋮
              (Android) y elegí «Agregar a la pantalla de inicio».
            </span>
          </li>
        </ul>

        <button ref={btn} className="btn wel-go" onClick={close}>
          Empezar
        </button>
      </div>
    </div>
  );
}
