from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "version-pages-assets.py"


class VersionPagesAssetsTest(unittest.TestCase):
    def test_versions_nested_assets_but_keeps_navigation_and_external_urls(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp)
            html = site / "index.html"
            css = site / "main.css"
            js = site / "main.mjs"
            html.write_text(
                '<link rel="stylesheet" href="./main.css">\n'
                '<script type="module" src="./main.mjs"></script>\n'
                '<link rel="stylesheet" href="https://example.com/remote.css">\n'
                '<a href="./example.html">Example</a>\n'
                '&lt;link rel="stylesheet" href="./snippet.css"&gt;\n',
                encoding="utf-8",
            )
            css.write_text('@import url("./tokens.css?x=1#palette");', encoding="utf-8")
            js.write_text('import "./dep.mjs";\nimport "../other.mjs";\nimport "bare.mjs";', encoding="utf-8")

            for revision in ["aaaaaaaaaaaa", "bbbbbbbbbbbb"]:
                subprocess.run([sys.executable, SCRIPT, site, revision], check=True)
                self.assertIn(f'href="./main.css?v={revision}"', html.read_text())
                self.assertIn(f'src="./main.mjs?v={revision}"', html.read_text())
                self.assertIn('href="https://example.com/remote.css"', html.read_text())
                self.assertIn('href="./example.html"', html.read_text())
                self.assertIn('href="./snippet.css"', html.read_text())
                self.assertIn(f'./tokens.css?x=1&v={revision}#palette', css.read_text())
                self.assertIn(f'./dep.mjs?v={revision}', js.read_text())
                self.assertIn(f'../other.mjs?v={revision}', js.read_text())
                self.assertIn('import "bare.mjs"', js.read_text())
