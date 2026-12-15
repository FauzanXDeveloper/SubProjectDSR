"""
Build a single self-contained HTML file (all CSS, JS, images and the PDF
worker inlined) so the calculator can be uploaded as one file to SharePoint.

Usage:
    python tools/build-single-html.py <output.html>
"""
import base64
import json
import os
import re
import sys

SRC = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(SRC, 'ARBM-Financing-DSR-Calculator.html')


def read(rel):
    # utf-8-sig drops a leading BOM: a BOM left in the middle of the combined
    # document (inline <style>) breaks the first CSS rule, losing :root vars.
    with open(os.path.join(SRC, rel), encoding='utf-8-sig') as f:
        return f.read().lstrip('\ufeff')


def data_uri(rel):
    ext = os.path.splitext(rel)[1].lower()
    mime = {'.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg'}[ext]
    with open(os.path.join(SRC, rel), 'rb') as f:
        return 'data:%s;base64,%s' % (mime, base64.b64encode(f.read()).decode('ascii'))


def esc_script(code):
    return re.sub(r'</script', r'<\\/script', code, flags=re.I)


html = read('index.html')

# ---- 1. inline stylesheets -------------------------------------------------
def inline_css(m):
    href = m.group(1)
    return '<style>\n/* ' + href + ' */\n' + read(href) + '\n</style>'

html = re.sub(r'<link rel="stylesheet" href="(css/[^"?]+)(?:\?[^"]*)?">', inline_css, html)

# ---- 2. replace the product document.write loader with a placeholder ------
html, count = re.subn(r'<script>\s*DSR_PRODUCT_FILES\.forEach.*?</script>',
                      '<!--DSR_PRODUCTS-->', html, count=1, flags=re.S)
if count != 1:
    raise SystemExit('product loader block not found')

# ---- 3. inline every <script src=...> -------------------------------------
def inline_js(m):
    src = m.group(1)
    return '<script>\n/* ' + src + ' */\n' + esc_script(read(src)) + '\n</script>'

html = re.sub(r'<script src="([^"?]+)(?:\?[^"]*)?"></script>', inline_js, html)

# product scripts where the loader was (after js/products.js)
product_files = ['products/pf/pf.js', 'products/hf/hf.js', 'products/cc/cc.js']

# card images map used by cc.js
card_imgs = {name: data_uri('public/' + name)
             for name in ('visa_platinum_cc.svg', 'visa_signature_cc.svg')}
cc_map = '<script>window.__CC_IMG = ' + json.dumps(card_imgs) + ';</script>\n'

products_html = cc_map + '\n'.join(
    '<script>\n/* ' + f + ' */\n' + esc_script(read(f)) + '\n</script>' for f in product_files)

if '<!--DSR_PRODUCTS-->' not in html:
    raise SystemExit('product placeholder not found')
html = html.replace('<!--DSR_PRODUCTS-->', products_html, 1)

# ---- 4. images -> data URIs ------------------------------------------------
html = html.replace('public/favicon.png', data_uri('public/favicon.png'))
html = html.replace('public/white_logo_alrajhi.png', data_uri('public/white_logo_alrajhi.png'))
html = html.replace('public/alrajhi_logo.png', data_uri('public/alrajhi_logo.png'))
html = html.replace("'<div class=\"cc-card\"><img src=\"public/' + c[0] + '\"",
                    "'<div class=\"cc-card\"><img src=\"' + (window.__CC_IMG[c[0]] || '') + '\"")

# ---- 5. PDF worker -> loaded on the main thread ---------------------------
# The worker script is inlined as a normal <script>: its UMD wrapper sets
# globalThis.pdfjsWorker.WorkerMessageHandler, which pdf.js 3.x prefers over
# creating a Worker. No blob URL / importScripts is used, so PDF import also
# works inside sandboxed iframes (SharePoint Embed) where blob workers fail.
worker_src = read('vendor/pdf.worker.min.js')
worker_script = '<script>\n/* vendor/pdf.worker.min.js */\n' + esc_script(worker_src) + '\n</script>\n'

marker = '<script>\n/* js/engine/pdfExtractor.js */'
if marker not in html:
    raise SystemExit('pdfExtractor script marker not found')
html = html.replace(marker, worker_script + marker, 1)

old_worker = "pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';"
new_worker = "/* single-file build: worker runs on the main thread (window.pdfjsWorker) */"
if old_worker not in html:
    raise SystemExit('pdf worker line not found')
html = html.replace(old_worker, new_worker, 1)

# ---- 6. sanity checks ------------------------------------------------------
leftovers = re.findall(r'(?:src|href)="(?!data:|#|https?:)[^"]+"', html)
leftovers = [x for x in leftovers if not x.startswith(('href="#', "href='#"))]
with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
    f.write(html)

print('written:', OUT)
print('size: %.2f MB' % (os.path.getsize(OUT) / 1048576.0))
print('remaining external refs:', leftovers[:5] if leftovers else 'none')
