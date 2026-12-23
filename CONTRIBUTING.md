# Contributing

Thanks for helping! Marklume is a static, dependency-light web app (Vite + vanilla ES modules, no framework).

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # vitest + jsdom
npm run build    # production build in dist/
```

## Ground rules

- **Nothing leaves the browser.** No analytics, no network calls with user content, no remote fonts/CDNs. The production build ships a strict CSP (`script-src 'self'`) that enforces this.
- **All rendered Markdown goes through DOMPurify** (`src/markdown.js`). Don't add `innerHTML` with document content anywhere else.
- Keep it framework-free and small. New dependencies need a good reason; lazy-load anything heavy (see Mermaid and KaTeX in `src/rich.js`).
- Add a test for logic changes (`tests/`). Assert on the parsed DOM, not raw HTML strings.

## Adding a theme

1. Add a palette block to `src/styles/themes.css` (copy an existing one; tokens are `--bg --bg2 --panel --fg --fg2 --muted --border --a1..--a5 --on-accent --link --code-bg --glow`; `npm test` checks its contrast).
2. Register it in `src/themes.js`.
3. If it is a light theme, add its id to the light list in `public/theme-init.js` (this prevents a flash before first paint).

## Pull requests

Keep them focused, run `npm test && npm run build`, and describe what you changed and why. Please check the result in both a dark and a light theme, and in print preview if you touched `print.css`.
