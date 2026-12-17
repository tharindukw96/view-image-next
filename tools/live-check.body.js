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
