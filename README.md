# Originally – View Image Button for Google Images

Open the original, full-size image on Google Images in one click. A rewrite of the abandoned [View Image](https://github.com/bijij/ViewImage) extension.

*Originally is an independent project. It is not affiliated with, endorsed by, or sponsored by Google. Google Images is a trademark of Google LLC.*

**Status: week 2 done.** The View image button works in Chrome and Firefox. Week 1 built the URL finder; week 2 added the button row, Search by image, the size label, settings, translations and store packages.

## What it does

When you open an image on Google Images, a row appears under the title:

**[ View image · 1,200 × 675 ]  [ Search by image ]**

- **View image** opens the full-size original. It never downloads (#261) and never opens a thumbnail or blank page (#207).
- **The size** comes from Google's own data, so it's shown before the image loads (#211, #201, #189).
- **Search by image** opens Google Lens on the original. If no original is found, it uses Google's thumbnail, which also works for dead links (#150, #252, #225).
- **Colours and shape** are copied from Google's own Visit, Share and Save buttons, so the row fits light and dark mode. It lives in a shadow root, so Google's CSS can't break it.
- **Placement:** after the row with Google's Visit button. If that's missing, after the preview image. Otherwise at the top of the preview.
- **Updates itself** when you move to another image or Google redraws the preview.
- **Labels** follow the Google page's language: 27 languages from the original extension, plus Arabic. The Swedish and German labels are fixed.

**Settings** (toolbar icon, or the extension's options):
- Show "View image", show the size, show "Search by image"
- Search by image uses Google's thumbnail
- Open either button in a new tab
- Hide the referrer
- Button language: the Google page's or the browser's
- Custom button text

Changes apply immediately, even to an open preview.

## How it finds the original image

The old extension looked for Google's obfuscated class names (`.tvh9oe` and similar) and read fixed positions in Google's data (`array[31][0][12][2]`). Both change often, so it kept breaking.

This version matches the record Google sends for every result, wherever that record appears:

```
[0, "<docid>", ["<thumbnail>", th, tw], ["<original>", height, width], ...]
```

| Source | Covers | Format |
|---|---|---|
| Inline `<script>` on first load | First ~100 results | Plain JSON |
| `/search?…&async=…` | Every page loaded by scrolling | Escaped one level |
| `/async/imgv` | Related images inside the preview | Escaped one level |

`src/page-hook.js` runs in the page's own world. It watches only those two async endpoints and never changes requests or responses.

The open preview is the visible `[data-id]` element whose value is a result docid. Grid tiles use `data-docid`.

To resolve an image, the finder tries these in order:

1. Google's data (exact, instant, includes dimensions)
2. The full-size `<img>` in the preview
3. An `imgurl=` link
4. Nothing. The thumbnail is still returned so "search by image" can work on dead links.

## Live results (2026-12-17/18)

**Installed extension (Chrome 159, signed in, google.com):** 389 of 389 results resolved (100%) while scrolling. The extension read Google's responses as they loaded. An opened preview resolved from Google's data at 640 x 793, matching Google's size label and the image Google loaded.

**Installed extension (Firefox, signed out, Arabic right-to-left interface, google.com):** 162 of 162 results resolved (100%), 248 records caught from Google's network responses. An opened preview resolved from Google's data at 1333 x 2000.

**Console checks (`tools/live-check*.js`):**

| Site | Browser | Account | Resolved | Notes |
|---|---|---|---|---|
| google.com | Chrome | Signed in | 500 / 500 | |
| google.com | Built-in browser (Chromium) | Signed out | 197 / 198 | |
| google.com | Firefox 153 | Signed out | 495 / 499 | |
| google.lk (Sinhala) | Chrome | Signed in | 274 / 274 | |
| google.com.sa (Arabic) | Chrome | Signed in | 419 / 421 | Right-to-left layout, preview opens on the left |
| google.de (German) | Chrome | Signed out | 246 / 250 | |
| google.co.jp (Japanese) | Chrome | Signed out | 392 / 392 | |

**Why the console checks miss a few:** they re-download Google's scroll responses, and Google returns slightly different results each time. The installed extension doesn't have this problem; it resolved 100%.

**Results Google sends with no data:** each one I opened (signed out on google.com, and on google.com.sa) resolved through the preview-image fallback with the exact URL and size.

Signed-out Google uses a different layout (the one with the gear icon, #283). The finder handles both.

**Real captures in `test/captures/`:** google.com, google.lk and google.co.jp. Each must resolve at least 95% of its results, with fully decoded URLs and sizes.

## Old issues covered by the finder

| Issue | Covered by | Test |
|---|---|---|
| #285, #287, #288, #292, #283, #286, #236 | No class names, so A/B layouts and markup changes don't matter. Results loaded by scrolling are covered too. | ✓ |
| #207 | Never returns `data:`, `blob:` or thumbnail URLs | ✓ |
| #239 | Unwraps `google.*/url` and `/imgres` redirects | ✓ |
| #131, #169 | Returns the original URL whatever its size or format | ✓ |
| #150 | Keeps the thumbnail when no original is found | ✓ |
| #211, #201, #189 | Dimensions available from Google's data, so week 2 can show them | ✓ |
| #262 | Runs only on `/search` and `/imgres`, never on account or login pages | manifest |

## Use

```bash
npm install
npm test             # unit tests (+ real captures in test/captures/)
npm run build        # regenerates manifest.json, dist/firefox/ and tools/live-check.js
```

Run `npm install` and `npm run build` once after cloning: `manifest.json`, `bundle/` and `dist/` are generated and not committed. While developing in Chrome, use `npm run build:dev` instead: after a rebuild, reloading a Google page makes the unpacked extension reload itself.

**Firefox check:** `npm run lint:firefox` runs Mozilla's add-on checker (`web-ext lint`), the same one addons.mozilla.org runs on upload. Current result: 0 errors, 0 warnings, 0 notices.

**Store packages:** `npm run package` writes `dist/originally-<version>-chrome.zip` (Chrome Web Store, Edge Add-ons) and `-firefox.zip` (addons.mozilla.org).

**Load in Chrome:** go to `chrome://extensions`, turn on Developer mode, click **Load unpacked**, and pick this folder. After `npm run build`, click reload on the extension.

**Firefox add-on ID:** `originally@thorincode12`. Don't change it after the first upload to addons.mozilla.org: Mozilla ties the add-on and its users to this ID.

**Load in Firefox (128+):** go to `about:debugging` → This Firefox → **Load Temporary Add-on**, and pick `dist/firefox/manifest.json`. Use a normal window; temporary add-ons don't run in private windows.

**Debug mode:** on a Google page, run `localStorage.viewImageNextDebug = '1'` in the console and reload. A badge in the bottom-left corner shows results resolved and what the open preview resolves to. The same values are written to `<html data-vin-*>` attributes.

**Why `bundle/`:** Chrome injects a given file only once per page, even when the page-world and extension-world scripts both list it. So `npm run build` makes one bundle per world (`bundle/page.js`, `bundle/content.js`). Edit `src/`, not `bundle/`.

**Dev tools:**
- `tools/live-check.js`: paste into DevTools on Google Images. It reports coverage for that page.
- `tools/live-check-auto.js`: same as the live check, but scrolls through the results first.
- `tools/capture-fixture.js`: paste into DevTools to download a real capture (`.json.gz`). Put it in `test/captures/` and the tests will check it.

## Release

- Chrome Web Store: every field is ready to paste in [`store/chrome-listing.md`](store/chrome-listing.md); upload `dist/originally-<version>-chrome.zip`.
- Privacy policy: [`store/privacy-policy.md`](https://github.com/tharindukw96/view-image-next/blob/main/store/privacy-policy.md).
- Support: [https://github.com/tharindukw96/view-image-next/issues](https://github.com/tharindukw96/view-image-next/issues).
- Store images: `python3 scripts/store-images.py` rebuilds `store/screenshots/` and `store/promo/` from captures in `store/raw/` (not committed).

## Credits

The Google domain list and the 30 translations to be reused in week 2 come from View Image © 2019–2023 Joshua Butt, MIT License.
