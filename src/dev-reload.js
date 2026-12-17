// Dev builds only (Chrome). The content script asks on every Google page
// load; if the build id on disk changed since this worker started, the
// extension reloads itself. Reload the Google page once more to run the
// new code. Unpacked extensions read web-accessible files from disk live.
let startedWith = null;

async function readBuildId() {
    const res = await fetch(chrome.runtime.getURL('bundle/build-id.txt'), { cache: 'no-store' });
    return (await res.text()).trim();
}

readBuildId().then(id => { startedWith = id; }).catch(() => {});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.type !== 'vin-dev-check') return;
    readBuildId().then(id => {
        if (startedWith && id !== startedWith) {
            sendResponse({ reloading: true });
            setTimeout(() => chrome.runtime.reload(), 50);
        } else {
            sendResponse({ reloading: false, id });
        }
    }).catch(() => sendResponse({ reloading: false }));
    return true;
});
