# Marmotte.DesignSystem

The shared visual language of Marmotte websites, extracted from [Marmotte.Devops](https://github.com/rflechner/Marmotte.Devops). Use the [visual guide](index.html) to inspect the palette and components, and the [starter page](examples/starter.html) for a complete landing page.

## Start a site

1. Copy the entire `kit/` directory into the static files served by your site. In an ASP.NET Core or Blazor project this can be `wwwroot/kit/`.
2. Copy `examples/starter.html` next to the copied `kit/` directory as `index.html`. Change its `../kit/` references to `./kit/`.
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
