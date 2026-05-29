"""Build a single self-contained HTML file that runs from file:// (no server needed).

Inlines:
  - All data/*.js script tags as inline <script>...</script>
  - All app/*.jsx <script type=text/babel> tags with their content inline
  - The styles/app.css and assets/fpg-colors-and-type.css as inline <style>
  - Asset images (fpg-logo.jpg, fingerpaint-wordmark.jpg) as data: URIs
  - assets/SOW_TEMPLATE.xlsx as window.__SOW_TEMPLATE_B64 base64 blob

Run:    python3 build_single_html.py
Output: ./Fingerpaint-SOW-Generator.html
"""
import base64
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'Fingerpaint-SOW-Generator.html'

src = (ROOT / 'index.html').read_text()


def read_text(p):
    return (ROOT / p).read_text()


def read_bytes(p):
    return (ROOT / p).read_bytes()


def b64(p):
    return base64.b64encode(read_bytes(p)).decode('ascii')


def data_uri(p, mime):
    return f'data:{mime};base64,{b64(p)}'


# Replace asset image paths inside JSX content with data: URIs so <img> renders
# from a single file with no relative-path lookups (critical for file:// opens).
IMG_REPLACEMENTS = {
    'assets/fp-marketing-logo.svg':    data_uri('assets/fp-marketing-logo.svg', 'image/svg+xml'),
    'assets/fingerpaint-wordmark.jpg': data_uri('assets/fingerpaint-wordmark.jpg', 'image/jpeg'),
    'assets/fpg-logo.jpg':             data_uri('assets/fpg-logo.jpg', 'image/jpeg'),
}


def patch_assets(text):
    for src_path, uri in IMG_REPLACEMENTS.items():
        text = text.replace(src_path, uri)
    return text


# Step 1: inline <link rel="stylesheet" href="...">
def inline_css(html):
    pat = re.compile(r'<link rel="stylesheet" href="([^"]+)"\s*/?>')
    def sub(m):
        # Strip cache-buster query strings (e.g. styles/app.css?v=2 → styles/app.css)
        href = m.group(1).split('?')[0]
        try:
            css = read_text(href)
        except FileNotFoundError:
            return m.group(0)
        return f'<style data-src="{href}">\n{css}\n</style>'
    return pat.sub(sub, html)


# Step 2: inline <script src="..."> (non-babel, plain JS)
def inline_plain_scripts(html):
    pat = re.compile(r'<script src="([^"]+)"(?:\?v=\d+)?\s*/?>(\s*</script>)?')

    def sub(m):
        href = m.group(1).split('?')[0]
        # Skip external (http/https) and SheetJS CDN
        if href.startswith(('http://', 'https://')):
            return m.group(0)
        try:
            js = read_text(href)
        except FileNotFoundError:
            return m.group(0)
        return f'<script data-src="{href}">\n{js}\n</script>'
    return pat.sub(sub, html)


# Step 3: inline <script type="text/babel" src="...">
def inline_babel_scripts(html):
    pat = re.compile(r'<script type="text/babel" src="([^"?]+)(?:\?v=\d+)?"\s*></script>')

    def sub(m):
        href = m.group(1)
        try:
            js = patch_assets(read_text(href))
        except FileNotFoundError:
            return m.group(0)
        return f'<script type="text/babel" data-src="{href}">\n{js}\n</script>'
    return pat.sub(sub, html)


# Apply transformations
html = inline_css(src)
html = inline_plain_scripts(html)
html = inline_babel_scripts(html)

# Inject SOW template as base64 blob before the closing </body> (after all script tags
# so xlsx-export.jsx's check sees it on first use)
tpl_b64 = b64('assets/SOW_TEMPLATE.xlsx')
inject = (
    f'<script data-src="assets/SOW_TEMPLATE.xlsx">\n'
    f'window.__SOW_TEMPLATE_B64 = {tpl_b64!r};\n'
    f'</script>\n'
)
# Insert right after the first <body> so it loads before any usage
html = html.replace('<body>', '<body>\n' + inject, 1)

# Tiny banner so the recipient knows it's a self-contained build
banner = (
    '<!--\n'
    '  Fingerpaint SOW Generator — single-file build.\n'
    '  Double-click this file to open in your browser. No install or server required.\n'
    '-->\n'
)
html = banner + html

OUT.write_text(html)

size_mb = OUT.stat().st_size / 1024 / 1024
print(f'Wrote {OUT.name}  ({size_mb:.2f} MB)')
