"""Scores comments with predict.py and decides which ones are toxic or spam."""

from threading import Lock

import predict

MODELS = {
    "english": "English (DeBERTa-v3)",
    "multilingual": "Khmer / multilingual (mDeBERTa-v3)",
}
SPAM_CUTOFF = 0.5
# One analysis at a time, so two requests never load the same large model twice.
model_lock = Lock()


def has_khmer(text):
    return any("\u1780" <= ch <= "\u17ff" for ch in text)


def build_result(text, toxic, spam, intent, slide):
    is_toxic = predict.is_toxic(toxic)
    is_spam = spam >= SPAM_CUTOFF
    if slide and has_khmer(text):
        # The trained models read English only, so Khmer also uses the zero-shot labels.
        top = max(slide, key=slide.get)
        is_toxic = is_toxic or top == "Toxic"
        is_spam = is_spam or top == "Spam"
    return {
        "text": text,
        "is_toxic": is_toxic,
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
