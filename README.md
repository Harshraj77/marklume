<div align="center">

<img src="public/favicon.svg" width="88" alt="">

# Marklume

**An open-source reader that makes Markdown files a pleasure to read.**

[Why](#why) · [Features](#features) · [Run locally](#run-locally) · [Deploy](#deploy) · [Contributing](CONTRIBUTING.md)

</div>

![Marklume showing a report in the dark theme](docs/dark.png)

## Why

AI tools now hand us Markdown files all day: reports, plans, reviews, research notes. There are so many of them, and opening raw `.md` in a text editor is dull enough that they often go unread.

Marklume turns any of them into a clean, well-set page. Drop in a file, or a whole folder, and read. It is a static web app that runs entirely in your browser: no account, no server, nothing uploaded.

| Light | Start screen |
|---|---|
| ![A report in the light theme](docs/light.png) | ![The start screen](docs/home.png) |

## Features

**Built for reviewing AI-written reports**
- **What changed**: when a file is edited and you come back to it, new and changed parts are marked and you can step through them
- **Highlights and notes** in five colours, saved per document. **Copy feedback** turns them into a quoted reply you can paste back to whoever wrote the report
- **Copy any section as Markdown**, or the whole document
- **Search inside every file** of an open folder
- **Paste to read**: press ⌘V anywhere

**Reading**
- Apple-style typography on a calm surface; each top-level section gets its own colour (or choose *Calm* for one accent)
- 13 themes plus auto, three reading typefaces, adjustable size, line spacing and column width, 7 optional backgrounds that stay out of the text column
- Every theme is contrast-checked in the tests
- Collapsible sections, outline, focus mode, time left, resume where you stopped
- Sortable tables, and one-click copy of a table into a spreadsheet
- Mermaid diagrams and KaTeX maths, themed to match and lazy-loaded
- Callouts, task lists, footnotes, definition lists, front-matter chips, highlighted code
- Find (⌘F), command palette (⌘K), keyboard navigation

**Files**
- Single files, whole folders with working relative links and images, drag and drop (one or many)
- Back and forward between documents, live reload on change (Chromium)
- Print or save as PDF in the current theme
- Installable PWA that works offline and opens `.md` files on supporting browsers

## Privacy and security

Files are read locally and never sent anywhere: there is no backend, analytics or telemetry.

- **Remote images are blocked by default**, because loading one tells its server you opened the file. Click one to load it, or allow them in *Appearance → Reading and privacy*.
- Settings, highlights and recent documents live in your browser's `localStorage` / IndexedDB. To re-open them, the text of pasted notes and of files your browser can't keep a handle to is stored there too. Turn off *Remember recent documents* to clear the list.
- Rendered Markdown is sanitised with [DOMPurify](https://github.com/cure53/DOMPurify), and the production build ships a strict Content-Security-Policy (`script-src 'self'`). Mermaid runs in `strict` mode and diagrams are displayed as images.

## Browser support

| | Chrome / Edge / Brave | Firefox / Safari |
|---|---|---|
| Open files, drag and drop, paste | yes | yes |
| Open a whole folder | yes (File System Access API, read-only) | yes (via folder upload, no live reload) |
| Remember folder between visits | yes | no |
| Live reload on change | yes | no |
| Install as app, "Open with" | yes | partial |

## Keyboard shortcuts

| Key | Action |
|---|---|
| ⌘/Ctrl + K | Command palette |
| ⌘/Ctrl + O | Open a file |
| ⌘/Ctrl + V | Read the clipboard |
| ⌘/Ctrl + F | Find in document |
| ⌘/Ctrl + P | Print / save as PDF |
| ⌘/Ctrl + B | Toggle sidebar |
| ⌘/Ctrl + `+` / `-` | Text size |
| J / K | Next / previous heading |
| O | Fold or unfold the current section |
| 1 – 5 | Highlight the selected text |
| / | Find in document |
| F | Focus mode |
| ? | Show all shortcuts |
| Esc | Close the current popover or dialog |

## Run locally

Requires Node 20.19+.

```bash
npm install
npm run dev
```

```bash
npm test         # unit tests
npm run build    # static site in dist/
npm run preview  # serve dist/ locally
```

Append `?sample` to the URL to open the built-in demo report directly.

## Deploy

`npm run build` produces plain static files in `dist/` with relative URLs, so any static host works. It must be served over HTTPS (or localhost) for the service worker and file APIs.

**Vercel:** import the repository at [vercel.com/new](https://vercel.com/new) and deploy. The framework, build command and output directory are detected automatically; `vercel.json` adds security and caching headers. Every push to `main` then redeploys.

## Project layout

```
src/
  main.js          app orchestration, shortcuts, drag-drop, live reload
  markdown.js      markdown-it pipeline + DOMPurify
  math-plugin.js   $…$ / $$…$$ / \(…\) / \[…\] support
  reader.js        mounts a document: sections, callouts, code blocks, outline data
  docs.js          files, folders, recents, relative-link resolution
  rich.js          lazy Mermaid + KaTeX rendering
  highlights.js    highlights + notes     anchor.js  re-locates them after edits
  changes.js       what changed since last read
  search.js        find in document       find-core.js  matching across formatting
  foldersearch.js  search inside files    tables.js  sort + copy   focus.js  focus mode
  sidebar.js palette.js settingsPanel.js welcome.js background.js
  styles/          themes, base UI, reader typography, print
public/            icons, sample.md, pre-paint theme script
tests/             vitest
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md), including how to add a theme.

## License

[MIT](LICENSE)
