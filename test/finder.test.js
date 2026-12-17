const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const F = require('../src/finder.js');
const fx = require('./fixtures.js');

test('extracts records from first-page inline script and decodes \\u escapes', () => {
    const recs = F.extractRecords(fx.inlinePage);
    assert.equal(recs.length, 2);
    assert.equal(recs[0].docid, 'NjWp83BrXrqwFM');
    assert.equal(recs[0].url, 'https://upload.wikimedia.org/wikipedia/commons/2/25/Siam_lilacpoint.jpg?utm_source=en.wikipedia.org&utm_content=original');
    // Google's order is [url, height, width]: 1000 tall, 982 wide.
    assert.equal(recs[0].width, 982);
    assert.equal(recs[0].height, 1000);
    assert.match(recs[0].thumb, /^https:\/\/encrypted-tbn0\.gstatic\.com\/images\?q=tbn:/);
});

test('extracts records from async (escaped) scroll responses — results past page one', () => {
    const recs = F.extractRecords(fx.asyncSearchPage);
    assert.deepEqual(recs.map(r => r.docid), ['mcaBw0fmdi0ozM', 'wK95g4xxLaAZ_M']);
    assert.equal(recs[0].url, 'https://media.example.net/a/b/c.jpg');
    assert.ok(!recs[1].url.includes('\\'), 'no leftover backslashes');
});

test('handles two levels of escaping too', () => {
    const twice = fx.asyncRecord('aaaaaaaaaaaaaM', 'https://x.example/y.jpg', 10, 20).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const recs = F.extractRecords(twice);
    assert.equal(recs.length, 1);
    assert.equal(recs[0].url, 'https://x.example/y.jpg');
});

test('keeps huge dimensions as numbers (#131 15MP+, #169 raw images)', () => {
    const r = F.extractRecords(fx.asyncSearchPage)[1];
    assert.equal(r.width * r.height, 24_000_000);
    assert.equal(r.url, 'https://images.example.com/raw/IMG_0001.CR2.jpg?w=4000');
});

test('dimensions follow Google order [url, height, width] (live: 1,800 x 1,200 badge)', () => {
    const r = F.extractRecords(fx.inlineRecord('q6J0gGd-lbEs7M', 'https://e.example/lake.jpg', 1200, 1800))[0];
    assert.equal(r.width, 1800);
    assert.equal(r.height, 1200);
});

test('text without results is ignored cheaply', () => {
    assert.deepEqual(F.extractRecords('<html>nothing here</html>'), []);
    assert.deepEqual(F.extractRecords(null), []);
});

test('rejects thumbnails, data: and blob: as originals (#207 blank page)', () => {
    assert.equal(F.isUsableOriginal('data:image/jpeg;base64,AAAA'), false);
    assert.equal(F.isUsableOriginal('blob:https://www.google.com/123'), false);
    assert.equal(F.isUsableOriginal('https://encrypted-tbn0.gstatic.com/images?q=tbn:abc'), false);
    assert.equal(F.isUsableOriginal('https://example.com/a.jpg'), true);
});

test('unwraps Google redirect links (#239 redirect notice)', () => {
    assert.equal(F.unwrapGoogleRedirect('https://www.google.com/url?q=https://example.com/a.jpg&sa=U'), 'https://example.com/a.jpg');
    assert.equal(F.unwrapGoogleRedirect('https://www.google.co.uk/imgres?imgurl=https%3A%2F%2Fexample.com%2Fb.png&imgrefurl=x'), 'https://example.com/b.png');
    assert.equal(F.unwrapGoogleRedirect('https://example.com/c.jpg'), 'https://example.com/c.jpg');
    assert.equal(F.isUsableOriginal('https://www.google.com/url?q=https://e.com/a.jpg'), false);
});

test('index keeps a good URL and only upgrades a bad one', () => {
    const idx = new F.ImageIndex();
    idx.addRecords([{ docid: 'abcdefghijklmM', url: 'data:x', thumb: 't' }]);
    idx.addRecords([{ docid: 'abcdefghijklmM', url: 'https://ok.example/1.jpg', thumb: 't' }]);
    idx.addRecords([{ docid: 'abcdefghijklmM', url: 'https://other.example/2.jpg', thumb: 't' }]);
    assert.equal(idx.get('abcdefghijklmM').url, 'https://ok.example/1.jpg');
});

test('only the two data endpoints are watched', () => {
    assert.equal(F.isDataEndpoint('https://www.google.com/search?q=cats&udm=2&async=_fmt:prog'), true);
    assert.equal(F.isDataEndpoint('/async/imgv?docid=x&async=1'), true);
    assert.equal(F.isDataEndpoint('https://www.google.com/search?q=cats&udm=2'), false);
    assert.equal(F.isDataEndpoint('https://www.google.com/log?format=json'), false);
    assert.equal(F.isDataEndpoint('https://evil.example/search?async=1'), false);
});

