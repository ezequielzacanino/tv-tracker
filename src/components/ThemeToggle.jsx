import { useState } from "react";
import Logo from "./Logo.jsx";

/**
 * El ícono de la app hace de botón de tema claro/oscuro (con un sol o una luna
 * chiquitos en la esquina). Guarda la elección en localStorage ("tvt.theme").
 */
export default function ThemeToggle() {
  const [theme, setTheme] = useState(() =>
    getComputedStyle(document.documentElement).colorScheme.includes("dark") ? "dark" : "light"
  );
  const next = theme === "dark" ? "light" : "dark";
  const label = theme === "dark" ? "Pasar a modo claro" : "Pasar a modo oscuro";
  return (
    <button
      type="button"
      className="logo-tg"
      aria-label={label}
      title={label}
      onClick={() => {
        window.tvtSetTheme(next);
        setTheme(next);
      }}
    >
      <Logo size={32} />
      <i className={"ti " + (theme === "dark" ? "ti-sun" : "ti-moon")} aria-hidden="true" />
    </button>
  );
}
