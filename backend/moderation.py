"""Automatic moderation: checks each new comment, hides bad ones, keeps a list for the admin."""

import logging
import os
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from threading import Event, Thread

import facebook
import scoring

log = logging.getLogger("uvicorn.error")
DB = Path(os.getenv("MODERATION_DB", Path(__file__).resolve().parent / "data" / "moderation.db"))
CHECK_EVERY = 15  # seconds between looks at the chosen Facebook post
REPLY_INTENTS = ("question", "order or refund issue", "complaint", "buying interest")
DEMO_CAPTION = (
    "New blouses just arrived! 🌼\n"
    "From $10, sizes S to XL. Which one is your favourite? Comment below! 💛"
)

facebook_status = {
    "configured": facebook.CONFIGURED,
    "page": None,
    "post": None,  # the only post that is scanned; empty until the admin chooses one
    "last_check": None,
    "error": None,
}
stop = Event()
wake = Event()


def query(sql, args=()):
    with closing(sqlite3.connect(DB, timeout=10)) as db, db:
        db.row_factory = sqlite3.Row
        return [dict(row) for row in db.execute(sql, args).fetchall()]


def create_table():
    DB.parent.mkdir(parents=True, exist_ok=True)
    query(
        """CREATE TABLE IF NOT EXISTS comments (
            id INTEGER PRIMARY KEY,
            source TEXT NOT NULL,          -- facebook or demo
            external_id TEXT UNIQUE,       -- the comment's id on Facebook
            post_id TEXT,                  -- the Facebook post it was written on
            author TEXT NOT NULL,
            text TEXT NOT NULL,
            created_at TEXT NOT NULL,
            is_toxic INTEGER NOT NULL,
            is_spam INTEGER NOT NULL,
            intent TEXT,
            hidden INTEGER NOT NULL,
            reviewed INTEGER NOT NULL DEFAULT 0,
            error TEXT
        )"""
    )
    # Databases made before posts could be chosen do not have this column yet.
    if "post_id" not in [column["name"] for column in query("PRAGMA table_info(comments)")]:
        query("ALTER TABLE comments ADD COLUMN post_id TEXT")


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def with_label(row):
    """Adds is_accusation, so the pages can say "Scam" instead of "Toxic"."""
    return {**row, "is_accusation": scoring.is_accusation(row["text"])}


def add_comment(source, author, text, external_id=None, post_id=None):
    """Scores a new comment, hides it if it is toxic or spam, and saves it."""
    result = scoring.score_one(text)
    hide = result["is_toxic"] or result["is_spam"]
    error = None
    if hide and source == "facebook":
        hide = facebook.AUTO_HIDE
        if hide:
            try:
                facebook.set_hidden(external_id, True)
            except facebook.FacebookError as err:
                hide, error = False, str(err)
    return with_label(query(
        """INSERT INTO comments
           (source, external_id, post_id, author, text, created_at, is_toxic, is_spam, intent, hidden, error)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *""",
        (source, external_id, post_id, author, text, now(), result["is_toxic"], result["is_spam"],
         result["top_intent"], hide, error),
    )[0])


def decide(comment_id, hidden):
    """The admin's decision. Returns the updated comment, or None if it does not exist."""
    rows = query("SELECT * FROM comments WHERE id = ?", (comment_id,))
    if not rows:
        return None
    if rows[0]["source"] == "facebook" and bool(rows[0]["hidden"]) != hidden:
        facebook.set_hidden(rows[0]["external_id"], hidden)
    return with_label(query(
        "UPDATE comments SET hidden = ?, reviewed = 1, error = NULL WHERE id = ? RETURNING *",
        (hidden, comment_id),
    )[0])


def group(row):
    if row["reviewed"]:
        return "done"
    if row["is_toxic"] or row["is_spam"]:
        return "review"
    return "reply" if row["intent"] in REPLY_INTENTS else "fine"


def inbox():
    """The comments of the demo post, and of the Facebook post being scanned. Each page shows one source."""
    post = facebook_status["post"]
    newest = "ORDER BY id DESC LIMIT 500"
    rows = query(f"SELECT * FROM comments WHERE source = 'demo' {newest}")
    if post:
        rows += query(
            f"SELECT * FROM comments WHERE source = 'facebook' AND post_id = ? {newest}", (post["id"],)
        )
    return {"comments": [{**with_label(r), "group": group(r)} for r in rows], "facebook": facebook_status}


def visible(source):
    """What the public sees under the demo post."""
    return query(
        "SELECT id, author, text, created_at FROM comments WHERE source = ? AND hidden = 0 ORDER BY id DESC LIMIT 50",
        (source,),
    )


def choose_post(caption):
    """Starts scanning the one post with this caption, instead of any post chosen before."""
    post = facebook.find_post(caption)
    facebook_status["post"] = {**post, "found": None, "scanned_at": None}
    wake.set()  # scan now, not at the next check
    return facebook_status["post"]


def stop_scanning():
    facebook_status["post"] = None


def check_facebook():
    if facebook_status["page"] is None:
        facebook_status["page"] = facebook.page_name()
    post = facebook_status["post"]
    if post is None:  # nothing is scanned until the admin chooses a post
        return
    found = facebook.post_comments(post["id"])
    for item in found:  # comments saved before their post was stored
        query(
            "UPDATE comments SET post_id = ? WHERE external_id = ? AND post_id IS NULL",
            (post["id"], item["id"]),
        )
    known = {r["external_id"] for r in query("SELECT external_id FROM comments WHERE external_id IS NOT NULL")}
    for item in reversed(found):  # oldest first
        if stop.is_set() or facebook_status["post"] is not post:
            return  # the admin stopped, or chose another post
        if item["id"] not in known:
            add_comment("facebook", item["author"], item["text"][:5000], item["id"], post["id"])
    post.update(found=len(found), scanned_at=now())


def watch_facebook():
    while not stop.is_set():
        wake.clear()
        try:
            check_facebook()
            facebook_status["error"] = None
        except facebook.FacebookError as err:
            facebook_status["error"] = str(err)
        except Exception:
            log.exception("Checking Facebook failed")
            facebook_status["error"] = "Something went wrong. See the backend Terminal."
        facebook_status["last_check"] = now()
        wake.wait(CHECK_EVERY)


def start():
    create_table()
    if facebook.CONFIGURED:
        stop.clear()
        Thread(target=watch_facebook, daemon=True).start()
