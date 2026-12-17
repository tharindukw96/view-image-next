// Paste into DevTools on a Google Images page (after scrolling a bit) to
// save a regression fixture. Downloads capture-<host>-<lang>.json.gz with the
// inline result scripts and the scroll/preview responses. Put it in
// test/captures/ and `npm test` will check it. It contains your search, so
// don't share it publicly.
(async () => {
    const isData = (u) => /\/async\/imgv|\/search\?.*[?&]async=/.test(u);
    const inline = [...document.querySelectorAll('script:not([src])')].map(s => s.textContent).filter(t => t.includes('encrypted-tbn'));
    const responses = [];
    for (const e of performance.getEntriesByType('resource')) {
        if (!isData(e.name)) continue;
        try { responses.push({ path: new URL(e.name).pathname, body: await (await fetch(e.name, { credentials: 'include' })).text() }); } catch (err) {}
    }
    const tiles = [...new Set([...document.querySelectorAll('[data-docid]')].map(e => e.getAttribute('data-docid')))];
    const json = JSON.stringify({ capturedAt: new Date().toISOString(), host: location.host, lang: document.documentElement.lang, tiles, inline, responses });
    const gz = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
    const name = 'capture-' + location.host.replace(/^www\./, '') + '-' + document.documentElement.lang + '.json.gz';
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(gz), download: name });
    document.body.appendChild(a); a.click(); a.remove();
    return { file: name, inlineScripts: inline.length, responses: responses.length, tiles: tiles.length };
})();
