// Like live-check, but scrolls the results first (5 pages) so the
// async scroll responses are included. Paste into the DevTools console.
(async () => {
    performance.setResourceTimingBufferSize(20000);
    for (let i = 0; i < 5; i++) { window.scrollTo(0, document.body.scrollHeight); await new Promise(r => setTimeout(r, 2200)); }
    window.scrollTo(0, 0);
    const F = globalThis.ViewImageFinder;
    const idx = new F.ImageIndex();
    for (const s of document.querySelectorAll('script:not([src])')) idx.addText(s.textContent);
    const inline = idx.size;
    const ents = performance.getEntriesByType('resource').map(e => e.name).filter(F.isDataEndpoint);
    for (const u of ents) { try { idx.addText(await (await fetch(u, { credentials: 'include' })).text()); } catch (e) {} }
    const tiles = [...new Set([...document.querySelectorAll('[data-docid]')].map(e => e.getAttribute('data-docid')))];
    const ok = tiles.filter(id => idx.has(id) && F.isUsableOriginal(idx.get(id).url));
    const report = {
        browser: navigator.userAgent.match(/(Firefox|Chrome|Edg)\/[\d.]+/)?.[0],
        signedIn: !!document.querySelector('a[href*="SignOutOptions"]'),
        recordsInline: inline,
        asyncResponses: ents.length,
        tiles: tiles.length,
        resolved: ok.length,
        coveragePct: tiles.length ? +(100 * ok.length / tiles.length).toFixed(1) : 0
    };
    console.log('%cVIEW IMAGE CHECK: ' + report.resolved + ' / ' + report.tiles + ' resolved (' + report.coveragePct + '%)', 'font-size:20px;font-weight:bold;color:#0a7');
    console.table(report);
    window.__viewImageIndex = idx;
    return report;
})();