// ---------- DOM: preview panel ----------

function panelDom(inner) {
    // Mirrors the live structure: wrappers with data-id="mosaic"/"trc", the
    // panel with data-id=<docid>, related images under [data-docid].
    const dom = new JSDOM(`<body>
      <div data-id="trc"></div>
      <div data-id="mosaic" data-viewer-group="1"><div data-docid="NjWp83BrXrqwFM"><img src="https://encrypted-tbn0.gstatic.com/images?q=tbn:a"></div></div>
      <div id="panel" data-id="NjWp83BrXrqwFM" data-viewer-type="1">${inner}
        <div data-docid="Td7rnZ6yncukOM"><img src="https://related.example/should-not-pick.jpg"></div>
        <a target="_blank" href="https://en.wikipedia.org/wiki/Cat">Visit</a>
      </div></body>`, { url: 'https://www.google.com/search?q=cats&udm=2' });
    return dom.window.document;
}
const allVisible = { isVisible: () => true };

test('finds the open panel by docid, skipping mosaic/trc wrappers', () => {
    const doc = panelDom('');
    const idx = new F.ImageIndex();
    idx.addText(fx.inlinePage);
    const open = F.findOpenPanel(doc, idx, allVisible);
    assert.equal(open.docid, 'NjWp83BrXrqwFM');
    assert.equal(open.el.id, 'panel');
});

test('no panel when nothing visible', () => {
    const doc = panelDom('');
    assert.equal(F.findOpenPanel(doc, new F.ImageIndex(), { isVisible: () => false }), null);
});

test('resolve: Google data wins', () => {
    const doc = panelDom('<img src="data:image/jpeg;base64,AA">');
    const idx = new F.ImageIndex();
    idx.addText(fx.inlinePage);
    const open = F.findOpenPanel(doc, idx, allVisible);
    const r = F.resolveImage({ docid: open.docid, index: idx, panel: open.el });
    assert.equal(r.source, 'data');
    assert.equal(r.width, 982);
    assert.match(r.url, /Siam_lilacpoint\.jpg/);
});

test('resolve fallback: full-size panel <img>, never data:/thumbnail/related (#207)', () => {
    const doc = panelDom(`
        <img src="data:image/jpeg;base64,AA">
        <img src="https://encrypted-tbn0.gstatic.com/images?q=tbn:zz">
        <img id="main" src="https://cdn.example.com/full.jpg">`);
    const main = doc.getElementById('main');
    Object.defineProperty(main, 'naturalWidth', { value: 2400 });
    const r = F.resolveImage({ docid: 'NjWp83BrXrqwFM', index: new F.ImageIndex(), panel: doc.getElementById('panel') });
    assert.equal(r.source, 'preview-img');
    assert.equal(r.url, 'https://cdn.example.com/full.jpg');
});

test('resolve fallback: imgurl= link, then nothing (but thumbnail kept for #150)', () => {
    const doc = panelDom('<a href="/imgres?imgurl=https%3A%2F%2Fe.example%2Fz.webp">x</a>');
    const r = F.resolveImage({ docid: 'NjWp83BrXrqwFM', index: new F.ImageIndex(), panel: doc.getElementById('panel') });
    assert.equal(r.url, 'https://e.example/z.webp');
    assert.equal(r.source, 'imgurl');

    const idx = new F.ImageIndex();
    idx.addRecords([{ docid: 'NjWp83BrXrqwFM', url: 'data:x', thumb: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:t' }]);
    const none = F.resolveImage({ docid: 'NjWp83BrXrqwFM', index: idx, panel: panelDom('').getElementById('panel') });
    assert.equal(none.url, null);
    assert.equal(none.source, 'none');
    assert.match(none.thumb, /encrypted-tbn0/);
});

test('fast enough: 1 MB response with 200 results in well under 50 ms', () => {
    let body = '';
    for (let i = 0; i < 200; i++) {
        const id = ('r' + i).padEnd(13, 'x') + 'M';
        body += 'x'.repeat(4500) + fx.asyncRecord(id, `https://img${i}.example.com/p/${i}.jpg`, 800, 600);
    }
    assert.ok(body.length > 900_000);
    const t0 = performance.now();
    const recs = F.extractRecords(body);
    const ms = performance.now() - t0;
    assert.equal(recs.length, 200);
    assert.ok(ms < 50, `took ${ms.toFixed(1)} ms`);
});
