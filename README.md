# Marmotte.DesignSystem

The shared visual language of Marmotte websites, extracted from [Marmotte.Devops](https://github.com/rflechner/Marmotte.Devops). Use the [visual guide](index.html) to inspect the palette and components, and the [starter preview](examples/starter.html) to try the landing page template.

## Start a site

1. Copy the entire `kit/` directory into the static files served by your site. In an ASP.NET Core or Blazor project this can be `wwwroot/kit/`.
2. Copy `kit/starter.html.txt` next to the copied `kit/` directory as `index.html`. The Starter preview also offers a download as `index.html`.
3. Replace the product suffix, navigation and page content. The CSS and artwork load from relative URLs, including when the site is served under a project subpath.

To preview this repository from its root, run `python -m http.server 8000` and open <http://localhost:8000/>. The examples use plain HTML and CSS and require no build step.

## Use in an existing page

Load the stylesheet in the document head and put `mm-site` on the body or a wrapper around the Marmotte content. For an existing theme that needs only the custom properties, load `kit/tokens.css` directly.

```html
<link rel="stylesheet" href="./kit/marmotte.css">
```

```html
<main class="mm-site">
  <section class="mm-container mm-section">
    <p class="mm-eyebrow">Developer tools</p>
    <h1>Marmotte<span class="mm-accent">.Tools</span></h1>
    <div class="mm-actions">
      <a class="mm-button mm-primary" href="/docs/">Read the docs</a>
    </div>
  </section>
</main>
```

## Visual language

| Element | Convention |
| --- | --- |
| Wordmark | Place the original mascot to the left of “Marmotte” and set the project suffix in gold. Give the image an empty alt attribute when adjacent text names the brand. |
| Mascot | Keep its proportions, transparent background, turquoise fur and red scarf. Use the larger artwork in the hero with room around its silhouette. |
| Colour | Use forest for the page, teal for primary actions, gold for the wordmark suffix and keyboard focus. On cream, use ink for body copy and pine for accents. |
| Typography | Use the system sans-serif stack for UI and headings. Use the monospace stack for code, filenames and token values. |
| Layout | Put section backgrounds edge to edge with content inside an mm-container. Use mm-split for a two-column hero and mm-paper with mm-columns for editorial sections. Both grids stack on narrow screens. |
| Actions | Use one filled primary action per group. Pair it with an outlined secondary action. Use links for navigation and native buttons for operations. |
| Code | Wrap a pre/code block in mm-window and give it a filename or descriptive caption with mm-bar. Long samples scroll inside the window. |

## Artwork and tokens

Use the same-origin SVG sprite via a symbol reference. Available symbols are github, code, layers, branch, box, terminal, stopwatch and mountain, each prefixed with `icon-`. Place an accessible label on icon-only controls.

```html
<svg class="mm-icon" aria-hidden="true">
  <use href="./kit/assets/icons.svg#icon-terminal"></use>
</svg>
```

The hero loads the contour artwork automatically. Both it and the mascot can also be used independently. All colour, font and layout token names are listed in [tokens.css](kit/tokens.css). Override tokens on a site wrapper to adjust layout, for example:

```css
.my-project { --mm-measure: 72rem; }
```

Keep the [BSD 3-Clause license](LICENSE) with redistributed copies.

## GitHub Pages cache

The Pages workflow adds the deployment commit SHA to local CSS and JavaScript URLs in the generated site, including stylesheet and module imports. Browsers can keep caching assets, but fresh HTML points to the new revision. The source toolkit and its relative paths are unchanged for Go, Rust, and other hosts.

## Layout

The [Stack Panel catalogue](examples/layout.html) shows how to arrange children in a column or responsive rows with `<mm-stack>`. It needs no JavaScript and is included in `kit/components.css`; load `kit/stack.css` for the layout alone. See [the layout reference](docs/web-controls.md#stack-panel) for attributes and spacing.

## Typography

See the [typography catalogue](examples/typography.html) for live specimens and copyable HTML. Load the optional [typography stylesheet](kit/typography.css) and use `class="mm-type"` around semantic text inside `.mm-site`. It styles headings, prose, lists, quotations, links, and technical text without changing the existing UI. No JavaScript is needed.

## Web Components

The [component catalog](examples/components.html), [interactive Data Grid](examples/data-grid.html), and [Date & Time examples](examples/date-time.html) are static pages. See the [Web controls reference](docs/web-controls.md) for markup, state and events. No bundler, package restore, framework or server-side runtime is required. Serve the `kit/` files from Go, Rust or any other HTTP server and use the same markup:

```html
<link rel="stylesheet" href="./kit/components.css">
<script type="module" src="./kit/components.mjs"></script>
```

Serve `.mjs` as JavaScript (for example `text/javascript`), use paths relative to your mount point, and serve the site over HTTPS in production for browser APIs such as clipboard copy. Keep the native HTML content inside each element where shown in the catalog; the components enhance it in the light DOM.

| Group | Elements |
| --- | --- |
| Identity and content | `mm-wordmark`, `mm-button`, `mm-card`, `mm-badge`, `mm-code-window`, `mm-alert` |
| Interaction and feedback | `mm-text-field`, `mm-tabs`, `mm-dialog`, `mm-empty-state`, `mm-progress`, `mm-slider`, `mm-spinner`, `mm-toast-region` |
| Selection and data | `mm-select`, `mm-multi-select`, `mm-checkbox`, `mm-radio-group`, `mm-data-grid` |

### Data Grid

Load `kit/data-grid.css` and import `kit/data-grid.mjs` when you need the grid. Give the component a unique `rowKey` function and a column definition for each field. Sort/filter on the raw value, not on the visible badge, link or control. The example uses a fake provider with 10,000 rows and ten rows per page to exercise all 1,000 pages.

```js
grid.configure({
  caption: 'Build runs',
  rowKey: item => item.id,
  items: [{ id: 1, project: 'Marmotte.Devops', status: 'Passed' }],
  columns: [
    { key: 'project', header: 'Project', rowHeader: true, sortable: true, searchable: true },
    { key: 'status', header: 'Status', sortable: true, render: ({ value }) => {
      const badge = document.createElement('mm-badge');
      badge.setAttribute('tone', value === 'Passed' ? 'success' : 'neutral');
      badge.textContent = value;
      return badge;
    } },
  ],
});
```

- A read renderer may return a DOM node, a string, or nothing. An editor returns an `HTMLElement`; call `setValue(newValue)` from its event handler to update the draft. Bind long-lived listeners to the cell's `signal` so they are cleaned up on rerender.
- For inline editing, use `editable: true` or define an `edit` renderer on a column and provide `save({ key, draft, original, signal })`. Return `{ item }` for a successful save, or `{ errors: { columnKey: 'Message' } }` to keep editing. Optional `validate` returns the same field errors before saving. For nested mutable data, provide `cloneDraft` and a column-level `setValue(draft, value)` returning a new draft.
- Use `itemsProvider(query, signal)` instead of `items` for a remote source. Return `{ items, totalCount }` after filtering, sorting and paginating. `query.pageIndex` is zero-based; `query.pageSize`, `query.sort`, `query.search` and `query.filters` are sent together. Abort stale fetches with the provided signal. The grid does not re-sort or re-filter a remote page. If loading fails after a successful result, the visible controls return to that result and its rows become read-only. Retry requests the failed query, while Reload previous results refreshes the visible query.
- The grid uses a semantic table. Desktop pagination shows at most seven numbered/ellipsis slots and a jump field. Narrow containers show compact previous/current/next controls without dropping the jump field. Editing is explicit: save or cancel before changing the view.

### Verify locally

Run the pure grid tests with `node --test tests/grid-model.test.mjs`. For browser verification, serve the repository over local HTTP, install Playwright and its Chromium in your development environment, and run `node --test tests/*-browser.test.mjs`. Set `MARMOTTE_TEST_URL` to the hosted directory with a trailing slash (default `http://localhost:8000/`). To use an existing compatible Chromium binary, set `CHROMIUM_PATH`. These tools are only needed for contributors running tests; the kit and demos have no runtime package dependencies.

### Markdown Viewer

Try the [document and chat demos](examples/markdown.html). Load `kit/markdown-viewer.css` and `kit/markdown-viewer.mjs` to use `<mm-markdown>`. It renders Markdown locally and follows your reading position in a clickable outline. See the [usage and rendering policy](docs/web-controls.md#markdown-viewer).

### Side Navigation

See the [navigation demo](examples/navigation.html) for a desktop sidebar that becomes a mobile hamburger drawer. Load `kit/side-nav.css` and `kit/side-nav.mjs`, and see the [integration notes](docs/web-controls.md#side-navigation).

The [example catalogue](examples/components.html) shares one responsive menu across its demo pages. After changing categories or links, run `python3 scripts/sync-example-navigation.py` and commit the regenerated HTML. The static links also work without JavaScript. The Guide, Examples and Starter share the global header. The downloadable starter template stays independent.

### Image Carousel

See the [carousel demo](examples/carousel.html). Load `kit/carousel.css` and `kit/carousel.mjs`, and place figures inside the viewer’s `data-carousel-track` element. Slides can be reached by touch, keyboard, or buttons. The carousel does not auto-play and falls back to a normal list without JavaScript.

## Integrations

See [Integrations](integrations/) for the Razor class library and Blazor
catalogue on this branch. The common browser toolkit stays under `kit/`.
