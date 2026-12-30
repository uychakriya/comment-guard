"""Scores comments with predict.py and decides which ones are toxic or spam."""

import re
from threading import Lock

import predict

MODELS = {
    "english": "English (DeBERTa-v3)",
    "multilingual": "Khmer / multilingual (mDeBERTa-v3)",
}
SPAM_CUTOFF = 0.5
# The models miss short accusations such as "Scammer", so a fixed rule flags them.
# They count as toxic, so they are hidden too, but the pages label them "Scam".
# Every other word must be a filler word. That keeps real complaints visible, such as
# "I got scammed, I want a refund", and harmless uses such as "love the fake fur".
ACCUSATIONS = {"scam", "scams", "scammer", "scammers", "fake", "fakes", "fraud", "frauds"}
FILLERS = set(
    "a all an and are big bro guys is it its it's just lol page post really seller shop so store "
    "such that the these they they're this those total totally very you you're your".split()
)
QUESTION_STARTS = {"is", "are"}
# One analysis at a time, so two requests never load the same large model twice.
model_lock = Lock()


def has_khmer(text):
    return any("\u1780" <= ch <= "\u17ff" for ch in text)


def is_accusation(text):
    """True for a short comment that only calls the shop a scam or a fake."""
    words = re.findall(r"[^\W_]+(?:'[^\W_]+)*", text.lower().replace("’", "'"))
    if "?" in text or not words or words[0] in QUESTION_STARTS:
        return False
    return not ACCUSATIONS.isdisjoint(words) and ACCUSATIONS.union(FILLERS).issuperset(words)


def build_result(text, toxic, spam, intent, slide):
    is_toxic = predict.is_toxic(toxic)
    is_spam = spam >= SPAM_CUTOFF
    if slide and has_khmer(text):
        # The trained models read English only, so Khmer also uses the zero-shot labels.
        top = max(slide, key=slide.get)
        is_toxic = is_toxic or top == "Toxic"
        is_spam = is_spam or top == "Spam"
    accusation = is_accusation(text)
    return {
        "text": text,
        "is_toxic": is_toxic or accusation,
        "is_accusation": accusation,
        "is_spam": is_spam,
        "has_khmer": has_khmer(text),
        "top_intent": max(intent, key=intent.get) if intent else None,
        "toxic": toxic,
        "spam": spam,
        "intent": intent,
        "general": slide,
    }


def score(comments, model="english", use_zero_shot=True):
    name = MODELS[model]
    blank = [None] * len(comments)
    with model_lock:
        toxic = predict.toxic_scores(comments)
        spam = predict.spam_scores(comments)
        intents = predict.intent_scores(comments, name) if use_zero_shot else blank
        slides = predict.slide_zero_shot(comments, name) if use_zero_shot else blank
    return [build_result(*row) for row in zip(comments, toxic, spam, intents, slides)]


def score_one(text):
    """Scores one comment and picks the model from its language."""
    return score([text], "multilingual" if has_khmer(text) else "english")[0]


def cutoffs():
    return {
        "toxic": {k: float(v) for k, v in predict.toxic_thresholds().items()},
        "spam": SPAM_CUTOFF,
    }
