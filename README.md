# <img src="public/favicon.svg" alt="" width="32" height="32"> GraphSnap

Paste the input of a graph problem, see it drawn, and run graph algorithms on it step by step. Everything happens in your browser: there is no account and no server, and your graphs never leave your computer.

**Open it: <https://dyzets.github.io/graph-snap/>**

![Typing a graph in CP format, making it directed, then running Tarjan's algorithm on it step by step until each strongly connected component has its own color](docs/demo.gif)

## What you can do

- **Paste competitive-programming input.** Edge lists with an `n m` header, an `n` header for trees, or no header; numbered from 0 or 1; with or without weights. GraphSnap detects all of this and shows what it detected, and each guess can be overridden with one click. Lines it cannot read are marked, and the rest is still drawn.
- **Draw and edit on the canvas.** Add nodes and edges, set weights, labels and colors, drag nodes and pin them in place. The text and the drawing always stay in step, and one undo history covers both.
- **Run algorithms step by step.** Go forward, go back, jump to any step, or press play. The current line of pseudocode, the queue, stack or heap, and tables such as `dist[]` are shown at every step, and every state on the canvas has a mark besides its color (dashed, thicker, outlined).
- **Share a graph with a link.** The graph travels inside the link itself, after the `#`, so it is never sent to any server.
- **Export** a picture of the graph as PNG or SVG, with the marks of a run at the current step, or the whole graph as JSON.
- **Import** a tree from a parent list, or a graph from an adjacency matrix.
- **Present** a run to a class: a larger view with the editing parts hidden.
- **Work offline.** After the first visit, the app works without a network.

Light and dark themes follow your system and can be switched by hand. Graphs of up to 2,000 nodes and 10,000 edges are accepted.

## Privacy

- Graphs are kept in your browser's storage and in links you choose to share. A shared link holds the graph after the `#`, which browsers never send to the server.
- No cookies and no third-party scripts.
- GraphSnap counts visits and algorithm runs with [GoatCounter](https://www.goatcounter.com/), which uses no cookies. Only the page path or the name of the algorithm (such as `run:dijkstra`) is sent, never anything about your graph, and nothing at all while a link's graph is still in the address bar.

## How it is built

TypeScript (strict) and React, built with Vite and deployed to GitHub Pages as a static site. The canvas is SVG laid out with d3-force; the text box is CodeMirror 6; state lives in Zustand stores; algorithms and importers run in Web Workers through Comlink.

### Layers

```
src/
  core/        Graph, Layout, commands, validation, CP text parsing and writing
  algorithms/  one file per algorithm, as a pure generator of step events
  importers/   CP text, parent list, adjacency matrix, behind one interface
  player/      turns step events into what is shown at each step
  share/       links, saved graphs and the versioned GraphJSON format
  store/       the editor store: the one source of truth, with undo and redo
  workers/     run algorithms and importers off the main thread
  ui/          React components, the canvas, the text box, the player panel
```

Each layer may only import from the layers listed for it, and ESLint enforces this:

| Directory                             | May import                           |
| ------------------------------------- | ------------------------------------ |
| `core/`                               | nothing in `src/`                    |
| `algorithms/`, `importers/`, `share/` | `core/`                              |
| `player/`                             | `core/`, types from `algorithms/`    |
| `store/`                              | `core/`, `share/`                    |
| `workers/`                            | `core/`, `algorithms/`, `importers/` |
| `ui/`                                 | everything above                     |

Everything but `store/`, `workers/` and `ui/` runs in plain Node, with no DOM or React.

### How the pieces fit

- **One source of truth.** The store holds the graph and the node positions, kept apart: a `Graph` holds structure and style, a `Layout` holds where each node is. The canvas, the text box, the player and sharing only read from the store.
- **Every edit is a command.** Adding a node, typing in the text box, or importing a graph sends a command that returns a new, immutable state and knows how to undo itself. Undo and redo are a stack of these commands; consecutive keystrokes merge into one entry.
- **Algorithms are pure generators.** `run()` yields a list of events (each step starts with a `step` event) with no I/O, clock or randomness, so the same graph always gives the same steps. It runs to the end in a worker, and only the events come back.
- **The player replays events.** What is shown at a step is a pure function of the events up to that step. Going back takes the nearest snapshot (one every 50 events) and replays from there, so no step needs its own undo.
- **Open for extension.** An algorithm is one file plus one line in `src/algorithms/registry.ts`; an importer is one file plus one entry in `src/importers/registry.ts`. Neither needs a change to the UI: the algorithm picker and the "Import from…" menu are built from the registries.
- **Links stay readable.** Links and saved graphs use a versioned `GraphJSON` format. A change to it adds a migration, and fixtures of old links are kept so that they still open.

## Feedback

Found a bug or missing something? [Open an issue](https://github.com/dyzets/graph-snap/issues/new), or use **Report a problem** at the bottom of the app.

## Development

Needs Node 26 (see `.nvmrc`).

```bash
npm install
npm run dev            # dev server
npm run typecheck      # tsc --noEmit
npm run lint           # ESLint, including the layer rules
npm test               # unit and property tests
npm run test:nightly   # property tests with 10,000 graphs per algorithm
npm run e2e            # Playwright on Chromium, Firefox and WebKit
npm run build          # production build into dist/
npm run size           # main JS against its 300 KB gzip budget
npm run lighthouse     # first page load on simulated 4G (after a build)
```

Before the first `npm run e2e`, install the browsers with `npx playwright install`.

### Testing

- **Independent oracles.** Every algorithm is checked against a reference that works differently (Bellman–Ford for Dijkstra, Floyd–Warshall for BFS, a transitive closure for Tarjan, a spanning-forest weight found without a DSU or heap for Kruskal and Prim) on random graphs from fast-check: 500 per algorithm on every push, 10,000 every night.
- **Steps, not only answers.** Replaying all events must give the algorithm's result, and jumping to a step through snapshots must show the same as stepping there one by one. Hand-worked traces on small graphs are checked step by step in the browser.
- **Importer contract.** Every importer passes one shared suite: valid graphs, known messages, rejection only by its own error type, cancellation.
- **In the browser.** Playwright runs the app on Chromium, Firefox and WebKit, checks every main screen with axe (WCAG 2.2 A and AA, in both themes), checks that opening a link and running an algorithm sends nothing about the graph, and that the app works offline.
- **Speed.** CI fails if the main JS is over 300 KB gzip or if the first page load (Largest Contentful Paint, simulated 4G) takes more than 2 seconds.

CI runs all of this on every pull request, and deploys to GitHub Pages only when everything on `main` is green.

## License

[MIT](LICENSE). The bundled fonts, Inter and JetBrains Mono, keep their own license, the [SIL Open Font License](src/ui/fonts/). The license texts of everything the site contains are deployed with it, under `licenses/`.
