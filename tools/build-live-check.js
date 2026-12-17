// Bundles src/finder.js + live-check.body.js into one paste-able file.
const fs = require('fs'), path = require('path');
const out = fs.readFileSync(path.join(__dirname, '../src/finder.js'), 'utf8') + '\n' +
    fs.readFileSync(path.join(__dirname, 'live-check.body.js'), 'utf8');
fs.writeFileSync(path.join(__dirname, 'live-check.js'), out);
console.log('tools/live-check.js written');
