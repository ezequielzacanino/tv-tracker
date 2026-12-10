# Puesta en marcha

Necesitás cuentas gratis en GitHub, Vercel, Supabase y TMDB.

## 1. Supabase

1. Entrá a <https://supabase.com/dashboard> → **New project**. Elegí una región cercana (por ejemplo São Paulo) y guardá la contraseña de la base.
2. Cuando termine de crearse, andá a **SQL Editor → New query**, pegá todo el contenido de [`supabase/schema.sql`](../supabase/schema.sql) y tocá **Run**. Crea las tablas, las funciones y las políticas de seguridad. Se puede volver a correr sin problema.
3. En **Project Settings → API** (o **Connect**) copiá:
   - la **Project URL** → va en `VITE_SUPABASE_URL`
   - la **anon / publishable key** → va en `VITE_SUPABASE_ANON_KEY`
   
   Esa key es pública por diseño: lo que protege los datos son las políticas RLS del SQL. **No uses la `service_role` / secret key.**
4. En **Authentication → Sign In / Providers** dejá activado **Email** (viene así por defecto).
5. Después del deploy (paso 3), volvé a **Authentication → URL Configuration** y poné la URL de Vercel (por ejemplo `https://tv-tracker.vercel.app`) en **Site URL** y en **Redirect URLs**. Si no, el link del mail te manda a `localhost`.

> El servidor de mail que trae Supabase manda muy pocos mails por hora y es solo para pruebas. Si la van a usar varias personas, configurá un SMTP propio en **Authentication → Emails → SMTP Settings** (por ejemplo [Resend](https://resend.com), que tiene plan gratis).

## 2. TMDB

1. Creá una cuenta en <https://www.themoviedb.org/signup>.
2. Andá a **Settings → API** (<https://www.themoviedb.org/settings/api>) y pedí una API key de uso personal / no comercial.
3. Copiá la **API Key** (o el **API Read Access Token**, cualquiera de los dos sirve) → va en `TMDB_API_KEY`.

TMDB pide que la app muestre que usa sus datos; el aviso ya está al pie del panel lateral.

## 3. Vercel

1. Entrá a <https://vercel.com/new> e importá este repo de GitHub. Vercel detecta Vite solo (build `npm run build`, salida `dist`).
2. En **Environment Variables** cargá las tres:

   | Variable | Valor |
   | --- | --- |
   | `VITE_SUPABASE_URL` | Project URL de Supabase |
   | `VITE_SUPABASE_ANON_KEY` | anon / publishable key de Supabase |
   | `TMDB_API_KEY` | API key o token de TMDB |

3. **Deploy**. Si cambiás una variable después, hacé **Redeploy** (las `VITE_` se incrustan al compilar).
4. Volvé al paso 1.5 y cargá la URL final en Supabase.

## 4. Pasar tus datos desde la versión de Claude

En el artifact viejo: **Cuenta y datos → Copiar respaldo**. En la app nueva, ya con sesión iniciada: **Cuenta y datos → Pegar respaldo**. Se importan estados y puntajes, y se suben a tu cuenta.

## 5. Idiomas y países (filtros del mazo)

Los filtros de idioma original y país usan `public/meta.json`, que se arma con datos de TMDB. Lo genera la GitHub Action **Datos de TMDB**:

1. En GitHub: **Settings → Secrets and variables → Actions → New repository secret**. Nombre `TMDB_API_KEY`, valor: la misma key que cargaste en Vercel.
2. **Actions → Datos de TMDB → Run workflow**. Tarda unos minutos (consulta las ~13 000 series), commitea `public/meta.json` y Vercel publica solo.

Después se vuelve a correr sola el 1 de cada mes y solo consulta las series nuevas. Mientras no exista `meta.json`, la app funciona igual pero sin esos dos filtros.

También se puede correr a mano: `TMDB_API_KEY=... node scripts/tmdb-meta.mjs` (con `--all` para volver a consultar todas).
