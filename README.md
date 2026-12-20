# Taller Martínez

Landing de **Taller Martínez** — informática para negocios locales: web, datos,
copias de seguridad y redes sociales, llevado por una sola persona.

## Stack

- [Astro](https://astro.build) — sitio estático.
- Despliegue automático a GitHub Pages en cada push a `main`.

## Desarrollo

```bash
pnpm install
pnpm dev      # http://localhost:4321
pnpm build    # genera dist/
```

## Despliegue

Push a `main` → GitHub Actions construye y publica en GitHub Pages.
Dominio propio: **https://tallermartinez.net** (apex, vía `public/CNAME`).
