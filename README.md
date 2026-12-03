# Parcul

Parc pixelat izometric. Fiecare vizitator își alege un nume și apare în parc ca un NPC care se plimbă.

- `public/` – pagina (canvas 2D, fără librării)
- `worker.js` – API `/api/people` (GET listă, POST nume + gen), salvat în Cloudflare D1 (`park`)
- `wrangler.jsonc` – config Worker; Cloudflare face deploy cu `npx wrangler deploy` la fiecare push pe `main`

Local: `npx wrangler dev` (folosește o bază D1 locală).
