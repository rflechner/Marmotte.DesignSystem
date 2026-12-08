# Web controls

Load `components.css` (it includes the original kit stylesheet) and
`components.mjs` as a module. The [live catalogue](../examples/components.html)
uses real links, buttons and form controls as the children of custom elements.
Keep those children in your markup for no-JavaScript and before-upgrade use.
Custom-element attributes use Boolean presence semantics: `disabled="false"`
is still disabled; remove the attribute instead.

## Selection

```html
<mm-select>
  <label for="platform">Platform</label>
  <select id="platform" name="platform" required>
    <option value="">Choose a platform</option>
    <option value="linux">Linux</option>
    <option value="windows">Windows</option>
  </select>
</mm-select>
<mm-multi-select selected-label="{count} selected">
  <fieldset>
    <legend>Runners</legend>
    <label><input type="checkbox" name="runner" value="linux"> Linux</label>
    <label><input type="checkbox" name="runner" value="windows"> Windows</label>
  </fieldset>
</mm-multi-select>
```

- A single native select upgrades to a keyboard-operable select-only combobox and
  stays the source of the submitted form value. The original form control remains
  usable when JavaScript is unavailable. Already-native multiple, sized and
  optgroup selects remain native rather than losing their behavior.
- An empty placeholder option allows an optional choice to be cleared. Use
  `required` for a mandatory actual selection. Supply `[data-help]` and
  `[data-error]` when you have help or validation copy; a visible error is
  associated with the control on enhancement.
- Read or assign `value` on `mm-select` and `values` (an array) on
  `mm-multi-select`. User selection raises the native change on the underlying
  control and additionally `mm-select-change` (`{ value }`) or
  `mm-multi-select-change` (`{ values }`). Assigning a value is silent.
- Native checkboxes submit repeated values under the same name; read them with
  `FormData.getAll("runner")`. Give options unique values. Both menus use the same
  joined field-and-list anatomy. The panel overlays nearby content without
  moving it and opens above the field when there is more room there. Use
  `--mm-select-z-index` to fit the surrounding stacking order. An ancestor
  that clips overflow can also clip the panel. The multiple-choice list stays
  open when an option is checked. Escape closes without changing the saved
  selection.
- Wrap a label and native checkbox in `mm-checkbox`. The Boolean
  `indeterminate` attribute indicates a mixed aggregate, not a third submitted
  value. Use a fieldset and legend inside `mm-radio-group`; give each distinct
  group its own radio name (also within the same form).

## Slider and spinner

```html
<mm-slider>
  <div class="mm-slider-heading">
    <label for="parallelism">Parallel jobs</label>
    <span data-slider-value hidden></span>
  </div>
  <input id="parallelism" name="parallelism" type="range" min="1" max="16" step="1" value="4">
</mm-slider>
<mm-spinner role="status">Loading build logs…</mm-spinner>
```

- The slider keeps the real range input, its native events, keyboard/touch
  interaction, and form submission. The visible value updates after user input
  and form reset; assistive technology reads the value from the input itself.
  Read or assign `slider.value` as a string like the input's value. Assigning
  it does not dispatch events. If writing directly to the input in JavaScript,
  call `slider.refresh()` to update the readout.
- Use a spinner when progress is unknown; use `mm-progress` when you can
  measure it. Supply meaningful status text: it stays visible with reduced
  motion or without JavaScript. For a live announcement, mount the status
  region first, then update its text when loading begins. Hide or remove the
  spinner when loading ends.

## Actions, disclosure, and feedback

| Element | Child markup and behavior |
| --- | --- |
| `mm-wordmark` | Provide an optional native link with class `mm-brand` and decorative image. With no supplied child, `product` and optional `href` create the brand after upgrade. |
| `mm-button` | Wrap a real `button`; specify `type="submit"` explicitly. Variants: `primary`, `secondary`, `danger`. Adding `busy` blocks activation and keeps the label. Use a native anchor for navigation. |
| `mm-card` / `mm-badge` / `mm-alert` / `mm-empty-state` | Supply readable content. Use `variant="paper"` on a Card, and `tone` on badges and alerts. Alerts do not announce by default; for dynamic content, opt into `announce="polite"` or `announce="urgent"` only when warranted. |
| `mm-code-window` | A `pre > code` is the copy source. Use `caption` or author the `.mm-bar` heading. The `copyable` attribute adds copy; a denied clipboard leaves the text selectable without unnecessary markup. |
| `mm-text-field` | Include a label and input or textarea, plus optional `[data-help]` and visible `[data-error]`. |
| `mm-tabs` | Put buttons with `data-tab="id"` inside a named `[data-tab-list]` and pair them with children using `data-tab-panel="id"`. Hide the list in initial HTML for no-JavaScript mode, leaving the sections visible. Arrow keys move focus; Enter or Space selects. `selected` is the initial ID; `select(id)` selects and `mm-tab-change` supplies `{ id }`. |
| `mm-dialog` | Include a native `dialog`, a title marked `data-dialog-title`, an optional `[data-dialog-open]` button, and at least one dismiss button marked `data-dialog-close="reason"`. Call `show()` and `close(reason)` programmatically. `mm-dialog-close` supplies `{ reason }`. |
| `mm-progress` | Use a labeled native `progress` where possible. Set `value` and optional `max` on the host for managed progress; omit value on both elements for indeterminate progress. |
| `mm-toast-region` | After upgrade, `show({ message, tone, dismissible })` adds a non-expiring notification. Use persistent inline feedback for important errors. |

