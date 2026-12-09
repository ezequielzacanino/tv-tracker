import { setStatus, statusOf, useStore } from "../lib/store.js";

const BUTTONS = [
  ["seen", "ti-eye-check", "Marcar como vista"],
  ["want", "ti-bookmark", "Agregar a para ver"],
  ["no", "ti-eye-off", "Marcar como no vista"],
  ["nope", "ti-thumb-down", "No me interesa"],
];

/** Los botones para mover una serie entre listas (tocar el activo lo quita). */
export default function StatusButtons({ id }) {
  useStore();
  const cur = statusOf(id);
  return (
    <span className="sbtns">
      {BUTTONS.map(([s, icon, label]) => (
        <button
          key={s}
          className={`btn ib c-${s}${cur === s ? " on" : ""}`}
          title={label}
          aria-label={label}
          aria-pressed={cur === s}
          onClick={() => setStatus(id, cur === s ? null : s)}
        >
          <i className={"ti " + icon} />
        </button>
      ))}
    </span>
  );
}
