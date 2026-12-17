/*
 * Isolated-world content script.
 * Keeps the docid -> original URL index complete (inline page data + records
 * forwarded by page-hook.js) and keeps the button row in the open preview
 * up to date.
 */
(function () {
    'use strict';
    const F = globalThis.ViewImageFinder;
    const UI = globalThis.ViewImageUI;
    const S = globalThis.ViewImageStrings;
    const CHANNEL = 'view-image-next:records';
    const index = new F.ImageIndex();
    const seenScripts = new WeakSet();
    let lastKey = '';
    let fromNetwork = 0;
    let options = Object.assign({}, UI.DEFAULT_OPTIONS);

    const ext = typeof chrome !== 'undefined' ? chrome : (typeof browser !== 'undefined' ? browser : null);

    // ---- options -------------------------------------------------------
    function loadOptions() {
        try {
            ext.storage.sync.get(UI.DEFAULT_OPTIONS, function (stored) {
                options = Object.assign({}, UI.DEFAULT_OPTIONS, stored || {});
                schedule();
            });
            ext.storage.onChanged.addListener(function (changes, area) {
                if (area !== 'sync') return;
                for (const k of Object.keys(changes)) options[k] = changes[k].newValue;
                schedule();
            });
        } catch (e) { /* storage unavailable: defaults */ }
    }

    function env() {
        const lang = options.labelLanguage === 'browser'
            ? ((ext && ext.i18n && ext.i18n.getUILanguage && ext.i18n.getUILanguage()) || navigator.language)
            : (document.documentElement.lang || navigator.language);
        return { options: options, lang: lang, t: S.translator(lang) };
    }

    // ---- debug readout ---------------------------------------------------
    // localStorage.viewImageNextDebug = '1' on Google, reload: a badge shows
    // the extension's state; the same values go to <html data-vin-*>.
    let debug = false;
    try { debug = localStorage.getItem('viewImageNextDebug') === '1'; } catch (e) { /* storage blocked */ }
    function report(panel, rendered) {
        if (!debug) return;
        const root = document.documentElement;
        const tiles = new Set();
        for (const el of document.querySelectorAll('[data-docid]')) tiles.add(el.getAttribute('data-docid'));
        let resolved = 0;
        for (const id of tiles) { const r = index.get(id); if (r && F.isUsableOriginal(r.url)) resolved++; }
        root.setAttribute('data-vin-records', String(index.size));
        root.setAttribute('data-vin-network-records', String(fromNetwork));
        root.setAttribute('data-vin-tiles', String(tiles.size));
        root.setAttribute('data-vin-resolved', String(resolved));
        root.setAttribute('data-vin-panel', panel ? [panel.docid, panel.result.source, panel.result.width + 'x' + panel.result.height, panel.result.url ? 'url' : 'no-url'].join('|') : '');
        if (rendered) root.setAttribute('data-vin-ui', rendered.action + (rendered.placement ? '|' + rendered.placement : ''));
        try { root.setAttribute('data-vin-ext', ext.runtime.id + '|' + (ext.runtime.getManifest().version_name || ext.runtime.getManifest().version)); } catch (e) { /* ignore */ }
        let badge = document.getElementById('vin-debug-badge');
        if (!badge && document.body) {
            badge = document.createElement('div');
            badge.id = 'vin-debug-badge';
            badge.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147483647;background:#111;color:#7f7;font:12px/1.4 monospace;padding:6px 8px;border-radius:6px;pointer-events:none;white-space:pre';
            document.body.appendChild(badge);
        }
        if (badge) {
            badge.textContent = 'View Image (next) debug\n' +
                'resolved ' + resolved + ' / ' + tiles.size + ' tiles' +
                '  (records ' + index.size + ', from network ' + fromNetwork + ')\n' +
                'preview: ' + (root.getAttribute('data-vin-panel') || 'none') +
                '\nbuttons: ' + (root.getAttribute('data-vin-ui') || '-');
        }
    }

    // ---- index -----------------------------------------------------------
    function scanScripts(root) {
        const scripts = (root || document).querySelectorAll('script:not([src])');
        for (const s of scripts) {
            if (seenScripts.has(s)) continue;
            seenScripts.add(s);
            index.addText(s.textContent);
        }
    }

    window.addEventListener('message', function (e) {
        if (e.source !== window || !e.data || e.data.channel !== CHANNEL) return;
        if (Array.isArray(e.data.records)) {
            fromNetwork += e.data.records.length;
            index.addRecords(e.data.records);
            schedule();
        }
    });

    // ---- main check ------------------------------------------------------
    function check() {
        const open = F.findOpenPanel(document, index);
        if (!open) {
            const rendered = UI.render(document, null, env());
            if (lastKey) {
                lastKey = '';
                document.dispatchEvent(new CustomEvent('view-image-next:panel', { detail: null }));
            }
            report(null, rendered);
            return;
        }
        const result = F.resolveImage({ docid: open.docid, index: index, panel: open.el, location: location.href });
        const state = { panel: open.el, docid: open.docid, result: result };
        const rendered = UI.render(document, state, env());
        report({ docid: open.docid, result: result }, rendered);
        const key = open.docid + '|' + result.url;
        if (key === lastKey) return;
        lastKey = key;
        document.dispatchEvent(new CustomEvent('view-image-next:panel', {
            detail: { docid: open.docid, result: result }
        }));
    }

    let pending = false;
    function schedule() {
        if (pending) return;
        pending = true;
        requestAnimationFrame(function () { pending = false; check(); });
    }

    const observer = new MutationObserver(function (mutations) {
        let relevant = false;
        for (const m of mutations) {
            // Changes to our own row (or the debug badge) are not news.
            const t = m.target;
            if (t && (t.nodeName === UI.HOST_TAG.toUpperCase() || t.id === 'vin-debug-badge')) continue;
            if (t && t.nodeType === 1 && t.closest && t.closest(UI.HOST_TAG)) continue;
            relevant = true;
            for (const n of m.addedNodes) {
                if (n.nodeType !== 1) continue;
                if (n.tagName === 'SCRIPT') scanScripts(n.parentNode);
                else if (n.querySelector && n.querySelector('script:not([src])')) scanScripts(n);
            }
        }
        if (relevant) schedule();
    });

    function start() {
        scanScripts(document);
        observer.observe(document.documentElement, {
            childList: true, subtree: true,
            attributes: true, attributeFilter: ['data-id', 'src', 'style', 'aria-hidden']
        });
        // The preview-image fallback needs the image's real size, which is
        // only known once it has loaded. Load events don't bubble: capture.
        document.addEventListener('load', function (e) {
            if (e.target && e.target.tagName === 'IMG') schedule();
        }, true);
        loadOptions();
        devReloadCheck();
        check();
    }

    // Dev builds only (npm run build:dev): ask the background worker whether
    // the files on disk changed, so an unpacked extension picks up a rebuild
    // when the Google page is reloaded.
    function devReloadCheck() {
        try {
            if (ext && ext.runtime && ext.runtime.getManifest && ext.runtime.getManifest().version_name === 'dev') {
                const buildId = typeof VIN_BUILD_ID !== 'undefined' ? VIN_BUILD_ID : '';
                ext.runtime.sendMessage({ type: 'vin-dev-check', buildId: buildId }, function () { void (ext.runtime.lastError); });
            }
        } catch (e) { /* not a dev build */ }
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
})();
