/*
 * Runs in the page's own JS world (MV3 "world": "MAIN") at document_start.
 * Watches only the two Google endpoints that carry result data
 * (/search?...&async=... for scrolling, /async/imgv for the preview panel),
 * extracts records, and hands them to the isolated content script.
 * It never changes requests or responses.
 */
(function () {
    'use strict';
    const F = globalThis.ViewImageFinder;
    if (!F || globalThis.__viewImageHooked) return;
    globalThis.__viewImageHooked = true;

    const CHANNEL = 'view-image-next:records';

    function publish(text) {
        if (typeof text !== 'string' || text.indexOf('encrypted-tbn') === -1) return;
        const records = F.extractRecords(text);
        if (records.length) window.postMessage({ channel: CHANNEL, records: records }, location.origin);
    }

    const XHR = XMLHttpRequest.prototype;
    const origOpen = XHR.open;
    const origSend = XHR.send;
    XHR.open = function (method, url) {
        this.__viUrl = url;
        return origOpen.apply(this, arguments);
    };
    XHR.send = function () {
        if (F.isDataEndpoint(String(this.__viUrl || ''))) {
            this.addEventListener('load', function () {
                try {
                    if (this.responseType === '' || this.responseType === 'text') publish(this.responseText);
                } catch (e) { /* never break the page */ }
            });
        }
        return origSend.apply(this, arguments);
    };

    const origFetch = window.fetch;
    if (origFetch) {
        window.fetch = function (input) {
            const p = origFetch.apply(this, arguments);
            try {
                const url = typeof input === 'string' ? input : (input && input.url) || '';
                if (F.isDataEndpoint(url)) {
                    p.then(function (res) { return res.clone().text(); })
                        .then(publish)
                        .catch(function () {});
                }
            } catch (e) { /* never break the page */ }
            return p;
        };
    }
})();
