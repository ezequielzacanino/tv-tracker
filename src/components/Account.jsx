import { useEffect, useRef, useState } from "react";
import { fmtN } from "../lib/catalog.js";
import { getMyName, setMyName } from "../lib/juntos.js";
import {
  clearAll,
  exportBackup,
  getSync,
  getUser,
  importBackup,
  signInWithEmail,
  signOut,
  useStore,
} from "../lib/store.js";
import { supabase } from "../lib/supabase.js";

export const SYNC_LABEL = {
  local: ["ambar", "Guardado solo en este navegador"],
  syncing: ["azul", "Sincronizando…"],
  synced: ["teal", "Guardado en tu cuenta"],
  error: ["rojo", "Error de sincronización · se reintenta al volver a conectarte"],
};

/** Formulario de ingreso con link mágico por mail. */
function SignIn({ onMsg }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState("idle"); // idle | sending | sent
  const send = async (e) => {
    e.preventDefault();
    setState("sending");
    try {
      await signInWithEmail(email.trim());
      setState("sent");
    } catch (err) {
      setState("idle");
      onMsg("No se pudo enviar el mail: " + (err.message || err));
    }
  };
  if (state === "sent")
    return (
      <p className="x auth-note">
        Te mandamos un link a <b>{email}</b>. Abrilo desde este dispositivo para entrar.
      </p>
    );
  return (
    <form className="auth" onSubmit={send}>
      <label htmlFor="auth-mail" className="x">
        Entrá con tu mail para guardar todo en la nube y usar Juntos.
      </label>
      <div className="inrow">
        <input
          id="auth-mail"
          className="inp"
          type="email"
          required
          placeholder="vos@mail.com"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button className="btn sm" type="submit" disabled={state === "sending"}>
          {state === "sending" ? "Enviando…" : "Entrar"}
        </button>
      </div>
    </form>
  );
}

/** Nombre que ve la otra persona en Juntos. */
function NameField({ onMsg }) {
  const [name, setName] = useState(null);
  useEffect(() => {
    getMyName().then(setName);
  }, []);
  if (name == null) return null;
  return (
    <form
      className="inrow"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await setMyName(name);
          onMsg("Nombre guardado");
        } catch {
          onMsg("No se pudo guardar el nombre");
        }
      }}
    >
      <input className="inp" value={name} maxLength={40} aria-label="Tu nombre" placeholder="Tu nombre" onChange={(e) => setName(e.target.value)} />
      <button className="btn sm" type="submit">
        Guardar
      </button>
    </form>
  );
}

/** Sesión, nombre para Juntos, respaldo y borrado de datos. */
export default function Account() {
  useStore();
  const user = getUser();
  const [msg, setMsg] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const file = useRef(null);
  const [hue, label] = SYNC_LABEL[getSync()] ?? SYNC_LABEL.local;

  const importFile = async (f) => {
    if (!f) return;
    try {
      setMsg(`Importadas ${fmtN(importBackup(await f.text()))} series`);
    } catch {
      setMsg("Archivo no válido");
    }
  };
  const wipe = async () => {
    if (!confirm) {
      setConfirm(true);
      setTimeout(() => setConfirm(false), 5000);
      return;
    }
    setConfirm(false);
    try {
      await clearAll();
      setMsg("Datos borrados");
    } catch (e) {
      setMsg("No se pudo borrar: " + e.message);
    }
  };

  return (
    <div className="acct">
      <p className="lab">Cuenta y datos</p>
      <p className={"save bdg h-" + hue}>{label}</p>
      {!supabase ? (
        <p className="x auth-note">
          Esta instalación no tiene Supabase configurado, así que no se puede entrar con mail: todo se guarda solo en este
          navegador. Para activarlo, cargá <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code> (en{" "}
          <code>.env.local</code> o en Vercel).
        </p>
      ) : user ? (
        <>
          <p className="x auth-note">
            Entraste como <b>{user.email}</b>
          </p>
          <NameField onMsg={setMsg} />
        </>
      ) : (
        <SignIn onMsg={setMsg} />
      )}
      <div className="inrow wrap">
        <button
          className="btn sm"
          onClick={() => navigator.clipboard.writeText(exportBackup()).then(() => setMsg("Respaldo copiado"), () => setMsg("No se pudo copiar"))}
        >
          <i className="ti ti-copy" />
          Copiar respaldo
        </button>
        <button className="btn sm" onClick={() => file.current?.click()}>
          <i className="ti ti-upload" />
          Importar archivo
        </button>
        <button
          className="btn sm"
          title="Pegar un respaldo copiado (por ejemplo, desde la versión anterior de la app)"
          onClick={async () => {
            try {
              setMsg(`Importadas ${fmtN(importBackup(await navigator.clipboard.readText()))} series`);
            } catch {
              setMsg("No hay un respaldo válido en el portapapeles");
            }
          }}
        >
          <i className="ti ti-clipboard" />
          Pegar respaldo
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            importFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      <div className="inrow wrap">
        {user && (
          <button className="btn ter sm" onClick={() => signOut()}>
            Salir
          </button>
        )}
        <button className={"btn ter sm" + (confirm ? " danger" : "")} onClick={wipe}>
          {confirm ? "Confirmar: borrar todo" : "Borrar mis datos"}
        </button>
      </div>
      {msg && <p className="msg">{msg}</p>}
    </div>
  );
}
