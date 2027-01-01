// Runs before the page is drawn. "seen": it was reloaded or come back to, so the opening doesn't play again.
(function (root) {
    const how = performance.getEntriesByType("navigation")[0];
    root.classList.add("js");
    if (how && (how.type === "reload" || how.type === "back_forward")) root.classList.add("seen");
})(document.documentElement);