Components do not require a framework or build step. Project-specific markup templates
and framework wrappers are not part of this Web library.

## Date and time

The [Date & Time example page](../examples/date-time.html) demonstrates years,
whole months, calendar dates, times, local date-times, and a range for each.
For these controls, serve `kit/date-picker.css` (it includes the base component
styles) and load `kit/date-picker.mjs` as a module.

- Wrap the labeled native field in `mm-date-picker`. Use a numeric input
  bounded to whole years, or a `date`, `time`, or `datetime-local` input.
  These fields retain their standard form values. Set bounds,
  precision and `required` on the native controls.
- Dates and local date-times use the Marmotte calendar by default, with an
  ISO date text field and a separate native time field for date-times. The
  calendar opens over the page, supports arrow keys, Home/End, Page Up/Down
  (Shift to change the year), Enter, and Escape. Click the displayed year to
  choose from twelve nearby years. In this view, use the arrows to move
  between years or Page Up/Down to browse groups. Choosing a year keeps the
  displayed month and does not commit a date. Transitions respect the
  operating system's reduced-motion preference. Set `calendar="native"` or
  assign `picker.calendar = "native"` to use the browser picker instead.
  Assign `"marmotte"` to switch back. Completed values survive the switch.
  The original native control remains the submitted field and works without
  JavaScript. The Date & Time demo toggles the property with a checkbox.
- Set `calendar-trigger="icon"` on a date or local date-time picker to show
  the Marmotte calendar button inside the date field instead of beside it.
  The icon remains an accessible button: use Tab and Enter or Space to open
  it, or click or tap it. Clicking the editable text does not open the picker.
  In native mode, the browser provides its own date control.
- Use `disabled-dates="2026-12-25 2026-12-26"` or assign an array of ISO
  dates to `picker.disabledDates`. The calendar dims these dates and skips
  them in keyboard navigation. Manual entry and native mode still reject the
  unavailable value at form validation, but the native calendar cannot mark
  individual dates as disabled. Set `disabled-dates-message` for localized
  validation copy. This applies to date and local date-time pickers, including
  range endpoints; it does not prohibit a range from spanning an unavailable
  day. Always check availability on the server. After editing a native input
  directly in JavaScript without events, call `picker.refresh()`.
- For a whole month, set `precision="month"` and supply a numeric
  `[data-date-year]` field and a `[data-date-month]` select with values
  `01` to `12`. The two named fields submit separately. The picker's
  read-only `value` also provides a combined `YYYY-MM` when both are valid.
- A `mm-date-range` contains two pickers with the same precision, marked
  `data-range-start` and `data-range-end`. Provide a `[data-range-error]`
  element with a unique ID and `role="status"`, and connect it to the first
  end control with `aria-describedby`. The enhancer uses that control's
  custom validity for reversed ranges. Equal endpoints are valid. Localize
  the ordering message using `error-message`; call `range.refresh()` after
  setting values directly in JavaScript without events.
- Time-only ranges are same-day. Use a date-time range when crossing
  midnight. A local date-time carries no offset or timezone; if treating it
  as a real instant, collect the timezone separately and resolve it on the
  server. Do not convert a date-only value to a timestamp to represent a day.
- With JavaScript disabled, normal native fields still submit, but
  cross-field validation only happens on the server. Always validate
  range ordering, field bounds, and business rules at the receiving endpoint.

## Stack Panel

Use the CSS-only `mm-stack` element to arrange existing HTML without wrappers
or a layout module. It is included via `kit/components.css`; `kit/stack.css`
can also be loaded alone. The [layout examples](../examples/layout.html) use
both directions with reusable HTML.

- `orientation="vertical"` (default) stacks children in one column.
  `orientation="horizontal"` arranges equal-width items and wraps as needed,
  based on container width rather than fixed device breakpoints.
