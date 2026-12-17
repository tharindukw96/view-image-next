# Chrome Web Store listing — Originally 1.0.0

Copy each field into the Developer Dashboard. Field names match the dashboard tabs.

---

## Package

Upload `dist/originally-1.0.0-chrome.zip` (made by `npm run package`).

---

## Store listing tab

**Name** (from the manifest)
Originally – View Image Button for Google Images

**Summary** (from the manifest, 112 characters)
Open the original, full-size image on Google Images in one click. Shows the image size and adds Search by image.

**Category**
Tools  *(the original View Image is listed under Workflow & Planning; Tools describes it better)*

**Language**
English (the extension itself is translated into 27 languages)

**Description**

```
Google Images makes you click through to a website to see a picture at full size. Originally brings back the one-click "View image" button.

Open any image on Google Images and a small row appears under the title:

   [ View image · 1,920 × 1,080 ]   [ Search by image ]

WHAT IT DOES
• View image – opens the original, full-size picture in a new tab. Never a thumbnail, never a blank page, never a forced download.
• Image size – shows the real width × height before you click.
• Search by image – opens Google Lens on the picture. If the original link is dead, it uses Google's thumbnail, so it still works.
• Fits right in – copies the look of Google's own buttons, in light and dark mode.
• Keeps up – works on every image, including the ones that load as you scroll, and updates as you move to the next image.
• Speaks your language – button labels in 27 languages, following the language of your Google page. Works on all Google country sites and right-to-left layouts.

SETTINGS (click the toolbar icon)
• Show or hide each button and the image size
• Open in a new tab or the same tab
• Hide the referrer from the image's website
• Make Search by image use Google's thumbnail
• Button language: your Google page's or your browser's
• Your own button text

PRIVATE BY DESIGN
Originally collects no data, has no tracking or analytics, and makes no network requests of its own. It only runs on Google Images pages. Your settings are stored in your browser.

WHY "ORIGINALLY"
The popular View Image extension stopped working when Google changed its pages. Originally is a complete rewrite that reads the image data Google already sends, instead of guessing at Google's page layout, so Google redesigns are much less likely to break it.

Originally is an independent project. It is not affiliated with, endorsed by, or sponsored by Google. Google and Google Images are trademarks of Google LLC.
```

**Graphic assets**
- Store icon: `icons/128.png`
- Screenshots (1280×800): `store/screenshots/1-dark.jpg`, `2-size.jpg`, `3-light.jpg`, `4-rtl.jpg`
- Small promo tile (440×280): `store/promo/small-tile.png`

**Additional fields**
- Homepage URL: https://github.com/tharindukw96/view-image-next
- Support URL: https://github.com/tharindukw96/view-image-next/issues

---

## Privacy practices tab

**Single purpose**
```
Adds a "View image" button, the image's size, and a "Search by image" button to the image preview on Google Images, so users can open the original full-size image in one click.
```

**Permission justification — storage**
```
Saves the user's settings (which buttons to show, new tab, referrer, button language and text) with chrome.storage.sync. Nothing else is stored.
```

**Host permission justification** (the content scripts' Google search page matches)
```
The extension only runs on Google search and image result pages (google.com and Google's country domains, /search and /imgres) to add the buttons to the image preview and to read the original image address that Google already includes in the page. It does not run on any other site.
```

**Remote code**
No, I am not using remote code. *(All code is in the package; nothing is downloaded or evaluated at runtime.)*

**Data usage**
Tick none of the data types. Then certify all three statements:
- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL**
https://github.com/tharindukw96/view-image-next/blob/main/store/privacy-policy.md

---

## Distribution tab
- Visibility: Public
- Regions: All regions
- Pricing: Free

---

## Notes for the reviewer (optional field)
```
To test: open https://www.google.com/search?q=red+panda&udm=2 and click any image. A row with "View image" and "Search by image" appears under the title in the preview. The extension has no background script and makes no network requests; it reads the image URL from data already on the Google page.
```
