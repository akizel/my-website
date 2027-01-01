// Counts a visit in GoatCounter: no cookies, and nothing is stored in the visitor's browser.
// Actions, such as a sign-up, are counted too, without who did them.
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

    // `action` is something a visitor did, such as signing up. Without one it is a visit to this page.
    function send(action, title) {
        const came = action || document.referrer.startsWith(location.origin + "/") ? "" : document.referrer;
        const visit = new URLSearchParams({ p: action || location.pathname, t: title || document.title, r: came, s: screen.width,
            b: navigator.webdriver ? 153 : 0, rnd: Math.random().toString(36).slice(2, 8) });
        if (action) visit.set("e", "true"); else visit.set("q", location.search);
        fetch("https://" + site + ".goatcounter.com/count?" + visit, { method: "POST", mode: "no-cors", credentials: "omit", keepalive: true })
            .catch(function () { /* blocked or offline: it just isn't counted */ });
    }
    const sent = new Set();
    function once(action, title) { if (!sent.has(action)) { sent.add(action); send(action, title); } }

    function count() {
        if (document.visibilityState !== "visible") return;   // opened in the background: wait until it is looked at
        document.removeEventListener("visibilitychange", count);
        send();
        watchReading();
    }
    document.addEventListener("visibilitychange", count);
    count();

    // What people do. The forms say so themselves once something was really sent.
    document.addEventListener("sent", function (e) { once(e.detail, e.detail === "signup" ? "Joined the newsletter" : "Sent a message"); });
    document.addEventListener("click", function (e) {
        const link = e.target.closest("a, .share");
        if (!link) return;
        if (link.matches(".share")) return once("share", "Copied a post's link");
        if (link.dataset.video) return once("talk", "Played the Josh Talks video");
        if (location.pathname === "/" && link.pathname === "/blog/") return once("blog-button", "Opened the blog from the home page");
        const place = { "instagram.com": "Instagram", "linkedin.com": "LinkedIn", "x.com": "X" }[link.hostname.replace(/^www\./, "")];
        if (place) once("to-" + place.toLowerCase(), "Went to " + place);
    });

    // How far people read: the parts of the home page they stop at for a second, and whether they reach the end of a post
    function watchReading() {
        if (!window.IntersectionObserver) return;
        if (location.pathname === "/") {
            const waiting = new Map();
            const middle = new IntersectionObserver(function (seen) {
                seen.forEach(function (one) {
                    const id = one.target.id;
                    clearTimeout(waiting.get(id));
                    if (one.isIntersecting) waiting.set(id, setTimeout(function () { middle.unobserve(one.target); once("part-" + id, "Home page: " + id); }, 1000));
                });
            }, { rootMargin: "-50% 0px -50% 0px" });   // the middle line of the screen
            document.querySelectorAll("section[id]:not(#home)").forEach(function (section) { middle.observe(section); });
        }
        const end = document.querySelector("article .after");
        if (!end) return;
        setTimeout(function () {   // jumping straight to the bottom isn't reading
            new IntersectionObserver(function (seen) {
                if (seen.some(function (one) { return one.isIntersecting; })) once("finished" + location.pathname.replace(/\/$/, ""), "Read to the end: " + document.title);
            }).observe(end);
        }, 20000);
    }
})();
