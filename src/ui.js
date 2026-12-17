/*
 * The button row shown in Google's image preview:
 *
 *   [ View image  1200 × 675 ]  [ Search by image ]
 *
 * It lives in its own shadow root, so Google's CSS can't break it, and it
 * copies colours and shape from Google's own Visit / Share buttons, so it
 * matches light and dark mode without hard-coded themes.
 *
 * Placement (first that works):
 *   1. a new row right after the row holding Google's Visit button
 *   2. right after the big preview image
 *   3. top of the panel
 *
 * render() is idempotent: call it on every check. It only touches the DOM
 * when the panel, the result or the options changed, or Google removed the row.
 */
(function (root) {
    'use strict';

    const HOST_TAG = 'view-image-next';
    // Material icons as path data, built with DOM calls (Firefox review
    // flags HTML string assignment, even for constants).
    const ICON_IMAGE = 'M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm0 16H5V5h14v14zm-5.04-6.71-2.75 3.54-1.96-2.36L6.5 17h11l-3.54-4.71z';
    const ICON_SEARCH = 'M9.5 3a6.5 6.5 0 0 1 5.16 10.45l5.2 5.2-1.42 1.41-5.2-5.2A6.5 6.5 0 1 1 9.5 3zm0 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z';
    const SVG_NS = 'http://www.w3.org/2000/svg';

    function icon(doc, d) {
        const svg = doc.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('width', '18');
        svg.setAttribute('height', '18');
        svg.setAttribute('aria-hidden', 'true');
        const path = doc.createElementNS(SVG_NS, 'path');
        path.setAttribute('fill', 'currentColor');
        path.setAttribute('d', d);
        svg.appendChild(path);
        return svg;
    }

    const DEFAULT_OPTIONS = root.ViewImageDefaults || (typeof require === 'function' ? require('./defaults.js') : {});

    function lensUrl(imageUrl) {
        return 'https://lens.google.com/uploadbyurl?url=' + encodeURIComponent(imageUrl);
    }

    function formatSize(w, h, lang) {
        if (!(w > 0 && h > 0)) return '';
        let fmt;
        // Latin digits with the locale's grouping, as Google's own size label does.
        try { fmt = new Intl.NumberFormat(lang || undefined, { numberingSystem: 'latn' }); } catch (e) { fmt = new Intl.NumberFormat('en'); }
        return fmt.format(w) + ' × ' + fmt.format(h);
    }

    function isVisible(el) {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
    }

    function isExternal(a) {
        try {
            const h = new URL(a.href).hostname;
            return !/(^|\.)google\.[a-z.]+$/i.test(h) && !/(^|\.)gstatic\.com$/i.test(h);
        } catch (e) {
            return false;
        }
    }

    // No usable fill: empty, transparent, or a system colour keyword such as
    // 'buttonface' (browser default, not Google's design).
    function isTransparent(c) {
        return !c || c === 'transparent' || /rgba\(\s*0,\s*0,\s*0,\s*0\s*\)/.test(c) || !/^(rgb|hsl|#)/i.test(c);
    }

    // Google's Visit button: an external link opening in a new tab, short
    // text, an icon, and a filled pill inside. Not part of related results.
    function findVisitButton(panel, opts) {
        const visible = (opts && opts.isVisible) || isVisible;
        for (const a of panel.querySelectorAll('a[href][target="_blank"]')) {
            if (a.closest('[data-docid]')) continue;
            if (!isExternal(a) || !a.querySelector('svg')) continue;
            const text = (a.textContent || '').trim();
            if (!text || text.length > 24) continue;
            if (!visible(a)) continue;
            return a;
        }
        return null;
    }

    // Walk up from el to the child of `panel`-level row that spans most of the panel.
    function rowOf(el, panel) {
        const pw = panel.getBoundingClientRect().width || 0;
        let cur = el;
        while (cur.parentElement && cur.parentElement !== panel) {
            const w = cur.getBoundingClientRect().width || 0;
            if (pw && w >= pw * 0.8) return cur;
            cur = cur.parentElement;
        }
        return cur;
    }

    function largestPreviewImage(panel) {
        let best = null, area = -1;
        for (const img of panel.querySelectorAll('img')) {
            if (img.closest('[data-docid]')) continue;
            const r = img.getBoundingClientRect();
            if (r.width * r.height > area) { area = r.width * r.height; best = img; }
        }
        return best;
    }

    function findAnchor(panel, opts) {
        const visit = findVisitButton(panel, opts);
        if (visit) return { el: rowOf(visit, panel), visit: visit, how: 'after-visit-row' };
        const img = largestPreviewImage(panel);
        if (img) return { el: rowOf(img, panel), visit: null, how: 'after-image' };
        return { el: null, visit: null, how: 'panel-top' };
    }

    // Colours and shape copied from Google's own buttons.
    function readTheme(panel, visit) {
        const win = panel.ownerDocument.defaultView;
        const cs = (el) => win.getComputedStyle(el);
        const theme = {};
        const pill = visit && ([...visit.querySelectorAll('*')].find(e => !isTransparent(cs(e).backgroundColor)) || visit);
        if (pill) {
            const s = cs(pill);
            theme.primaryBg = s.backgroundColor;
            theme.primaryFg = cs(pill.querySelector('span') || pill).color;
            theme.radius = s.borderRadius;
            theme.font = s.fontFamily;
        }
        // Share / Save: the widest filled buttons with a text label. (Small
        // overlay buttons on the photo, like "Search inside image", are
        // translucent black and must not win.) Google may paint the fill on
        // the button or on an element inside it.
        let best = null, bestW = -1;
        for (const b of panel.querySelectorAll('button, [role="button"]')) {
            if (b.closest('[data-docid]') || !(b.textContent || '').trim()) continue;
            const filled = [b, ...b.querySelectorAll('*')].find(e => !isTransparent(cs(e).backgroundColor));
            if (!filled) continue;
            const w = b.getBoundingClientRect().width || 0;
            if (w > bestW) { bestW = w; best = { bg: cs(filled).backgroundColor, fg: cs(b).color }; }
        }
        if (best) {
            theme.secondaryBg = best.bg;
            theme.secondaryFg = best.fg;
        }
        const text = panel.querySelector('h1, [role="heading"]');
        if (text) theme.mutedFg = cs(text).color;
        return theme;
    }

    const CSS = `
:host { display: block; margin: 12px 0 4px; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-family: var(--vin-font, Arial, sans-serif); }
a { display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 16px;
    border-radius: var(--vin-radius, 18px); text-decoration: none; font-size: 14px; font-weight: 500;
    line-height: 36px; white-space: nowrap; box-sizing: border-box; cursor: pointer; }
a:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.view { background: var(--vin-primary-bg, #0b57d0); color: var(--vin-primary-fg, #fff); }
.search { background: var(--vin-secondary-bg, rgba(127,127,127,.18)); color: var(--vin-secondary-fg, inherit); }
.view:hover, .search:hover { filter: brightness(1.08); }
.size { font-weight: 400; opacity: .8; font-variant-numeric: tabular-nums; }
.view[aria-disabled="true"] { opacity: .5; cursor: not-allowed; pointer-events: none; }
`;

    function applyTheme(host, theme) {
        const set = (k, v) => { if (v) host.style.setProperty(k, v); };
        set('--vin-primary-bg', theme.primaryBg);
        set('--vin-primary-fg', theme.primaryFg);
        set('--vin-secondary-bg', theme.secondaryBg);
        set('--vin-secondary-fg', theme.secondaryFg || theme.mutedFg);
        set('--vin-radius', theme.radius && theme.radius !== '0px' ? theme.radius : '');
        set('--vin-font', theme.font);
    }

    function setLinkTarget(a, newTab, noReferrer) {
        if (newTab) a.target = '_blank'; else a.removeAttribute('target');
        a.rel = noReferrer ? 'noopener noreferrer' : 'noopener';
    }

    /*
     * state: { panel, docid, result } or null (no preview open)
     * env:   { options, t(key), lang }
     */
    function render(doc, state, env, opts) {
        const existing = doc.querySelectorAll(HOST_TAG);
        if (!state || !state.panel) {
            existing.forEach(e => e.remove());
            return { action: existing.length ? 'removed' : 'none' };
        }
        const o = Object.assign({}, DEFAULT_OPTIONS, env && env.options);
        const result = state.result || {};
        const url = result.url || null;
        const searchSrc = (o.searchUsesThumbnail || !url) ? (result.thumb || url) : url;
        const key = [state.docid, url, searchSrc, result.width, result.height, JSON.stringify(o), env && env.lang].join('|');

        // Remove rows left in other (closed/replaced) panels.
        existing.forEach(e => { if (!state.panel.contains(e)) e.remove(); });
        let host = state.panel.querySelector(HOST_TAG);
        if (host && host.getAttribute('data-key') === key) return { action: 'kept', host: host };

        if (!o.showViewButton && !o.showSearchButton) {
            if (host) host.remove();
            return { action: 'hidden' };
        }

        const anchor = findAnchor(state.panel, opts);
        if (!host) {
            host = doc.createElement(HOST_TAG);
            host.attachShadow({ mode: 'open' });
        }
        // (Re)insert at the right place; Google may have moved things.
        if (anchor.el && anchor.el.parentElement) {
            if (anchor.el.nextSibling !== host) anchor.el.parentElement.insertBefore(host, anchor.el.nextSibling);
        } else if (state.panel.firstChild !== host) {
            state.panel.insertBefore(host, state.panel.firstChild);
        }
        host.setAttribute('data-key', key);
        host.setAttribute('data-placement', anchor.how);
        applyTheme(host, readTheme(state.panel, anchor.visit));

        const t = (env && env.t) || ((k) => ({ viewImage: 'View image', searchImage: 'Search by image', noImage: 'No full-size image found' })[k]);
        const sr = host.shadowRoot;
        while (sr.firstChild) sr.removeChild(sr.firstChild);
        const style = doc.createElement('style');
        style.textContent = CSS;
        sr.appendChild(style);
        const row = doc.createElement('div');
        row.className = 'row';
        row.setAttribute('part', 'row');

        if (o.showViewButton) {
            const a = doc.createElement('a');
            a.className = 'view';
            a.setAttribute('part', 'view-button');
            a.appendChild(icon(doc, ICON_IMAGE));
            const label = doc.createElement('span');
            label.textContent = o.viewButtonText || t('viewImage');
            a.appendChild(label);
            const size = o.showSize ? formatSize(result.width, result.height, env && env.lang) : '';
            if (size) {
                const s = doc.createElement('span');
                s.className = 'size';
                s.textContent = size;
                a.appendChild(s);
            }
            if (url) {
                a.href = url;
                setLinkTarget(a, o.openInNewTab, o.noReferrer);
                a.title = url;
            } else {
                a.setAttribute('aria-disabled', 'true');
                a.title = t('noImage');
            }
            row.appendChild(a);
        }

        if (o.showSearchButton && searchSrc) {
            const a = doc.createElement('a');
            a.className = 'search';
            a.setAttribute('part', 'search-button');
            a.appendChild(icon(doc, ICON_SEARCH));
            const label = doc.createElement('span');
            label.textContent = o.searchButtonText || t('searchImage');
            a.appendChild(label);
            a.href = lensUrl(searchSrc);
            setLinkTarget(a, o.searchInNewTab, false);
            row.appendChild(a);
        }

        sr.appendChild(row);
        return { action: 'rendered', host: host, placement: anchor.how };
    }

    const api = { render, findVisitButton, findAnchor, formatSize, lensUrl, DEFAULT_OPTIONS, HOST_TAG };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.ViewImageUI = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
