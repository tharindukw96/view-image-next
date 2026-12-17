// Dev builds only (Chrome). On each Google page load the content script
// sends the build id it was built with. If the build on disk is newer, the
// extension reloads itself; reload the Google page once more to run the new
// code. (Unpacked extensions read their files from disk live. Comparing with
// the running content script, not with this worker's start time, matters:
// Chrome stops idle workers after ~30 s and restarts them on demand.)
async function readBuildId() {
    const res = await fetch(chrome.runtime.getURL('bundle/build-id.txt'), { cache: 'no-store' });
    return (await res.text()).trim();
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.type !== 'vin-dev-check') return;
    readBuildId().then(onDisk => {
        const stale = msg.buildId && onDisk && msg.buildId !== onDisk;
        sendResponse({ reloading: !!stale, onDisk });
        if (stale) setTimeout(() => chrome.runtime.reload(), 50);
    }).catch(() => sendResponse({ reloading: false }));
    return true;
});
