// Default settings, shared by the content script and the options page.
(function (root) {
    'use strict';
    const DEFAULTS = {
        showViewButton: true,
        showSearchButton: true,
        showSize: true,
        openInNewTab: true,
        searchInNewTab: true,
        noReferrer: false,
        searchUsesThumbnail: false,
        labelLanguage: 'page',      // 'page' = Google page language, 'browser' = browser UI language
        viewButtonText: '',         // custom text; empty = translated default
        searchButtonText: ''
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = DEFAULTS;
    root.ViewImageDefaults = DEFAULTS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
