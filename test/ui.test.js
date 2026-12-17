const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const UI = require('../src/ui.js');
const S = require('../src/strings.js');

// Mirrors the live preview panel (2026-12-18): header, preview image, a row
// with the title link and Google's "Visit" pill, a Share/Save row, related.
function panelDoc(opts = {}) {
    const visit = opts.noVisit ? '' : `
        <a href="https://kids.example.org/red-panda" target="_blank"><div style="background-color: rgb(168, 199, 250); border-radius: 36px"><span style="color: rgb(6, 46, 111)">Visit</span><svg></svg></div></a>`;
    const img = opts.noImage ? '' : `<div id="imgrow"><img id="preview" src="https://cdn.example.org/panda.jpg"></div>`;
    const dom = new JSDOM(`<html lang="${opts.lang || 'en'}"><body>
      <div id="panel" data-id="2A_905B3O9aPfM">
        <div id="header"><a href="https://kids.example.org" target="_blank">National Geographic Kids</a></div>
        ${img}
        <div id="titlerow"><a href="https://kids.example.org/red-panda" target="_blank"><h1>Red Panda | National Geographic Kids</h1></a>${visit}</div>
        <div id="actions"><button style="background-color: rgb(60, 64, 67)">Share</button><button>Save</button></div>
        <div data-docid="Td7rnZ6yncukOM"><a href="https://related.example/x" target="_blank"><span>Visit</span><svg></svg></a></div>
      </div></body></html>`, { url: 'https://www.google.com/search?q=red+panda&udm=2' });
    return dom.window.document;
}
const visible = { isVisible: () => true };
const result = { url: 'https://cdn.example.org/panda.jpg', width: 1200, height: 675, thumb: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:abc', source: 'data' };
function render(doc, res = result, options = {}, lang = 'en') {
    const panel = doc.getElementById('panel');
    return UI.render(doc, { panel, docid: '2A_905B3O9aPfM', result: res }, { options, lang, t: S.translator(lang) }, visible);
}
const sr = (doc) => doc.querySelector(UI.HOST_TAG).shadowRoot;

test('finds Google\'s Visit pill, not the title link or a related result', () => {
    const doc = panelDoc();
    const v = UI.findVisitButton(doc.getElementById('panel'), visible);
    assert.equal(v.textContent.trim(), 'Visit');
    assert.ok(!v.closest('[data-docid]'));
});

test('renders a row right after the title/Visit row', () => {
    const doc = panelDoc();
    const r = render(doc);
    assert.equal(r.action, 'rendered');
    assert.equal(r.placement, 'after-visit-row');
    assert.equal(doc.getElementById('titlerow').nextElementSibling.tagName, UI.HOST_TAG.toUpperCase());
    const view = sr(doc).querySelector('a.view');
    assert.equal(view.href, result.url);
    assert.equal(view.target, '_blank');
    assert.equal(view.rel, 'noopener');
    assert.match(view.textContent, /View image/);
    assert.match(view.textContent, /1,200 × 675/);
    assert.equal(view.hasAttribute('download'), false, 'never a download link (#261)');
});

test('Search by image goes to Google Lens with the original URL', () => {
    const doc = panelDoc();
    render(doc);
    const s = sr(doc).querySelector('a.search');
    assert.equal(s.href, 'https://lens.google.com/uploadbyurl?url=' + encodeURIComponent(result.url));
    assert.match(s.textContent, /Search by image/);
});

test('copies Google\'s colours and shape', () => {
    const doc = panelDoc();
    render(doc);
    const host = doc.querySelector(UI.HOST_TAG);
    assert.equal(host.style.getPropertyValue('--vin-primary-bg'), 'rgb(168, 199, 250)');
    assert.equal(host.style.getPropertyValue('--vin-primary-fg'), 'rgb(6, 46, 111)');
    assert.equal(host.style.getPropertyValue('--vin-radius'), '36px');
    assert.equal(host.style.getPropertyValue('--vin-secondary-bg'), 'rgb(60, 64, 67)');
});

test('idempotent: same state keeps the row, no DOM churn', () => {
    const doc = panelDoc();
    render(doc);
    const host = doc.querySelector(UI.HOST_TAG);
    const r = render(doc);
    assert.equal(r.action, 'kept');
    assert.equal(doc.querySelector(UI.HOST_TAG), host);
    assert.equal(doc.querySelectorAll(UI.HOST_TAG).length, 1);
});

test('updates when the result changes (next image)', () => {
    const doc = panelDoc();
    render(doc);
    const r = render(doc, Object.assign({}, result, { url: 'https://cdn.example.org/other.png', width: 640, height: 793 }));
    assert.equal(r.action, 'rendered');
    assert.equal(sr(doc).querySelector('a.view').href, 'https://cdn.example.org/other.png');
    assert.match(sr(doc).querySelector('a.view').textContent, /640 × 793/);
});

test('comes back when Google redraws and drops it', () => {
    const doc = panelDoc();
    render(doc);
    doc.querySelector(UI.HOST_TAG).remove();
    assert.equal(render(doc).action, 'rendered');
    assert.equal(doc.querySelectorAll(UI.HOST_TAG).length, 1);
});

test('removed when the preview closes', () => {
    const doc = panelDoc();
    render(doc);
    assert.equal(UI.render(doc, null, {}).action, 'removed');
    assert.equal(doc.querySelectorAll(UI.HOST_TAG).length, 0);
});

test('no original found: View image disabled, search falls back to the thumbnail (#150)', () => {
    const doc = panelDoc();
    render(doc, { url: null, width: 0, height: 0, thumb: result.thumb, source: 'none' });
    const view = sr(doc).querySelector('a.view');
    assert.equal(view.getAttribute('aria-disabled'), 'true');
    assert.equal(view.hasAttribute('href'), false);
    assert.equal(view.title, 'No full-size image found');
    assert.equal(sr(doc).querySelector('a.search').href, UI.lensUrl(result.thumb));
});

test('options: new tab, no-referrer, custom text, hidden size, thumbnail search', () => {
    const doc = panelDoc();
    render(doc, result, { openInNewTab: false, noReferrer: true, viewButtonText: 'Open', showSize: false, searchUsesThumbnail: true });
    const view = sr(doc).querySelector('a.view');
    assert.equal(view.hasAttribute('target'), false);
    assert.equal(view.rel, 'noopener noreferrer');
    assert.equal(view.textContent.trim(), 'Open');
    assert.equal(sr(doc).querySelector('.size'), null);
    assert.equal(sr(doc).querySelector('a.search').href, UI.lensUrl(result.thumb));
});

test('options: buttons can be hidden', () => {
    let doc = panelDoc();
    render(doc, result, { showSearchButton: false });
    assert.equal(sr(doc).querySelector('a.search'), null);
    doc = panelDoc();
    assert.equal(render(doc, result, { showViewButton: false, showSearchButton: false }).action, 'hidden');
    assert.equal(doc.querySelectorAll(UI.HOST_TAG).length, 0);
});

test('placement fallbacks: after the preview image, then top of panel', () => {
    let doc = panelDoc({ noVisit: true });
    assert.equal(render(doc).placement, 'after-image');
    doc = panelDoc({ noVisit: true, noImage: true });
    assert.equal(render(doc).placement, 'panel-top');
    assert.equal(doc.getElementById('panel').firstChild.tagName, UI.HOST_TAG.toUpperCase());
});

test('labels follow the Google page language; Latin digits like Google', () => {
    const doc = panelDoc({ lang: 'ar' });
    render(doc, result, {}, 'ar');
    const view = sr(doc).querySelector('a.view');
    assert.match(view.textContent, /عرض الصورة/);
    assert.match(view.textContent, /1,200 × 675/);
    assert.match(sr(doc).querySelector('a.search').textContent, /البحث بالصورة/);
});

test('locale picking', () => {
    assert.equal(S.pickLocale('si-SA'), 'si');
    assert.equal(S.pickLocale('pt-BR'), 'pt_BR');
    assert.equal(S.pickLocale('zh-HK'), 'zh_TW');
    assert.equal(S.pickLocale('iw'), 'he');
    assert.equal(S.pickLocale('xx-YY'), 'en');
    assert.equal(S.translator('de')('searchImage'), 'Bildersuche');
    assert.equal(S.translator('ja')('noImage'), 'No full-size image found', 'missing keys fall back to English');
});

test('secondary colour found when Google paints it on an inner element', () => {
    const doc = panelDoc();
    const share = doc.querySelector('#actions button');
    share.removeAttribute('style');
    share.innerHTML = '<span style="background-color: rgb(1, 2, 3)">Share</span>';
    render(doc);
    assert.equal(doc.querySelector(UI.HOST_TAG).style.getPropertyValue('--vin-secondary-bg'), 'rgb(1, 2, 3)');
});

test('icons are real SVG elements (no innerHTML, for Firefox review)', () => {
    const doc = panelDoc();
    render(doc);
    const svg = sr(doc).querySelector('a.view svg');
    assert.equal(svg.namespaceURI, 'http://www.w3.org/2000/svg');
    assert.ok(svg.querySelector('path').getAttribute('d').startsWith('M19 3H5'));
    assert.ok(!require('fs').readFileSync(require('path').join(__dirname, '../src/ui.js'), 'utf8').includes('innerHTML'));
});
