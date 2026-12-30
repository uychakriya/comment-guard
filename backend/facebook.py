"""Talks to the Facebook Graph API: reads a Page's comments, and hides or shows them."""

import os
import re
import unicodedata
from pathlib import Path

import httpx
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

GRAPH_URL = os.getenv("FB_GRAPH_URL", "https://graph.facebook.com/v27.0")
PAGE_ID = os.getenv("FB_PAGE_ID", "").strip()
PAGE_TOKEN = os.getenv("FB_PAGE_TOKEN", "").strip()
AUTO_HIDE = os.getenv("FB_AUTO_HIDE", "true").strip().lower() != "false"
CONFIGURED = bool(PAGE_ID and PAGE_TOKEN)

POST_LIMIT = 100  # how many of the latest posts are searched for a caption
COMMENT_LIMIT = 50
MIN_PART = 10  # shortest part of a caption that can pick a post


class FacebookError(Exception):
    """A message that is safe to show to the admin."""


class PostNotFound(FacebookError):
    """The pasted caption does not lead to exactly one post."""


def call(method, path, token, **kwargs):
    try:
        # The token goes in a header, so it never ends up in a URL or a log.
        res = httpx.request(
            method,
            f"{GRAPH_URL}/{path}",
            headers={"Authorization": f"Bearer {token}"} if token else {},
            timeout=20,
            **kwargs,
        )
        body = res.json()
    except httpx.HTTPError as err:
        raise FacebookError("Could not reach Facebook. Check the internet connection.") from err
    except ValueError as err:
        raise FacebookError("Facebook sent an answer that could not be read.") from err
    if res.is_error:
        detail = body.get("error", {}).get("message", f"error {res.status_code}")
        raise FacebookError(f"Facebook said: {detail}")
    return body


def page_name():
    return call("GET", PAGE_ID, PAGE_TOKEN, params={"fields": "name"})["name"]


def clean(text):
    """Ignores differences in case, spacing and line breaks when captions are compared."""
    return " ".join(unicodedata.normalize("NFKC", text).casefold().split())


def find_post(caption):
    """The Page post with this caption. Part of a caption works if only one post contains it."""
    # A long caption copied from Facebook can end with "... See more".
    wanted = re.sub(r"\s*(\.\.\.|…)?\s*see more$|\s*(\.\.\.|…)$", "", clean(caption))
    if not wanted:
        raise PostNotFound("Paste the caption of the post first.")
    feed = call(
        "GET", f"{PAGE_ID}/feed", PAGE_TOKEN,
        params={"fields": "id,message,created_time", "limit": POST_LIMIT},
    )
    posts = [p for p in feed.get("data", []) if p.get("message")]  # newest first
    matches = [p for p in posts if clean(p["message"]) in (wanted, clean(caption))][:1]
    if not matches and len(wanted) >= MIN_PART:
        matches = [p for p in posts if wanted in clean(p["message"])]
    if not matches:
        raise PostNotFound(
            f"No post with this caption was found in the Page's {POST_LIMIT} latest posts. "
            "Copy the caption from the Page and try again."
        )
    if len(matches) > 1:
        raise PostNotFound(f"{len(matches)} posts contain this text. Paste the full caption.")
    post = matches[0]
    return {"id": post["id"], "caption": post["message"], "created_at": post.get("created_time")}


def post_comments(post_id):
    """Newest comments and replies on one post, without the Page's own."""
    comments = (
        f"comments.order(reverse_chronological).filter(stream).limit({COMMENT_LIMIT})"
        "{id,message,from,created_time}"
    )
    post = call("GET", post_id, PAGE_TOKEN, params={"fields": f"id,{comments}"})
    found = []
    for item in post.get("comments", {}).get("data", []):
        author = item.get("from") or {}
        text = (item.get("message") or "").strip()
        if text and author.get("id") != PAGE_ID:  # stickers and photos have no text
            found.append({"id": item["id"], "author": author.get("name", "Facebook user"), "text": text})
    return found


def set_hidden(comment_id, hidden):
    call("POST", comment_id, PAGE_TOKEN, data={"is_hidden": "true" if hidden else "false"})
