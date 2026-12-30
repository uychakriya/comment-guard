// A stand-in for Facebook, for demos when the real Page cannot be reached.
// It never contacts Facebook. The AI, the backend and the Inbox are the real ones.
//   http://localhost:8101/post   the simulated post, where you write comments
//   http://localhost:8101/stage  the post and the real Inbox, side by side
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";

const PORT = 8101;
const PAGE = { id: "page", name: "Dara Nikor (simulation)" };
const POST_ID = "page_1";
const CAPTION =
  "New blouses just arrived! 🌼\nFrom $10, sizes S to XL. Which one is your favourite? Comment below! 💛";

let count = 0;
const comments = []; // oldest first
const add = (message) => {
  count += 1;
  const comment = { id: `sim-${Date.now()}-${count}`, author: `Customer ${count}`, message, hidden: false };
  comments.push(comment);
  return comment;
};
["How much??", "ស្អាតៗណាស់❤️ មានសម្រាប់ក្មេងអាយុ7ឆ្នាំអត់?", "Such bad clothings"].forEach(add);

const TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const type = (name) => TYPES[name.split(".").pop().toLowerCase()];
const photos = () => readdirSync(new URL("photos/", import.meta.url)).filter(type).sort().slice(0, 5);
const html = (name) => readFileSync(new URL(name, import.meta.url));

async function read(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 20_000) throw new Error("Too long");
  }
  return body;
}

createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname.slice(1);
  const send = (body, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  const fail = (message, status) => send({ error: { message } }, status);
  try {
    if (req.method === "GET" && (path === "post" || path === "stage")) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(html(`${path}.html`));
    }
    const photo = photos().find((name) => path === `photos/${encodeURIComponent(name)}`);
    if (req.method === "GET" && photo) {
      res.writeHead(200, { "Content-Type": type(photo) });
      return res.end(html(`photos/${encodeURIComponent(photo)}`));
    }
    // Used by the simulated post.
    if (path === "sim/comments") {
      if (req.method === "GET") return send({ page: PAGE.name, caption: CAPTION, comments, photos: photos() });
      if (!req.headers["content-type"]?.startsWith("application/json")) return fail("Send JSON", 415);
      const message = String(JSON.parse(await read(req)).message ?? "").trim();
      return message ? send(add(message)) : fail("Empty comment", 400);
    }
    // The parts of the Graph API that backend/facebook.py uses.
    if (req.method === "GET" && path === PAGE.id) return send(PAGE);
    if (req.method === "GET" && path === `${PAGE.id}/feed`)
      return send({ data: [{ id: POST_ID, message: CAPTION, created_time: new Date().toISOString() }] });
    if (req.method === "GET" && path === POST_ID) {
      const data = comments
        .slice(-50)
        .reverse()
        .map(({ id, message, author }) => ({ id, message, from: { id: `user-${id}`, name: author } }));
      return send({ id: POST_ID, comments: { data } });
    }
    const comment = comments.find((c) => c.id === path);
    if (req.method === "POST" && comment) {
      comment.hidden = new URLSearchParams(await read(req)).get("is_hidden") === "true";
      return send({ success: true });
    }
    fail("Not found", 404);
  } catch {
    fail("Bad request", 400);
  }
}).listen(PORT, "localhost", () => console.log(`Simulated Facebook: http://localhost:${PORT}/stage`));
