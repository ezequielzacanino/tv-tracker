# TV Tracker

Tracker de series al estilo Tinder: deslizás a la izquierda las que ya viste, a la derecha las que querés ver y hacia abajo las que no te interesan. Puntuás de media en media estrella, recibís recomendaciones en **Para vos** y, con **Juntos**, te vinculás con otra persona para cruzar lo que vieron y encontrar series para ver de a dos.

- **Frontend:** React + Vite (sin backend propio).
- **Cuentas y datos:** [Supabase](https://supabase.com) (login con link mágico por mail + Postgres con Row Level Security). Plan gratis.
- **Pósters, sinopsis y series parecidas:** [TMDB](https://www.themoviedb.org), a través de una función serverless de Vercel (`api/tmdb.js`) para no exponer la API key.
- **Catálogo:** `public/series.json`, armado con los datasets no comerciales de IMDb (≈12 900 series con 1 000 votos o más).

Sin Supabase configurado la app igual funciona, pero guarda todo solo en el navegador y no tiene Juntos. Sin TMDB funciona sin pósters.

## Puesta en marcha

Necesitás cuentas gratis en GitHub, Vercel, Supabase y TMDB.

### 1. Supabase

1. Entrá a <https://supabase.com/dashboard> → **New project**. Elegí una región cercana (por ejemplo São Paulo) y guardá la contraseña de la base.
2. Cuando termine de crearse, andá a **SQL Editor → New query**, pegá todo el contenido de [`supabase/schema.sql`](supabase/schema.sql) y tocá **Run**. Crea las tablas, las funciones y las políticas de seguridad. Se puede volver a correr sin problema.
3. En **Project Settings → API** (o **Connect**) copiá:
   - la **Project URL** → va en `VITE_SUPABASE_URL`
   - la **anon / publishable key** → va en `VITE_SUPABASE_ANON_KEY`
   
   Esa key es pública por diseño: lo que protege los datos son las políticas RLS del SQL. **No uses la `service_role` / secret key.**
4. En **Authentication → Sign In / Providers** dejá activado **Email** (viene así por defecto).
5. Después del deploy (paso 3), volvé a **Authentication → URL Configuration** y poné la URL de Vercel (por ejemplo `https://tv-tracker.vercel.app`) en **Site URL** y en **Redirect URLs**. Si no, el link del mail te manda a `localhost`.

> El servidor de mail que trae Supabase manda muy pocos mails por hora y es solo para pruebas. Si la van a usar varias personas, configurá un SMTP propio en **Authentication → Emails → SMTP Settings** (por ejemplo [Resend](https://resend.com), que tiene plan gratis).

### 2. TMDB

1. Creá una cuenta en <https://www.themoviedb.org/signup>.
2. Andá a **Settings → API** (<https://www.themoviedb.org/settings/api>) y pedí una API key de uso personal / no comercial.
3. Copiá la **API Key** (o el **API Read Access Token**, cualquiera de los dos sirve) → va en `TMDB_API_KEY`.

TMDB pide que la app muestre que usa sus datos; el aviso ya está al pie del panel lateral.

### 3. Vercel

1. Entrá a <https://vercel.com/new> e importá este repo de GitHub. Vercel detecta Vite solo (build `npm run build`, salida `dist`).
2. En **Environment Variables** cargá las tres:

   | Variable | Valor |
   | --- | --- |
   | `VITE_SUPABASE_URL` | Project URL de Supabase |
   | `VITE_SUPABASE_ANON_KEY` | anon / publishable key de Supabase |
   | `TMDB_API_KEY` | API key o token de TMDB |

3. **Deploy**. Si cambiás una variable después, hacé **Redeploy** (las `VITE_` se incrustan al compilar).
4. Volvé al paso 1.5 y cargá la URL final en Supabase.

### 4. Pasar tus datos desde la versión de Claude

En el artifact viejo: **Cuenta y datos → Copiar respaldo**. En la app nueva, ya con sesión iniciada: **Cuenta y datos → Pegar respaldo**. Se importan estados y puntajes, y se suben a tu cuenta.

## Desarrollo local

```bash
npm install
cp .env.example .env.local   # completá las variables
npm run dev                  # solo el frontend (sin /api, así que sin pósters)
npx vercel dev               # frontend + función de TMDB, igual que en producción
```

## Cómo está organizado

```
api/tmdb.js              Función serverless: póster, sinopsis y recomendaciones de TMDB (con caché en la CDN)
public/series.json       Catálogo de IMDb
supabase/schema.sql      Tablas, RLS y funciones RPC
src/lib/store.js         Estados y puntajes: localStorage + sincronización con Supabase (gana el cambio más nuevo)
src/lib/recommend.js     Recomendadores (personal y de a dos)
src/lib/juntos.js        Vínculos entre dos personas
src/lib/tmdb.js          Cliente de /api/tmdb con caché y cola
src/components/          Interfaz (mazo, tarjetas, listas, filtros, Para vos, Juntos)
```

### Datos y permisos

- `marks` (estado de cada serie) y `ratings` (estrellas) guardan una fila por usuario y serie, con la hora del cambio en ms para resolver conflictos entre dispositivos.
- Cada persona lee y escribe solo lo suyo. Si comparte un vínculo de **Juntos** con otra, también puede **leer** (no modificar) sus marcas, puntajes y nombre. Al desvincularse deja de verlos.
- Los vínculos (`rooms`, `room_members`) solo se crean, se unen y se dejan con las funciones `create_room`, `join_room` y `leave_room`, que controlan el máximo de dos personas por código.

### Recomendador

**Para vos** usa filtrado por contenido: arma un perfil de géneros (pesados por IDF, así los géneros raros cuentan más) a partir de tus puntajes centrados en tu propio promedio, más lo que tenés en Para ver (+) y lo descartado (−). Mezcla esa afinidad con la calidad IMDb (promedio bayesiano) y la cercanía de época, y penaliza repetir la misma combinación de géneros. Además suma las series que TMDB recomienda a partir de las que puntuaste con 4 estrellas o más ("Parecida a X, que te gustó").

**Juntos** combina los perfiles de las dos personas con un vector común (media geométrica de los géneros que les gustan a ambos, reforzado con las series que vieron y puntuaron los dos), descarta lo que cualquiera ya vio o descartó y premia lo que alguno tiene en Para ver.
