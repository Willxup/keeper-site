# Keeper build-source snapshot

These original files are copied from `willxup/cpa-usage-keeper` at commit
`bf5fb1c05ae0d2c7ec3f80b1d30d5d622b72f287`. The original copyright and MIT license are preserved in the project-root `LICENSE`.

The site build reads these local copies, not a neighboring Keeper checkout:

- `assets/keeper-logo-light.svg`: canonical brand artwork.
- `web/src/assets/keeper-icon.svg`: original favicon artwork.
- `web/src/pages/loginBackdrop.ts`: original login backdrop shader.
- `web/src/pages/LoginPage.module.scss`: original backdrop styles and fallback.
- `web/src/pages/UsagePage.module.scss`: original statistic-card styles.
- `web/src/components/usage/StatCards.tsx`: canonical statistic accent colors.

The TypeScript and SCSS files are build inputs for extraction, not a separate
application. Their imports are not compiled; no Keeper backend, React install,
database, or sibling repository is required. The generated `dist/index.html` embeds
all required artwork, styles, and scripts.
