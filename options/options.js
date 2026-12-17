'use strict';
const ext = typeof chrome !== 'undefined' ? chrome : browser;
const DEFAULTS = globalThis.ViewImageDefaults;

for (const el of document.querySelectorAll('[data-i18n]')) {
    const msg = ext.i18n.getMessage(el.getAttribute('data-i18n'));
    if (msg) el.textContent = msg;
}
document.documentElement.lang = ext.i18n.getUILanguage();
document.documentElement.dir = ext.i18n.getMessage('@@bidi_dir') || 'ltr';

const fields = [...document.querySelectorAll('input[name], select[name]')];
const status = document.getElementById('status');
let statusTimer = 0;

function show(opts) {
    for (const f of fields) {
        if (f.type === 'checkbox') f.checked = !!opts[f.name];
        else f.value = opts[f.name] || (f.tagName === 'SELECT' ? DEFAULTS[f.name] : '');
    }
    // Placeholders show the translated default text.
    document.querySelector('[name=viewButtonText]').placeholder = ext.i18n.getMessage('viewImage');
    document.querySelector('[name=searchButtonText]').placeholder = ext.i18n.getMessage('searchImage');
}

function saved() {
    status.textContent = ext.i18n.getMessage('settingsSaved') || 'Saved';
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { status.textContent = ''; }, 1500);
}

ext.storage.sync.get(DEFAULTS, show);

for (const f of fields) {
    f.addEventListener(f.type === 'text' ? 'input' : 'change', () => {
        const value = f.type === 'checkbox' ? f.checked : f.value.trim();
        ext.storage.sync.set({ [f.name]: value }, saved);
    });
}

document.getElementById('reset').addEventListener('click', () => {
    ext.storage.sync.set(DEFAULTS, () => { show(DEFAULTS); saved(); });
});
