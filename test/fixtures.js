// Fixtures mirror the exact shapes measured on live Google Images
// (2026-12-17, logged in, www.google.com, udm=2). URLs are stand-ins.
// Replace or add real captures with tools/capture-fixture.js.

const TBN = (id) => `https://encrypted-tbn0.gstatic.com/images?q\\u003dtbn:ANd9Gc${id}\\u0026s`;

// Inline <script> on the first page: plain JSON, \u003d / \u0026 escapes inside URLs.
function inlineRecord(docid, orig, w, h) {
    return `[0,"${docid}",["${TBN(docid)}",227,222],["${orig}",${w},${h}],null,0,"rgb(200,194,187)",null,0,{"2000":[null,"example.org","632KB"]}]`;
}

// Same record inside an async response: escaped one level.
function asyncRecord(docid, orig, w, h) {
    return inlineRecord(docid, orig, w, h).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

const inlinePage = [
    '<script nonce="x">var m={"QUUka9qyDdGM9u8P_peDyAs25":[],',
    '"QUUka9qyDdGM9u8P_peDyAs37":[1,' +
        inlineRecord('NjWp83BrXrqwFM', 'https://upload.wikimedia.org/wikipedia/commons/2/25/Siam_lilacpoint.jpg?utm_source\\u003den.wikipedia.org\\u0026utm_content\\u003doriginal', 1000, 982) + '],',
    '"QUUka9qyDdGM9u8P_peDyAs38":[1,' + inlineRecord('Td7rnZ6yncukOM', 'https://cdn.example.com/cats/tabby.png', 1280, 1600) + ']};</script>'
].join('\n');

const asyncSearchPage =
    ')]}\'\n<div class="x">' +
    '<script>google.ldi={};var d="[1,' + asyncRecord('mcaBw0fmdi0ozM', 'https://media.example.net/a/b/c.jpg', 361, 642) +
    '],[1,' + asyncRecord('wK95g4xxLaAZ_M', 'https://images.example.com/raw/IMG_0001.CR2.jpg?w\\u003d4000', 6000, 4000) + ']";</script></div>';

module.exports = { TBN, inlineRecord, asyncRecord, inlinePage, asyncSearchPage };
