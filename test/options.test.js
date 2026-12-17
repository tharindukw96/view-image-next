const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const en = JSON.parse(fs.readFileSync(path.join(root, '_locales/en/messages.json'), 'utf8'));

// Loads options.html with a fake chrome.* API backed by a plain object.
function load(stored = {}) {
    const html = fs.readFileSync(path.join(root, 'options/options.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
    const dom = new JSDOM(html, { runScripts: 'outside-only' });
    const w = dom.window;
    const store = Object.assign({}, stored);
    w.chrome = {
        i18n: { getMessage: (k) => (en[k] && en[k].message) || '', getUILanguage: () => 'en' },
        storage: { sync: {
            get: (defaults, cb) => cb(Object.assign({}, defaults, store)),
            set: (obj, cb) => { Object.assign(store, obj); cb && cb(); }
        } }
    };
    w.eval(fs.readFileSync(path.join(root, 'src/defaults.js'), 'utf8'));
    w.eval(fs.readFileSync(path.join(root, 'options/options.js'), 'utf8'));
    return { w, doc: w.document, store };
}
const field = (doc, name) => doc.querySelector(`[name="${name}"]`);

test('every setting has a control, and every control is a setting', () => {
    const { doc } = load();
    const DEFAULTS = require('../src/defaults.js');
    const names = [...doc.querySelectorAll('input[name], select[name]')].map(e => e.name).sort();
    assert.deepEqual(names, Object.keys(DEFAULTS).sort());
});

test('shows defaults and translated labels', () => {
    const { doc } = load();
    assert.equal(field(doc, 'showViewButton').checked, true);
    assert.equal(field(doc, 'noReferrer').checked, false);
    assert.equal(field(doc, 'labelLanguage').value, 'page');
    assert.equal(field(doc, 'viewButtonText').placeholder, 'View image');
    assert.equal(doc.querySelector('h1').textContent, en.settingsTitle.message);
    for (const el of doc.querySelectorAll('[data-i18n]')) {
        assert.ok(en[el.getAttribute('data-i18n')], 'missing en message: ' + el.getAttribute('data-i18n'));
    }
});

test('shows stored values', () => {
    const { doc } = load({ noReferrer: true, labelLanguage: 'browser', viewButtonText: 'Open' });
    assert.equal(field(doc, 'noReferrer').checked, true);
    assert.equal(field(doc, 'labelLanguage').value, 'browser');
    assert.equal(field(doc, 'viewButtonText').value, 'Open');
});

test('changes are saved immediately', () => {
    const { w, doc, store } = load();
    const cb = field(doc, 'showSize');
    cb.checked = false;
    cb.dispatchEvent(new w.Event('change'));
    assert.equal(store.showSize, false);
    const sel = field(doc, 'labelLanguage');
    sel.value = 'browser';
    sel.dispatchEvent(new w.Event('change'));
    assert.equal(store.labelLanguage, 'browser');
    const txt = field(doc, 'searchButtonText');
    txt.value = '  Lens  ';
    txt.dispatchEvent(new w.Event('input'));
    assert.equal(store.searchButtonText, 'Lens');
    assert.equal(doc.getElementById('status').textContent, 'Saved');
});

test('reset restores every default', () => {
    const { doc, store } = load({ showSize: false, noReferrer: true, viewButtonText: 'x' });
    doc.getElementById('reset').click();
    assert.deepEqual(Object.assign({}, store), require('../src/defaults.js'));
    assert.equal(field(doc, 'showSize').checked, true);
    assert.equal(field(doc, 'viewButtonText').value, '');
});

test('store limits: names and description fit Chrome and Firefox', () => {
    require('child_process').execSync('node scripts/build-manifest.js', { cwd: root, stdio: 'ignore' });
    const chrome = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
    const firefox = JSON.parse(fs.readFileSync(path.join(root, 'dist/firefox/manifest.json'), 'utf8'));
    assert.ok(chrome.name.length <= 75, 'Chrome name ' + chrome.name.length);
    assert.ok(firefox.name.length <= 45, 'Firefox name ' + firefox.name.length);
    assert.ok(chrome.short_name.length <= 12, 'short_name ' + chrome.short_name.length);
    assert.ok(chrome.description.length <= 132, 'description ' + chrome.description.length);
    assert.equal(firefox.browser_specific_settings.gecko.id, 'originally@thorincode12');
    assert.match(firefox.browser_specific_settings.gecko.id, /^[a-zA-Z0-9-._]*@[a-zA-Z0-9-._]+$/);
});
