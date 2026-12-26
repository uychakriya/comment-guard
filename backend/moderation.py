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
CHECK_EVERY = 15  # seconds between looks at the Facebook Page
REPLY_INTENTS = ("question", "order or refund issue", "complaint", "buying interest")

facebook_status = {"configured": facebook.CONFIGURED, "page": None, "last_check": None, "error": None}
stop = Event()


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


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def add_comment(source, author, text, external_id=None):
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
    return query(
        """INSERT INTO comments
           (source, external_id, author, text, created_at, is_toxic, is_spam, intent, hidden, error)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *""",
        (source, external_id, author, text, now(), result["is_toxic"], result["is_spam"],
         result["top_intent"], hide, error),
    )[0]


def decide(comment_id, hidden):
    """The admin's decision. Returns the updated comment, or None if it does not exist."""
    rows = query("SELECT * FROM comments WHERE id = ?", (comment_id,))
    if not rows:
        return None
    if rows[0]["source"] == "facebook" and bool(rows[0]["hidden"]) != hidden:
        facebook.set_hidden(rows[0]["external_id"], hidden)
    return query(
        "UPDATE comments SET hidden = ?, reviewed = 1, error = NULL WHERE id = ? RETURNING *",
        (hidden, comment_id),
    )[0]


def group(row):
    if row["reviewed"]:
        return "done"
    if row["is_toxic"] or row["is_spam"]:
        return "review"
    return "reply" if row["intent"] in REPLY_INTENTS else "fine"


def inbox():
    rows = query("SELECT * FROM comments ORDER BY id DESC LIMIT 500")
    return {"comments": [{**r, "group": group(r)} for r in rows], "facebook": facebook_status}


def visible(source):
    """What the public sees under the demo post."""
    return query(
        "SELECT id, author, text FROM comments WHERE source = ? AND hidden = 0 ORDER BY id DESC LIMIT 50",
        (source,),
    )


def check_facebook():
    if facebook_status["page"] is None:
        facebook_status["page"] = facebook.page_name()
    found = facebook.recent_comments()
    known = {r["external_id"] for r in query("SELECT external_id FROM comments WHERE external_id IS NOT NULL")}
    for item in reversed(found):  # oldest first
        if item["id"] not in known and not stop.is_set():
            add_comment("facebook", item["author"], item["text"][:5000], item["id"])


def watch_facebook():
    while not stop.is_set():
        try:
            check_facebook()
            facebook_status["error"] = None
        except facebook.FacebookError as err:
            facebook_status["error"] = str(err)
        except Exception:
            log.exception("Checking Facebook failed")
            facebook_status["error"] = "Something went wrong. See the backend Terminal."
        facebook_status["last_check"] = now()
        stop.wait(CHECK_EVERY)


def start():
    create_table()
    if facebook.CONFIGURED:
        stop.clear()
        Thread(target=watch_facebook, daemon=True).start()
