"""FastAPI backend: receives comments from the frontend and scores them with predict.py.

    uvicorn api:app --port 8000      # then open http://localhost:8000/docs
"""

import io
import json
import logging
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Literal

import pandas as pd
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, StringConstraints

import facebook
import moderation
import scoring

log = logging.getLogger("uvicorn.error")
REPORTS = Path(__file__).resolve().parent.parent / "reports"
AI_FAILED = (
    "The AI models could not score this. The first run needs internet to download "
    "the language model. See the backend Terminal for details."
)
MAX_COMMENTS = 500
MAX_CSV_BYTES = 5 * 1024 * 1024
CSV_COLUMNS = ("text", "comment", "message", "content")

Comment = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]
ModelName = Literal["english", "multilingual"]

@asynccontextmanager
async def lifespan(_app):
    moderation.start()
    yield
    moderation.stop.set()


app = FastAPI(title="Toxic, Spam and Intent API", lifespan=lifespan)
# The frontend runs on another port, so the browser needs permission to call this API.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1):\d+",
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

class AnalyzeRequest(BaseModel):
    comments: list[Comment] = Field(min_length=1, max_length=MAX_COMMENTS)
    model: ModelName = "english"
    use_zero_shot: bool = True


class DemoComment(BaseModel):
    author: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
    text: Comment


class Decision(BaseModel):
    hidden: bool


class PostCaption(BaseModel):
    caption: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=65000)]


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/analyze")
def analyze(req: AnalyzeRequest):
    try:
        results = scoring.score(req.comments, req.model, req.use_zero_shot)
    except Exception as err:
        log.exception("Analysis failed")
        raise HTTPException(500, AI_FAILED) from err
    return {"cutoffs": scoring.cutoffs(), "results": results}


@app.get("/inbox")
def get_inbox():
    """The checked comments of the demo post and of the Facebook post being scanned, newest first."""
    return moderation.inbox()


@app.post("/inbox/{comment_id}")
def decide(comment_id: int, decision: Decision):
    """The admin hides or shows a comment. For Facebook comments this changes the real Page."""
    try:
        row = moderation.decide(comment_id, decision.hidden)
    except facebook.FacebookError as err:
        raise HTTPException(502, str(err)) from err
    if row is None:
        raise HTTPException(404, "This comment no longer exists.")
    return row


@app.post("/facebook/post")
def choose_post(req: PostCaption):
    """Scan only the Page post with this caption."""
    if not facebook.CONFIGURED:
        raise HTTPException(400, "No Facebook Page is connected.")
    try:
        return moderation.choose_post(req.caption)
    except facebook.PostNotFound as err:
        raise HTTPException(404, str(err)) from err
    except facebook.FacebookError as err:
        raise HTTPException(502, str(err)) from err


@app.post("/facebook/stop")
def stop_scanning():
    """Stop scanning. The checked comments stay saved, and come back with the same post."""
    moderation.stop_scanning()
    return {"post": None}


@app.get("/demo")
def demo_comments():
    """The demo post's caption, and the comments the public can see under it."""
    return {"caption": moderation.DEMO_CAPTION, "comments": moderation.visible("demo")}


@app.post("/demo")
def post_demo_comment(comment: DemoComment):
    """A new comment on the demo post. It is checked straight away."""
    try:
        return moderation.add_comment("demo", comment.author, comment.text)
    except Exception as err:
        log.exception("Demo comment failed")
        raise HTTPException(500, AI_FAILED) from err


@app.post("/read-csv")
def read_csv(file: Annotated[UploadFile, File()]):
    """Pull the comments out of a CSV with a text or comment column."""
    raw = file.file.read(MAX_CSV_BYTES + 1)
    if len(raw) > MAX_CSV_BYTES:
        raise HTTPException(413, "This file is larger than 5 MB. Split it into smaller files.")
    try:
        df = pd.read_csv(io.BytesIO(raw), encoding="utf-8-sig", dtype=str)
    except (ValueError, pd.errors.ParserError) as err:
        raise HTTPException(400, "This file could not be read. Save it as a UTF-8 CSV and try again.") from err
    column = next((c for c in df.columns if c.strip().lower() in CSV_COLUMNS), df.columns[0])
    # One comment per line in the text box, so line breaks inside a comment become spaces.
    comments = [" ".join(t.split()) for t in df[column].dropna()]
    return {"comments": [c for c in comments if c]}


@app.get("/metrics")
def metrics():
    """Test scores written by train.py and eval_zero_shot.py."""
    try:
        trained = json.loads((REPORTS / "metrics.json").read_text())
        zero_shot = json.loads((REPORTS / "zero_shot_metrics.json").read_text())
    except (OSError, ValueError) as err:
        raise HTTPException(
            404, "No saved results found. Run train.py and eval_zero_shot.py first."
        ) from err
    return {"trained": trained, "zero_shot": zero_shot}
