// Copies the latest Instagram posts into the site: photos to img/instagram/, details to _data/instagram.json.
// Visitors therefore load nothing from Instagram or Behold, and the page keeps its last posts if either is down.
// The feed address is "instagram_feed" in _data/social.json.
import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";

const MAX_POSTS = 3;
const MAX_BYTES = 2_000_000;
const DIR = "img/instagram";
const DATA = "_data/instagram.json";

const { instagram_feed: feed } = JSON.parse(await readFile("_data/social.json", "utf8"));
if (!feed) {
  console.log("No feed address yet, so there is nothing to do.");
  process.exit(0);
}
// INSTAGRAM_TEST_HOST is only for trying this script out against a local copy of a feed
const test = process.env.INSTAGRAM_TEST_HOST;
function allowed(address, pattern) {
  const url = new URL(address);
  if (url.host === test || (url.protocol === "https:" && pattern.test(url.hostname))) return url;
  throw new Error("Unexpected address: " + address);
}
async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

const answer = await (await get(allowed(feed, /^feeds\.behold\.so$/))).json();
const found = Array.isArray(answer) ? answer : answer.posts;
if (!Array.isArray(found) || !found.length) throw new Error("The feed holds no posts, so the last ones stay.");
// Newest first, whatever order the feed uses (a pinned post can come first on Instagram)
found.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
for (const post of found) console.log("In the feed:", post.timestamp, post.permalink);

await mkdir(DIR, { recursive: true });
const have = new Set(await readdir(DIR));
const posts = [];
// The kind of picture, read from its first bytes, because the address does not always tell the truth
function kind(photo) {
  if (photo.toString("latin1", 8, 12) === "WEBP") return ".webp";
  if (photo[0] === 0xff && photo[1] === 0xd8 && photo[2] === 0xff) return ".jpg";
  throw new Error("Not a usable photo");
}
async function download(address, pattern) {
  const photo = Buffer.from(await (await get(allowed(address, pattern))).arrayBuffer());
  if (photo.length > MAX_BYTES) throw new Error("Photo too large");
  kind(photo);
  return photo;
}
for (const post of found.slice(0, MAX_POSTS)) {
  if (!/^\d+$/.test(post.id)) continue;
  allowed(post.permalink, /^(www\.)?instagram\.com$/);
  let name = [".webp", ".jpg"].map((end) => `${post.id}-tall${end}`).find((file) => have.has(file));
  if (!name) {
    let photo;
    let shape = "-tall";
    try {
      // Instagram's own picture shows all of a tall post. Behold's copies are cut to a square, which can cut off heads.
      photo = await download(post.mediaType === "VIDEO" ? post.thumbnailUrl : post.mediaUrl, /\.(cdninstagram\.com|fbcdn\.net)$/);
    } catch (problem) {
      console.log(`Using the square picture for ${post.id}: ${problem.message}`);
      if (!post.sizes?.medium?.mediaUrl) continue; // no picture is ready yet
      photo = await download(post.sizes.medium.mediaUrl, /(^|\.)behold\.pictures$/);
      shape = "";
    }
    name = post.id + shape + kind(photo);
    await writeFile(`${DIR}/${name}`, photo);
    try {
      execFileSync("convert", [`${DIR}/${name}`, "-resize", "800x>", "-strip", "-quality", "82", `${DIR}/${name}`]);
    } catch (problem) {
      await writeFile(`${DIR}/${name}`, photo);
      console.log(`Kept ${name} at its full size: ${problem.message.split("\n")[0]}`);
    }
  }
  const words = (post.altText || post.prunedCaption || post.caption || "").replace(/\s+/g, " ").trim();
  posts.push({
    photo: name,
    link: post.permalink,
    date: post.timestamp,
    video: post.mediaType === "VIDEO",
    text: [...words].slice(0, 140).join(""),
  });
}
if (!posts.length) throw new Error("No post had a picture ready, so the last ones stay.");

await writeFile(DATA, JSON.stringify(posts, null, 2) + "\n");
const keep = new Set(posts.map((post) => post.photo));
for (const name of await readdir(DIR)) if (!keep.has(name)) await rm(`${DIR}/${name}`);
console.log(`${posts.length} posts are in place.`);
