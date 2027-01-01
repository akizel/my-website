// Counts a visit in GoatCounter: no cookies, and nothing is stored in the visitor's browser.
// The numbers show up under Stats in Akhil's dashboard.
(function () {
    const site = document.currentScript.dataset.site;
    let skip = null;
    try {
        skip = localStorage.getItem("skip-my-visits");
        // The dashboard links here so Akhil can leave their own visits out
        if (location.hash === "#my-visits") {
            if (skip) localStorage.removeItem("skip-my-visits"); else localStorage.setItem("skip-my-visits", "yes");
            skip = !skip;
            history.replaceState(null, "", location.pathname);
            alert(skip ? "Your visits from this browser won't be counted any more." : "Your visits from this browser are counted again.");
        }
    } catch (err) { /* this browser keeps nothing, so count the visit */ }
    if (skip || location.hostname !== "akiduggar.com") return;

    function count() {
        if (document.visibilityState !== "visible") return;   // opened in the background: wait until it is looked at
        document.removeEventListener("visibilitychange", count);
        const came = document.referrer.startsWith(location.origin + "/") ? "" : document.referrer;
        const visit = new URLSearchParams({ p: location.pathname, t: document.title, r: came, s: screen.width, q: location.search,
            b: navigator.webdriver ? 153 : 0, rnd: Math.random().toString(36).slice(2, 8) });
        fetch("https://" + site + ".goatcounter.com/count?" + visit, { method: "POST", mode: "no-cors", credentials: "omit", keepalive: true })
            .catch(function () { /* blocked or offline: the visit just isn't counted */ });
    }
    document.addEventListener("visibilitychange", count);
    count();
})();
