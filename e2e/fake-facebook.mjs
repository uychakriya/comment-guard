// Stands in for the Facebook Graph API, so the tests never touch the real Page.
import { createServer } from "node:http";

const comment = (id, message) => ({ id, message, from: { id: `user-${id}`, name: "Test Customer" } });
const posts = {
  "page_1": {
    message: "TEST POST: New summer dresses!\nSizes S to XL.",
    comments: [
      comment("c2", "you are so stupid, nobody wants you here"),
      comment("c1", "how much is the white dress? do you have size M?"),
    ],
  },
  "page_2": {
    message: "TEST POST: Which colour do you like more?",
    comments: [comment("c3", "Check out my channel for free followers!!!")],
  },
};
const hidden = [];

createServer((req, res) => {
  const id = new URL(req.url, "http://localhost").pathname.slice(1);
  let body;
  if (req.method === "POST") {
    hidden.push(id);
    body = { success: true };
  } else if (id === "hidden") body = hidden;
  else if (id === "page") body = { id, name: "Test Page" };
  else if (id === "page/feed")
    body = { data: Object.entries(posts).map(([id, { message }]) => ({ id, message })) };
  else if (posts[id]) body = { id, comments: { data: posts[id].comments } };
  else res.statusCode = 404;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body ?? { error: { message: "Not found" } }));
}).listen(8101);
