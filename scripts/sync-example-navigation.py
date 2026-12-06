"""Synchronize static global and example navigation without changing page content."""
import argparse
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from posixpath import relpath
import re

ROOT = Path(__file__).resolve().parents[1]
PAGES = ("components", "data-grid", "date-time", "layout", "navigation", "typography", "markdown", "carousel")
START = "    <!-- example-navigation:start -->"
END = "    <!-- example-navigation:end -->"
SITE_START = "  <!-- site-navigation:start -->"
SITE_END = "  <!-- site-navigation:end -->"
SITE = [("Guide", "index.html"), ("Examples", "examples/components.html"), ("Starter", "examples/starter.html")]


def links(page, *items):
    return [(label, f"./{page}.html#{anchor}") for label, anchor in items]


MENU = [
    ("All components", "./components.html"),
    ("Controls & feedback", [
        ("Inputs & selection", links("components", ("Text field", "field-heading"), ("Single select", "single-heading"),
         ("Multi select", "multi-heading"), ("Checkbox", "checkbox-heading"), ("Radio group", "radio-heading"),
         ("Slider", "slider-heading"))),
        ("Actions & containers", links("components", ("Button", "button-heading"), ("Card", "card-heading"),
         ("Tabs", "tabs-heading"), ("Dialog", "dialog-heading"))),
        ("Status & messages", links("components", ("Badge", "badge-heading"), ("Alert", "alert-heading"),
         ("Progress", "progress-heading"), ("Spinner", "spinner-heading"), ("Toast", "toast-heading"),
         ("Empty state", "empty-heading"))),
    ]),
    ("Date & time", [
        ("Calendar overview", "./date-time.html"),
        *links("date-time", ("Native or custom mode", "calendar-mode-heading")),
        ("Single values", links("date-time", ("Year", "single-year-title"), ("Whole month", "single-month-title"),
         ("Day picker", "single-date-title"), ("Time only", "single-time-title"), ("Date & time picker", "single-datetime-local-title"))),
        ("Periods", links("date-time", ("Year period", "range-year-title"), ("Month period", "range-month-title"),
         ("Day period", "range-date-title"), ("Time window", "range-time-title"), ("Period with times", "range-datetime-local-title"))),
    ]),
    ("Data grid", "./data-grid.html"),
    ("Layout & navigation", [
        ("Stack panel", "./layout.html"),
        *links("layout", ("Responsive rows", "rows"), ("Vertical spacing", "column")),
        ("Side navigation", "./navigation.html"),
        *links("navigation", ("Integration", "integration")),
    ]),
    ("Content & typography", [
        ("Typography", "./typography.html"),
        ("Markdown viewer", "./markdown.html"),
        ("Image carousel", "./carousel.html"),
        *links("markdown", ("Long document", "article-demo"), ("Chat response", "chat-demo")),
        *links("components", ("Wordmark", "wordmark-heading"), ("Code window", "code-heading")),
    ]),
    ("Visual guide", "../index.html"),
    ("Starter template", "./starter.html"),
]


def has_page(items, route):
    return any(has_page(node, route) if isinstance(node, list) else node == route for _, node in items)


def menu_html(items, route, depth):
    indent = " " * depth
    lines = [indent + '<ul role="list">']
    for label, node in items:
        label = escape(label)
        if isinstance(node, list):
            opened = " open" if has_page(node, route) else ""
            lines.extend([f"{indent}  <li><details{opened}>", f"{indent}    <summary>{label}</summary>",
                          *menu_html(node, route, depth + 4), f"{indent}  </details></li>"])
        else:
            current = ' aria-current="page"' if node == route else ""
            href = node[len(route):] if node.startswith(route + "#") else node
            lines.append(f'{indent}  <li><a href="{escape(href, quote=True)}"{current}>{label}</a></li>')
    return [*lines, indent + "</ul>"]


def render(page):
    return "\n".join([START, '    <mm-side-nav label="Examples" breakpoint="960">',
                     '      <nav class="mm-example-menu" aria-label="Example catalogue">',
                     *menu_html(MENU, f"./{page}.html", 8),
                     '      </nav>', '    </mm-side-nav>', END])


def site_header(path):
    directory = path.parent.relative_to(ROOT).as_posix()
    relative = lambda target: escape(relpath(target, directory), quote=True)
    name = path.relative_to(ROOT).as_posix()
    section = "Starter" if name == "examples/starter.html" else "Examples" if directory != "." else "Guide"
    links = []
    for label, target in SITE:
        current = (' aria-current="page"' if name == target else ' aria-current="true"') if section == label else ''
        links.append(f'      <a href="{relative(target)}"{current}>{label}</a>')
    return "\n".join([
        SITE_START, '  <header class="mm-header mm-container mm-site-header">',
        f'    <a class="mm-brand" href="{relative("index.html")}"><img src="{relative("kit/assets/marmotte-mascot.png")}" alt=""><span>Marmotte<strong>.DesignSystem</strong></span></a>',
        '    <nav class="mm-site-nav" aria-label="Design system">', *links, '    </nav>', '  </header>', SITE_END,
    ])


def replace_block(source, path, start, end, markup):
    rendered, count = re.subn(re.escape(start) + r".*?" + re.escape(end),
                              lambda _: markup, source, flags=re.DOTALL)
    if count != 1:
        raise ValueError(f"Expected one {start.strip()} block in {path.name}")
    return rendered


class Ids(HTMLParser):
    def __init__(self):
        super().__init__()
        self.values = set()

    def handle_starttag(self, tag, attrs):
        self.values.update(value for key, value in attrs if key == "id")


def validate(items):
    for _, node in items:
        if isinstance(node, list):
            validate(node)
            continue
        path, _, anchor = node.partition("#")
        source = (ROOT / "examples" / path).read_text(encoding="utf-8")
        if anchor:
            parser = Ids()
            parser.feed(source)
            if anchor not in parser.values:
                raise ValueError(f"{path} has no #{anchor}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="fail if the checked-in pages are out of date")
    args = parser.parse_args()
    validate(MENU)
    stale = []
    paths = [ROOT / "index.html", ROOT / "examples" / "starter.html"]
    paths.extend(ROOT / "examples" / (page + ".html") for page in PAGES)
    for path in paths:
        before = path.read_text(encoding="utf-8")
        after = replace_block(before, path, SITE_START, SITE_END, site_header(path))
        if path.stem in PAGES:
            after = replace_block(after, path, START, END, render(path.stem))
        if before != after:
            if args.check:
                stale.append(path.name)
            else:
                path.write_text(after, encoding="utf-8")
    if stale:
        parser.exit(1, f"Run python3 scripts/sync-example-navigation.py for: {', '.join(stale)}\n")


if __name__ == "__main__":
    main()
