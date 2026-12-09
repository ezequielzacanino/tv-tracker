import { useState } from "react";

/** Botón sol/luna. Guarda la elección en localStorage ("tvt.theme"). */
export default function ThemeToggle() {
  const [theme, setTheme] = useState(() =>
    getComputedStyle(document.documentElement).colorScheme.includes("dark") ? "dark" : "light"
  );
  const next = theme === "dark" ? "light" : "dark";
  const label = theme === "dark" ? "Pasar a modo claro" : "Pasar a modo oscuro";
  return (
    <button
      type="button"
      className="theme-tg"
      aria-label={label}
      title={label}
      onClick={() => {
        window.tvtSetTheme(next);
        setTheme(next);
      }}
    >
      <i className={"ti " + (theme === "dark" ? "ti-sun" : "ti-moon")} aria-hidden="true" />
    </button>
  );
}
