/*
 * Isolated-world content script. Week 1 scope: keep the docid -> original
 * URL index complete and report what the open preview resolves to.
 * The button UI (week 2) listens for the "view-image-next:panel" event.
 */
(function () {
    'use strict';
    const F = globalThis.ViewImageFinder;
    const CHANNEL = 'view-image-next:records';
    const index = new F.ImageIndex();
    const seenScripts = new WeakSet();
    let lastKey = '';
    let fromNetwork = 0;

    // Debug readout for testing: run localStorage.viewImageNextDebug = '1'
    // on Google, reload, and the extension writes its state to
    // <html data-vin-*> attributes, which page scripts and DevTools can read.
    let debug = false;
    try { debug = localStorage.getItem('viewImageNextDebug') === '1'; } catch (e) { /* storage blocked */ }
    function report(panel) {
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
        let badge = document.getElementById('vin-debug-badge');
        if (!badge && document.body) {
            badge = document.createElement('div');
            badge.id = 'vin-debug-badge';
            badge.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147483647;background:#111;color:#7f7;font:12px/1.4 monospace;padding:6px 8px;border-radius:6px;pointer-events:none;white-space:pre';
            document.body.appendChild(badge);
        }
        if (panel !== undefined) {
            root.setAttribute('data-vin-panel', panel ? [panel.docid, panel.result.source, panel.result.width + 'x' + panel.result.height, panel.result.url ? 'url' : 'no-url'].join('|') : '');
        }
        if (badge) {
            badge.textContent = 'View Image (next) debug\n' +
                'resolved ' + resolved + ' / ' + tiles.size + ' tiles' +
                '  (records ' + index.size + ', from network ' + fromNetwork + ')\n' +
                'preview: ' + (root.getAttribute('data-vin-panel') || 'none');
        }
    }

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
            check();
        }
    });

    function check() {
        const open = F.findOpenPanel(document, index);
        if (!open) {
            if (lastKey) {
                lastKey = '';
                document.dispatchEvent(new CustomEvent('view-image-next:panel', { detail: null }));
            }
            report(null);
            return;
        }
        const result = F.resolveImage({ docid: open.docid, index: index, panel: open.el, location: location.href });
        const key = open.docid + '|' + result.url;
        report({ docid: open.docid, result: result });
        if (key === lastKey) return;
        lastKey = key;
        document.dispatchEvent(new CustomEvent('view-image-next:panel', {
            detail: { docid: open.docid, result: result }
        }));
    }

    let pending = false;
    const observer = new MutationObserver(function (mutations) {
        for (const m of mutations) {
            for (const n of m.addedNodes) {
                if (n.nodeType !== 1) continue;
                if (n.tagName === 'SCRIPT') scanScripts(n.parentNode);
                else if (n.querySelector && n.querySelector('script:not([src])')) scanScripts(n);
            }
        }
        if (!pending) {
            pending = true;
            requestAnimationFrame(function () { pending = false; check(); });
        }
    });

    function start() {
        scanScripts(document);
        observer.observe(document.documentElement, {
            childList: true, subtree: true,
            attributes: true, attributeFilter: ['data-id', 'src', 'style', 'aria-hidden']
        });
        check();
    }

    // Small debugging hook for the console and for the live check tool.
    globalThis.ViewImageNext = {
        index: index,
        current: function () {
            const open = F.findOpenPanel(document, index);
            return open ? Object.assign({ docid: open.docid }, F.resolveImage({ docid: open.docid, index: index, panel: open.el, location: location.href })) : null;
        }
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
})();
