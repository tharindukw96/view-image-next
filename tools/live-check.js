/*
 * View Image (next) — URL finder.
 *
 * Finds the original (full-size) URL of a Google Images result without
 * relying on Google's obfuscated class names or fixed positions inside
 * Google's data arrays. Both of those broke the original extension.
 *
 * Google ships each result as a small array, wherever it appears:
 *
 *   [0,"<docid>",["<thumbnail url>",tw,th],["<original url>",w,h], ...]
 *
 * It is plain JSON in the first page's inline <script> and escaped one
 * level (\" quotes, \u003d etc.) in the async responses for scrolling
 * (/search?...&async=...) and for the preview panel (/async/imgv).
 * We match that shape anywhere in any text, tolerating any escape depth.
 *
 * Works as a classic content script (sets globalThis.ViewImageFinder)
 * and as a CommonJS module for the tests.
 */
(function (root) {
    'use strict';

    // Any number of backslashes, then a quote.
    const Q = '\\\\*"';
    // A JS string body: ordinary chars, \uXXXX escapes, or escaped slashes,
    // at any escape depth.
    const BODY = '(?:[^"\\\\]|\\\\+u[0-9a-fA-F]{4}|\\\\+/)+?';

    const RECORD_SOURCE =
        '\\[0,' + Q + '([\\w-]{8,40})' + Q +
        ',\\[' + Q + '(https:\\/\\/encrypted-tbn' + BODY + ')' + Q + ',(\\d+),(\\d+)\\]' +
        ',\\[' + Q + '(https?:' + BODY + ')' + Q + ',(\\d+),(\\d+)\\]';

    function recordPattern() {
        return new RegExp(RECORD_SOURCE, 'g');
    }

    // Turns an escaped JS string body (any depth) into the real string.
    function decodeJsString(s) {
        let x = s
            .replace(/\\+(u[0-9a-fA-F]{4})/g, '\\$1')
            .replace(/\\+\//g, '/')
            .replace(/\\+"/g, '\\"');
        try {
            return JSON.parse('"' + x + '"');
        } catch (e) {
            return s;
        }
    }

    function isThumbnailUrl(url) {
        return /^https?:\/\/encrypted-tbn\d*\.gstatic\.com\//i.test(url) ||
            /^https?:\/\/[^/]*gstatic\.com\/images\?q=tbn/i.test(url);
    }

    // A URL we are willing to open as "the original image".
    // Rejects data:, blob:, thumbnails and Google's own redirect pages (#207, #239).
    function isUsableOriginal(url) {
        if (typeof url !== 'string' || url.length < 8) return false;
        if (!/^https?:\/\//i.test(url)) return false;
        if (isThumbnailUrl(url)) return false;
        if (isGoogleRedirect(url)) return false;
        return true;
    }

    function isGoogleRedirect(url) {
        try {
            const u = new URL(url);
            return /(^|\.)google\.[a-z.]+$/i.test(u.hostname) &&
                (u.pathname === '/url' || u.pathname === '/imgres');
        } catch (e) {
            return false;
        }
    }

    // google.*/url?q=... and google.*/imgres?imgurl=... -> real target (#239).
    function unwrapGoogleRedirect(url) {
        try {
            const u = new URL(url);
            if (!/(^|\.)google\.[a-z.]+$/i.test(u.hostname)) return url;
            if (u.pathname === '/imgres') return u.searchParams.get('imgurl') || url;
            if (u.pathname === '/url') return u.searchParams.get('url') || u.searchParams.get('q') || url;
        } catch (e) { /* not a URL */ }
        return url;
    }

    // Pulls every result record out of a blob of text (HTML, script, async response).
    function extractRecords(text) {
        const out = [];
        if (typeof text !== 'string' || text.indexOf('encrypted-tbn') === -1) return out;
        const re = recordPattern();
        let m;
        while ((m = re.exec(text)) !== null) {
            const url = unwrapGoogleRedirect(decodeJsString(m[5]));
            // Google stores sizes as [url, height, width] (checked live:
            // Google's "1,800 × 1,200" badge vs the record [..,1200,1800]).
            out.push({
                docid: m[1],
                thumb: decodeJsString(m[2]),
                url: url,
                width: Number(m[7]),
                height: Number(m[6])
            });
        }
        return out;
    }

    // docid -> record, filled from every source we see.
    class ImageIndex {
        constructor() {
            this.map = new Map();
        }
        addRecords(records) {
            let added = 0;
            for (const r of records) {
                if (!r || !r.docid) continue;
                const prev = this.map.get(r.docid);
                // Keep the first usable original; never replace a good URL with a bad one.
                if (!prev || (!isUsableOriginal(prev.url) && isUsableOriginal(r.url))) {
                    this.map.set(r.docid, r);
                    added++;
                }
            }
            return added;
        }
        addText(text) {
            return this.addRecords(extractRecords(text));
        }
        get(docid) {
            return this.map.get(docid) || null;
        }
        has(docid) {
            return this.map.has(docid);
        }
        get size() {
            return this.map.size;
        }
    }

    function defaultIsVisible(el) {
        if (!el.getBoundingClientRect) return false;
        const r = el.getBoundingClientRect();
        const vh = (el.ownerDocument.defaultView || {}).innerHeight || 0;
        return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh;
    }

    // The open preview panel is the first visible element whose data-id is a
    // known result docid. (Grid tiles use data-docid; wrappers use ids like
    // "mosaic" or "trc", which are never docids.)
    function findOpenPanel(doc, index, opts) {
        const isVisible = (opts && opts.isVisible) || defaultIsVisible;
        const els = doc.querySelectorAll('[data-id]');
        for (const el of els) {
            const id = el.getAttribute('data-id');
            if (!/^[\w-]{8,40}$/.test(id)) continue;
            if (!isVisible(el)) continue;
            if (index && !index.has(id) && !looksLikeDocid(id)) continue;
            return { el: el, docid: id };
        }
        return null;
    }

    function looksLikeDocid(id) {
        // Google docids are 14 chars ending in "M" today; keep it loose.
        return /^[\w-]{12,20}M$/.test(id);
    }

    // Best full-size <img> shown inside the panel, ignoring the related-images
    // grid (those live under [data-docid]) and any thumbnail/data: sources.
    function previewImageFromPanel(panel) {
        let best = null;
        for (const img of panel.querySelectorAll('img[src]')) {
            if (img.closest('[data-docid]')) continue;
            const src = img.currentSrc || img.src || img.getAttribute('src');
            if (!isUsableOriginal(src)) continue;
            const w = img.naturalWidth || 0;
            if (!best || w > best.width) {
                best = { url: src, width: w, height: img.naturalHeight || 0 };
            }
        }
        return best;
    }

    function imgurlFromPanel(panel, loc) {
        const links = panel ? panel.querySelectorAll('a[href*="imgurl="]') : [];
        for (const a of links) {
            const u = unwrapGoogleRedirect(a.href || a.getAttribute('href'));
            if (isUsableOriginal(u)) return u;
        }
        if (loc) {
            try {
                const u = new URL(String(loc)).searchParams.get('imgurl');
                if (isUsableOriginal(u)) return u;
            } catch (e) { /* ignore */ }
        }
        return null;
    }

    /*
     * Resolve the original image for a result.
     * Order: Google's data (exact, instant) -> full-size <img> in the panel
     * -> imgurl= link -> nothing (but still hand back the thumbnail so
     * "search by image" can work on dead links, #150).
     */
    function resolveImage(params) {
        const docid = params.docid || null;
        const index = params.index || null;
        const panel = params.panel || null;
        const rec = docid && index ? index.get(docid) : null;

        if (rec && isUsableOriginal(rec.url)) {
            return { url: rec.url, width: rec.width, height: rec.height, thumb: rec.thumb, source: 'data' };
        }
        const thumb = rec ? rec.thumb : null;

        if (panel) {
            const img = previewImageFromPanel(panel);
            if (img) return { url: img.url, width: img.width, height: img.height, thumb: thumb, source: 'preview-img' };
        }

        const fromLink = imgurlFromPanel(panel, params.location);
        if (fromLink) return { url: fromLink, width: 0, height: 0, thumb: thumb, source: 'imgurl' };

        return { url: null, width: 0, height: 0, thumb: thumb, source: 'none' };
    }

    // Which network responses carry result data.
    function isDataEndpoint(url) {
        try {
            const u = new URL(url, 'https://www.google.com');
            if (!/(^|\.)google\.[a-z.]+$/i.test(u.hostname)) return false;
            if (u.pathname === '/async/imgv') return true;
            if (u.pathname === '/search' && u.searchParams.has('async')) return true;
            return false;
        } catch (e) {
            return false;
        }
    }

    const api = {
        recordPattern,
        decodeJsString,
        extractRecords,
        ImageIndex,
        isThumbnailUrl,
        isUsableOriginal,
        isGoogleRedirect,
        unwrapGoogleRedirect,
        findOpenPanel,
        previewImageFromPanel,
        resolveImage,
        isDataEndpoint
    };

    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.ViewImageFinder = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

// Paste the built tools/live-check.js into DevTools on a Google Images page.
// It indexes the page the same way the extension does (inline data + the
// scroll/preview responses already loaded) and reports coverage.
(async () => {
    const F = globalThis.ViewImageFinder;
    const idx = new F.ImageIndex();
    for (const s of document.querySelectorAll('script:not([src])')) idx.addText(s.textContent);
    const inline = idx.size;
    const ents = performance.getEntriesByType('resource').map(e => e.name).filter(F.isDataEndpoint);
    for (const u of ents) { try { idx.addText(await (await fetch(u, { credentials: 'include' })).text()); } catch (e) {} }
    const tiles = [...document.querySelectorAll('[data-docid]')].map(e => e.getAttribute('data-docid'));
    const uniq = [...new Set(tiles)];
    const covered = uniq.filter(id => idx.has(id));
    const usable = covered.filter(id => F.isUsableOriginal(idx.get(id).url));
    const open = F.findOpenPanel(document, idx);
    const current = open ? Object.assign({ docid: open.docid }, F.resolveImage({ docid: open.docid, index: idx, panel: open.el, location: location.href })) : null;
    const report = {
        loggedIn: !!document.querySelector('a[href*="SignOutOptions"]'),
        host: location.host,
        recordsInline: inline,
        recordsTotal: idx.size,
        asyncResponsesRead: ents.length,
        tiles: uniq.length,
        tilesWithData: covered.length,
        tilesWithUsableOriginal: usable.length,
        coveragePct: uniq.length ? +(100 * usable.length / uniq.length).toFixed(1) : 0,
        openPanel: current && { docid: current.docid, source: current.source, width: current.width, height: current.height, hasUrl: !!current.url }
    };
    console.table(report);
    return report;
})();
