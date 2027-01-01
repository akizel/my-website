// Publishes posts whose time has come. The dashboard gives a scheduled post a "publish_at" line and "published: false".
// GitHub starts timed jobs late, sometimes by an hour or more, so a job that finds a post due soon waits for the exact minute.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const AHEAD = 3 * 3600e3;                 // wait for posts due within three hours; a later job picks up the rest
const STOP = Date.now() + 5 * 3600e3;     // GitHub ends a job after six hours
const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const gh = (...args) => execFileSync("gh", ["api", ...args], { encoding: "utf8" });
const repo = process.env.GITHUB_REPOSITORY;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

function scheduled() {
    const found = [];
    for (const name of readdirSync("_posts").filter((n) => n.endsWith(".html"))) {
        const path = "_posts/" + name;
        const text = readFileSync(path, "utf8");
        const head = /^---\r?\n[\s\S]*?\r?\n---/.exec(text)?.[0] ?? "";
        const at = Date.parse(/^publish_at: *"?([^"\r\n]+)"?/m.exec(head)?.[1] ?? "");
        if (!Number.isNaN(at) && /^published: *false *\r?$/m.test(head)) found.push({ path, text, head, at });
    }
    return found.sort((a, b) => a.at - b.at);
}

// An earlier job that is already waiting looks again every minute, so one is enough
if (process.env.GITHUB_RUN_ID) {
    const runs = JSON.parse(gh(`repos/${repo}/actions/workflows/schedule.yml/runs?status=in_progress&per_page=50`)).workflow_runs;
    if (runs.some((run) => run.id < Number(process.env.GITHUB_RUN_ID))) {
        console.log("Another job is already waiting.");
        process.exit(0);
    }
}

let failed = 0;
while (Date.now() < STOP) {
    // Look afresh each time: the post may have been edited, moved to another time or cancelled
    git("fetch", "-q", "origin", "main");
    git("reset", "-q", "--hard", "FETCH_HEAD");
    const posts = scheduled();
    const due = posts.filter((p) => p.at <= Date.now());
    if (due.length) {
        for (const p of due) {
            const head = p.head.replace(/^publish_at:.*\r?\n/m, "").replace(/^published: *false/m, "published: true");
            writeFileSync(p.path, head + p.text.slice(p.head.length));
        }
        git("commit", "-q", "-am", "Publish scheduled post" + (due.length > 1 ? "s" : ""));
        try {
            git("push", "-q", "origin", "HEAD:main");
        } catch (err) {
            if (++failed === 5) throw err;
            await pause(5000);   // something else was saved a moment before: start again on top of it
            continue;
        }
        failed = 0;
        console.log("Published " + due.map((p) => p.path).join(", "));
        // A push made by a job does not always start a Pages build, so ask for one
        gh("-X", "POST", `repos/${repo}/pages/builds`);
        continue;
    }
    const wait = posts.length ? posts[0].at - Date.now() : Infinity;
    if (wait > AHEAD) {
        console.log(posts.length ? "Next post is due " + new Date(posts[0].at).toISOString() : "Nothing is scheduled.");
        break;
    }
    await pause(Math.min(Math.max(wait, 1000), 60000));
}
