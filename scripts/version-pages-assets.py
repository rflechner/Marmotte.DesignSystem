"""Stamp local stylesheet and script URLs in the copied Pages artifact."""

import argparse
from pathlib import Path
import re
from urllib.parse import urlsplit, urlunsplit

HTML_TAG = re.compile(r"<(?:link|script)\b[^>]*>", re.IGNORECASE)
HTML_ATTR = re.compile(r"""\b(?:href|src)\s*=\s*(?P<quote>["'])(?P<url>[^"']+)(?P=quote)""", re.IGNORECASE)
CSS_IMPORT = re.compile(r"""@import\s+(?:url\(\s*)?(?P<quote>["'])(?P<url>[^"']+)(?P=quote)""")
JS_IMPORT = re.compile(
    r"""(?:(?:\bfrom|\bimport)\s+|\bimport\(\s*)(?P<quote>["'])(?P<url>\.\.?/[^"']+)(?P=quote)"""
)
ASSET_SUFFIXES = {".css", ".js", ".mjs"}


def version_urls(site, revision):
    def stamp(match):
        spec = match["url"]
        url = urlsplit(spec)
        if url.scheme or url.netloc or not url.path or url.path.startswith("/"):
            return match[0]
        if Path(url.path).suffix not in ASSET_SUFFIXES:
            return match[0]
        # Keep other query fields and fragments, and allow repeated stamping.
        params = [field for field in url.query.split("&") if field and field.split("=", 1)[0] != "v"]
        versioned = urlunsplit(url._replace(query="&".join([*params, f"v={revision}"])))
        start, end = match.start("url") - match.start(), match.end("url") - match.start()
        return match[0][:start] + versioned + match[0][end:]

    for path in site.rglob("*"):
        if path.suffix not in ASSET_SUFFIXES | {".html"} or not path.is_file():
            continue
        source = path.read_text(encoding="utf-8")
        if path.suffix == ".html":
            versioned = HTML_TAG.sub(lambda tag: HTML_ATTR.sub(stamp, tag[0]), source)
        else:
            imports = CSS_IMPORT if path.suffix == ".css" else JS_IMPORT
            versioned = imports.sub(stamp, source)
        if versioned != source:
            path.write_text(versioned, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path, help="copied deployment directory")
    parser.add_argument("revision", help="Git commit SHA of the deployment")
    args = parser.parse_args()
    if not args.site.is_dir() or not re.fullmatch(r"[a-f0-9]{12,40}", args.revision):
        parser.error("provide a deployment directory and a hexadecimal commit SHA")
    version_urls(args.site, args.revision)
