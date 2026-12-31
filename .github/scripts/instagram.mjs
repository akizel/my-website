// Copies the latest Instagram posts into the site: photos to img/instagram/, details to _data/instagram.json.
// Visitors therefore load nothing from Instagram or Behold, and the page keeps its last posts if either is down.
// The feed address is "instagram_feed" in _data/social.json.
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";

const MAX_POSTS = 6;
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

await mkdir(DIR, { recursive: true });
const have = new Set(await readdir(DIR));
const posts = [];
// The kind of picture, read from its first bytes, because the address does not always tell the truth
function kind(photo) {
  if (photo.toString("latin1", 8, 12) === "WEBP") return ".webp";
  if (photo[0] === 0xff && photo[1] === 0xd8 && photo[2] === 0xff) return ".jpg";
  throw new Error("Not a usable photo");
}
for (const post of found.slice(0, MAX_POSTS)) {
  const picture = post.sizes?.medium;
  if (!/^\d+$/.test(post.id) || !picture?.mediaUrl) continue; // its picture is not ready yet
  allowed(post.permalink, /^(www\.)?instagram\.com$/);
  let name = [".webp", ".jpg"].map((end) => post.id + end).find((file) => have.has(file));
  if (!name) {
    const photo = Buffer.from(await (await get(allowed(picture.mediaUrl, /(^|\.)behold\.pictures$/))).arrayBuffer());
    if (photo.length > MAX_BYTES) throw new Error("Photo too large: " + post.id);
    name = post.id + kind(photo);
    await writeFile(`${DIR}/${name}`, photo);
  }
  const words = (post.altText || post.prunedCaption || post.caption || "").replace(/\s+/g, " ").trim();
  posts.push({
    photo: name,
    link: post.permalink,
    date: post.timestamp,
    width: Number(picture.width) || 700,
    height: Number(picture.height) || 700,
    video: post.mediaType === "VIDEO",
    text: [...words].slice(0, 140).join(""),
  });
}
if (!posts.length) throw new Error("No post had a picture ready, so the last ones stay.");

await writeFile(DATA, JSON.stringify(posts, null, 2) + "\n");
const keep = new Set(posts.map((post) => post.photo));
for (const name of await readdir(DIR)) if (!keep.has(name)) await rm(`${DIR}/${name}`);
console.log(`${posts.length} posts are in place.`);
