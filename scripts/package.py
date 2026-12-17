# Makes store-ready zips from a normal (non-dev) build:
#   dist/view-image-next-<version>-chrome.zip   (Chrome Web Store, Edge Add-ons)
#   dist/view-image-next-<version>-firefox.zip  (addons.mozilla.org)
# Run via: npm run package
import json, os, sys, zipfile

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
manifest = json.load(open(os.path.join(root, 'manifest.json'), encoding='utf-8'))
if manifest.get('version_name') == 'dev' or 'background' in manifest:
    sys.exit('manifest.json is a dev build. Run `npm run build` (not build:dev) first.')
version = manifest['version']
INCLUDE = ['manifest.json', 'bundle/page.js', 'bundle/content.js', 'icons', 'options', '_locales',
           'src/defaults.js', 'LICENSE-original-ViewImage']

def add(z, base, rel):
    p = os.path.join(base, rel)
    if os.path.isdir(p):
        for dirpath, _, files in os.walk(p):
            for f in sorted(files):
                full = os.path.join(dirpath, f)
                z.write(full, os.path.relpath(full, base).replace(os.sep, '/'))
    elif os.path.exists(p):
        z.write(p, rel)

os.makedirs(os.path.join(root, 'dist'), exist_ok=True)
for target, base in (('chrome', root), ('firefox', os.path.join(root, 'dist', 'firefox'))):
    out = os.path.join(root, 'dist', f'view-image-next-{version}-{target}.zip')
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for rel in INCLUDE:
            src_base = root if rel == 'LICENSE-original-ViewImage' else base
            add(z, src_base, rel)
        names = z.namelist()
    print(f'{os.path.relpath(out, root)}: {len(names)} files, {os.path.getsize(out) // 1024} KB')
