"""Talks to the Facebook Graph API: reads a Page's comments, and hides or shows them."""

import os
from pathlib import Path

import httpx
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

GRAPH_URL = os.getenv("FB_GRAPH_URL", "https://graph.facebook.com/v27.0")
PAGE_ID = os.getenv("FB_PAGE_ID", "").strip()
PAGE_TOKEN = os.getenv("FB_PAGE_TOKEN", "").strip()
AUTO_HIDE = os.getenv("FB_AUTO_HIDE", "true").strip().lower() != "false"
CONFIGURED = bool(PAGE_ID and PAGE_TOKEN)

POST_LIMIT = 10
COMMENT_LIMIT = 50


class FacebookError(Exception):
    """A message that is safe to show to the admin."""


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


def recent_comments():
    """Newest comments and replies on the Page's latest posts, without the Page's own."""
    comments = (
        f"comments.order(reverse_chronological).filter(stream).limit({COMMENT_LIMIT})"
        "{id,message,from,created_time}"
    )
    feed = call(
        "GET", f"{PAGE_ID}/feed", PAGE_TOKEN, params={"fields": f"id,{comments}", "limit": POST_LIMIT}
    )
    found = []
    for post in feed.get("data", []):
        for item in post.get("comments", {}).get("data", []):
            author = item.get("from") or {}
            text = (item.get("message") or "").strip()
            if text and author.get("id") != PAGE_ID:  # stickers and photos have no text
                found.append(
                    {"id": item["id"], "author": author.get("name", "Facebook user"), "text": text}
                )
    return found


def set_hidden(comment_id, hidden):
    call("POST", comment_id, PAGE_TOKEN, data={"is_hidden": "true" if hidden else "false"})