- `gap` accepts `none`, `xs`, `sm`, `md` (default), `lg`, or `xl`:
  0, 0.25, 0.5, 0.75, 1.25, and 2rem respectively.
  Vertical stacks take care of direct children's block margins; set
  `space-before` to one of the gap values on a child to replace the preceding
  space. The first visible child does not get a leading gap.
- For horizontal stacks, `columns="1"` through `columns="8"` sets the
  maximum per row. `min-item="compact|regular|wide"` sets a minimum target width
  of 8, 12 (default), or 16rem. Both constraints can be combined or used alone.
  If even one item would be too wide, it shrinks to the container.
- For non-standard values, set `--mm-stack-gap` or `--mm-stack-item-min` in
  CSS. Keep semantic HTML inside each layout item; layout does not change DOM
  or keyboard order.

## Markdown Viewer

Load `kit/markdown-viewer.css` and `kit/markdown-viewer.mjs`. For the full Marmotte theme, place the viewer in `.mm-site` and load `kit/components.css` as shown in the [demo](../examples/markdown.html). The source is Markdown, not HTML:

```html
<mm-markdown id="release" toc-depth="3" toc-label="On this page">
  <pre data-markdown># Release guide

## Preparation

## Publish</pre>
</mm-markdown>
```

Escape Markdown when embedding it into HTML from a server template; for dynamically received text prefer `viewer.markdown = text`. A `pre[data-markdown]` remains readable without JavaScript. The outline only appears when it has at least two entries.

- **Page mode** (default): sticky outline on the right, folding into a disclosure at narrow container widths. Give the viewer a stable, unique `id` for shareable heading anchors. Provide a host ID per document, not per heading.
- **Compact mode** (`mode="compact"`): collapsed outline with the current title in the button. Jumps use the nearest scrollable ancestor without changing the address. Keyboard activation focuses the heading, and Escape closes the outline and returns focus to its button.
- **Depth** (`toc-depth="1"` to `"6"`, default `"6"`) limits which heading levels show in the outline; the rendered headings keep their original levels. Use `toc-label` to localize or distinguish the navigation label.
- **Streaming**: set `.markdown` to the accumulated response as chunks arrive. Updates are batched per animation frame and preserve the unchanged rendered prefix; they do not automatically scroll to the end. The application still controls its chat's auto-follow behavior.
- **Offsets**: use `--mm-markdown-scroll-offset` to adjust the landing space for heading jumps, `--mm-markdown-sticky-top` for a fixed toolbar, and `--mm-markdown-z-index` when coordinating overlays.

The vendored [markdown-it](https://github.com/markdown-it/markdown-it) parser supports CommonMark plus tables and strikethrough. The parser runs in the browser, with raw HTML disabled, no automatic linkification, and no remote image requests (image syntax renders only its alt text). Rendering doesn't fetch a document; passing Markdown from a URL is the application's responsibility. The bundled ESM is the upstream browser distribution with its source-map reference removed; see `kit/vendor/markdown-it.LICENSE` for notices.

## Side Navigation

Load `kit/side-nav.css` and `kit/side-nav.mjs`. Place one semantic `nav` directly inside `mm-side-nav`. For a two-column layout without custom CSS, use `mm-side-layout` with that sidebar followed by one content element:

```html
<mm-side-layout>
  <mm-side-nav label="Project menu">
    <nav aria-label="Project">
      <a href="/overview" aria-current="page">Overview</a>
      <a href="/settings">Settings</a>
    </nav>
  </mm-side-nav>
  <main>Project content</main>
</mm-side-layout>
```

- **Wide screens:** sidebar is visible and sticky; the optional layout reserves a column. **Narrow screens:** the hamburger opens the same navigation in a modal drawer above the page. The background cannot be interacted with while open. In the layout helper the trigger stays within reach while the content scrolls.
- **Configuration:** default breakpoint is a viewport width of `48rem`. Set `breakpoint="900"` to override it in pixels (320–2400). Set `side="end"` to use the trailing edge instead of the leading edge. Set `label` and `close-label` to localize the controls. Apply `aria-current="page"` or `aria-current="location"` to the appropriate link from your application.
- **Styling:** `--mm-side-width` changes the desktop column, `--mm-side-drawer-width` the mobile panel, `--mm-side-sticky-top` the sticky top offset and `--mm-side-layout-gap` the layout spacing. The sidebar can also be used without the layout helper.
- **Dismissal:** a normal link, Escape, the close button or an outside tap closes the drawer. Same-page links focus the target. Opening and resizing keep only one set of links, and the entrance animation respects reduced motion.
- **Fallback:** without JavaScript or native dialog support, the original navigation links remain visible and usable in the page.

See the [live demo](../examples/navigation.html).
