// Phone menu, the same as on the home page
const nav = document.getElementById("mainNav");
const menuButton = nav.querySelector(".hamburger");
function setMenu(open) {
    nav.classList.toggle("open", open);
    menuButton.setAttribute("aria-expanded", open);
}
menuButton.addEventListener("click", function () { setMenu(!nav.classList.contains("open")); });
document.addEventListener("click", function (e) {
    if (!nav.contains(e.target) || e.target.closest("a")) setMenu(false);
});
document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && nav.classList.contains("open")) { setMenu(false); menuButton.focus(); }
});

// Show only one category
const filter = document.querySelector(".filter");
if (filter) {
    filter.hidden = false;
    filter.addEventListener("click", function (e) {
        const chosen = e.target.closest("button");
        if (!chosen) return;
        filter.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", b === chosen); });
        document.querySelectorAll(".posts li").forEach(function (li) {
            li.hidden = chosen.dataset.kind !== "" && li.dataset.kind !== chosen.dataset.kind;
        });
    });
}

// A longer post gets a list of its parts, closed until someone wants it, and a thread that shows how far they have read
const prose = document.querySelector(".prose");
const heads = prose ? prose.querySelectorAll("h2") : [];
if (heads.length > 3) {
    const parts = document.createElement("details");
    const list = document.createElement("ol");
    parts.className = "parts";
    parts.append(document.createElement("summary"), list);
    parts.firstChild.textContent = "In this post";
    heads.forEach(function (head, i) {
        head.id = head.id || "part-" + (i + 1);
        const link = document.createElement("a");
        link.href = "#" + head.id;
        link.textContent = head.textContent;
        list.append(document.createElement("li"));
        list.lastChild.append(link);
    });
    list.addEventListener("click", function (e) { if (e.target.closest("a")) parts.open = false; });
    prose.before(parts);

    const thread = document.createElement("div");
    thread.className = "progress";
    thread.setAttribute("aria-hidden", "true");
    thread.append(document.createElement("i"));
    document.body.append(thread);
    const grow = function () {
        const box = prose.getBoundingClientRect();
        const done = Math.min(1, Math.max(0, -box.top / (box.height - innerHeight)));
        thread.firstChild.style.transform = "translateX(" + (done - 1) * 100 + "%)";
    };
    addEventListener("scroll", grow, { passive: true });
    grow();
}

// On a phone or tablet this opens its own share sheet, with WhatsApp and the rest. Elsewhere it copies the link.
const share = document.querySelector(".share");
const sheet = !!navigator.share && matchMedia("(pointer: coarse)").matches;
if (share && (sheet || navigator.clipboard)) {
    const label = sheet ? "Share" : "Copy link";
    share.textContent = label;
    share.hidden = false;
    share.addEventListener("click", async function () {
        const url = location.href.split(/[?#]/)[0];
        if (sheet) {
            try { await navigator.share({ title: document.querySelector("h1").textContent, url: url }); return; }
            catch (err) { if (err.name === "AbortError" || !navigator.clipboard) return; }   // closed without sharing
        }
        try {
            await navigator.clipboard.writeText(url);
            share.textContent = "Link copied";
        } catch (err) {
            share.textContent = "Couldn't copy the link";
        }
        setTimeout(function () { share.textContent = label; }, 2500);
    });
}

// Newsletter sign-up, sent through Web3Forms
// The newsletter list lives in Brevo. People join at once, with no confirmation step. Its answer can't be read from here,
// but the sign-up has already reached Akhil through Web3Forms, so nobody is lost if this step fails.
function joinList(url, email) {
    if (!url) return;
    const body = new URLSearchParams({ EMAIL: email, email_address_check: "", locale: "en" });
    fetch(url, { method: "POST", mode: "no-cors", body: body }).catch(function (err) { console.error("Newsletter list:", err); });
}
const form = document.getElementById("signupForm");
if (form) {
    const result = form.querySelector(".result");
    const button = form.querySelector("button");
    const label = button.textContent;
    form.addEventListener("submit", async function (e) {
        e.preventDefault();
        button.disabled = true;
        button.textContent = "Sending...";
        result.textContent = "";
        try {
            const response = await fetch(form.action, { method: "POST", body: new FormData(form) });
            const data = await response.json();
            if (!data.success) throw new Error(data.message);
            joinList(form.dataset.list, form.elements.email.value);
            document.dispatchEvent(new CustomEvent("sent", { detail: "signup" }));   // for stats.js
            result.textContent = form.dataset.thanks;
            result.className = "result ok";
            form.reset();
        } catch (err) {
            console.error("Sign-up failed:", err);
            result.textContent = "Sorry, that didn't send. Please try again.";
            result.className = "result error";
        } finally {
            button.disabled = false;
            button.textContent = label;
        }
    });
}
