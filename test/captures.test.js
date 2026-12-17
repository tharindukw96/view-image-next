// Runs against real captures saved with tools/capture-fixture.js
// (test/captures/*.json or *.json.gz).
//
// Note: the capture tool re-downloads the scroll responses, and Google
// returns slightly different results each time, so a few tiles in a
// capture can be missing from its own responses. The threshold allows for
// that; the installed extension reads the original responses.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const F = require('../src/finder.js');

const dir = path.join(__dirname, 'captures');
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /\.json(\.gz)?$/.test(f)) : [];

function load(file) {
    let buf = fs.readFileSync(path.join(dir, file));
    if (file.endsWith('.gz')) buf = zlib.gunzipSync(buf);
    return JSON.parse(buf.toString('utf8'));
}

test('real captures', { skip: files.length === 0 && 'no captures yet (see tools/capture-fixture.js)' }, async (t) => {
    for (const f of files) {
        await t.test(f, () => {
            const cap = load(f);
            const idx = new F.ImageIndex();
            for (const s of cap.inline) idx.addText(s);
            for (const r of cap.responses) idx.addText(r.body);
            const ok = cap.tiles.filter(id => idx.has(id) && F.isUsableOriginal(idx.get(id).url));
            assert.ok(ok.length >= 0.95 * cap.tiles.length, `${ok.length}/${cap.tiles.length} tiles resolved`);
            // Every record must be a clean http(s) URL with real dimensions.
            for (const r of idx.map.values()) {
                assert.ok(!/\\/.test(r.url), `undecoded escape in ${r.docid}`);
                assert.ok(r.width > 0 && r.height > 0, `missing size for ${r.docid}`);
            }
            // First-page records must be complete (no re-download involved).
            const firstPage = new F.ImageIndex();
            for (const s of cap.inline) firstPage.addText(s);
            assert.ok(firstPage.size >= 50, `only ${firstPage.size} first-page records`);
        });
    }
});
