"""Load the trained models and the zero-shot model, and score comments."""

from functools import lru_cache
from pathlib import Path

import joblib
import numpy as np

MODELS = Path(__file__).resolve().parent / "models"

# Zero-shot models named on slide 5
ZERO_SHOT_MODELS = {
    "English (DeBERTa-v3)": "MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli",
    "Khmer / multilingual (mDeBERTa-v3)": "MoritzLaurer/mDeBERTa-v3-base-mnli-xnli",
}
# Labels from slide 5, each with the sentence the model checks ("This comment is ...")
SLIDE_LABELS = {
    "Toxic": "toxic or insulting",
    "Spam": "spam or an advertisement",
    "Customer Support": "a customer asking for help",
    "Normal": "a normal comment",
}
# Intents that fit Facebook comment sections, each with the sentence the
# model checks ("This comment is ..."). The wording was picked by trying two versions
# on samples/intent_test_comments.csv, so that score is a little optimistic.
INTENT_LABELS = {
    "question": "a question",
    "order or refund issue": "about a problem with an order, delivery or refund",
    "complaint": "a complaint",
    "praise": "praise",
    "buying interest": "about wanting to buy or order",
    "general chat": "small talk",
}
INTENT_TEMPLATE = "This comment is {}."


@lru_cache(maxsize=None)
def _toxic_bundle():
    return joblib.load(MODELS / "toxic.joblib")


@lru_cache(maxsize=None)
def _spam_model():
    return joblib.load(MODELS / "spam.joblib")


@lru_cache(maxsize=None)
def _custom_intent_model():
    path = MODELS / "intent.joblib"
    return joblib.load(path) if path.exists() else None


@lru_cache(maxsize=2)
def _zero_shot(model_name):
    from transformers import pipeline  # imported here so the trained models load fast

    return pipeline("zero-shot-classification", model=ZERO_SHOT_MODELS.get(model_name, model_name))


def toxic_scores(texts):
    """Probability per toxic category (Jigsaw labels) for each text."""
    b = _toxic_bundle()
    X = b["vectorizer"].transform(texts)
    return [
        {label: float(p) for label, p in zip(b["labels"], row)}
        for row in np.column_stack([b["heads"][l].predict_proba(X)[:, 1] for l in b["labels"]])
    ]


def toxic_thresholds():
    return _toxic_bundle()["thresholds"]


def is_toxic(scores):
    th = toxic_thresholds()
    return any(scores[l] >= th[l] for l in scores)


def spam_scores(texts):
    return [float(p) for p in _spam_model().predict_proba(texts)[:, 1]]


def intent_scores(texts, model_name="English (DeBERTa-v3)"):
    """Intent probabilities. Uses your own trained intent model if you made one."""
    custom = _custom_intent_model()
    if custom is not None:
        return [dict(zip(custom.classes_, map(float, p))) for p in custom.predict_proba(texts)]
    zs = _zero_shot(model_name)
    names = {v: k for k, v in INTENT_LABELS.items()}
    out = zs(list(texts), list(INTENT_LABELS.values()), hypothesis_template=INTENT_TEMPLATE)
    out = out if isinstance(out, list) else [out]
    return [{names[l]: s for l, s in zip(r["labels"], r["scores"])} for r in out]


def slide_zero_shot(texts, model_name="English (DeBERTa-v3)"):
    """The slides' setup: one zero-shot model, labels Toxic / Spam / Customer Support / Normal."""
    zs = _zero_shot(model_name)
    names = {v: k for k, v in SLIDE_LABELS.items()}
    out = zs(list(texts), list(SLIDE_LABELS.values()), hypothesis_template="This comment is {}.")
    out = out if isinstance(out, list) else [out]
    return [{names[l]: s for l, s in zip(r["labels"], r["scores"])} for r in out]
