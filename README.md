# TV Tracker

Tracker de series al estilo Tinder: deslizás a la izquierda las que ya viste, a la derecha las que querés ver y hacia abajo las que no viste. Puntuás de media en media estrella, recibís recomendaciones en **Para vos** y, con **Juntos**, te vinculás con otra persona para cruzar lo que vieron y encontrar series para ver de a dos.

- **Frontend:** React + Vite (sin backend propio).
- **Cuentas y datos:** [Supabase](https://supabase.com) (login con link mágico por mail + Postgres con Row Level Security). Plan gratis.
- **Pósters, sinopsis y series parecidas:** [TMDB](https://www.themoviedb.org), a través de una función serverless de Vercel (`api/tmdb.js`) para no exponer la API key.
- **Catálogo:** `public/series.json`, armado con los datasets no comerciales de IMDb (≈12 900 series con 1 000 votos o más).

Sin Supabase configurado la app igual funciona, pero guarda todo solo en el navegador y no tiene Juntos. Sin TMDB funciona sin pósters.

## Deploy

Necesita Supabase, TMDB y Vercel (todos con plan gratis). Los pasos están en [docs/deploy.md](docs/deploy.md).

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

**Para vos** usa filtrado por contenido: arma un perfil de géneros (pesados por IDF, así los géneros raros cuentan más) a partir de tus puntajes centrados en tu propio promedio, más lo que tenés en Para ver (+); lo marcado como "No la vi" no suma ni resta. Mezcla esa afinidad con la calidad IMDb (promedio bayesiano) y la cercanía de época, y penaliza repetir la misma combinación de géneros. Además suma las series que TMDB recomienda a partir de las que puntuaste con 4 estrellas o más ("Parecida a X, que te gustó").

**Juntos** combina los perfiles de las dos personas con un vector común (media geométrica de los géneros que les gustan a ambos, reforzado con las series que vieron y puntuaron los dos), descarta lo que cualquiera ya vio y premia lo que alguno tiene en Para ver.
