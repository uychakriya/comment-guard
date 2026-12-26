"""Train baseline models for toxic comment and spam detection on social media comments.

Each task uses the same simple, laptop-friendly recipe:
  TF-IDF features (word 1-2 grams + character 2-5 grams) -> Logistic Regression

Character n-grams let the model read obfuscated words such as "Fr33 c@sh",
which a keyword blocklist would miss (see slide 2).

Intent is handled by the zero-shot model in app.py (the approach on slides 4-5),
because no public, licensed dataset of labeled Facebook comment intents
exists. If you label your own comments in data/my_intent_comments.csv
(columns: text,intent), `python train.py --task intent` trains a model on them.

Usage:
    python train.py              # download data (first run), train, write metrics
    python train.py --task spam
"""

import argparse
import html
import warnings
import json
import time
import urllib.request
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    f1_score,
    precision_recall_fscore_support,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import FeatureUnion, Pipeline

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
MODELS = ROOT / "models"
REPORTS = ROOT / "reports"

HF_JIGSAW = (
    "https://huggingface.co/datasets/thesofakillers/"
    "jigsaw-toxic-comment-classification-challenge/resolve/main/"
)
SOURCES = {
    # Jigsaw Toxic Comment Classification Challenge (Wikipedia talk comments, CC BY-SA 3.0)
    "jigsaw_train.csv": HF_JIGSAW + "train.csv",
    "jigsaw_test.csv": HF_JIGSAW + "test.csv",
    "jigsaw_test_labels.csv": HF_JIGSAW + "test_labels.csv",
    # SMS Spam Collection (Almeida & Hidalgo, UCI, CC BY 4.0)
    "sms.tsv": "https://raw.githubusercontent.com/justmarkham/pycon-2016-tutorial/master/data/sms.tsv",
    # YouTube Spam Collection (Alberto & Lochter, UCI, CC BY 4.0), with audited labels,
    # split by video so the test videos are never seen in training
    **{
        f"youtube_{s}.csv": "https://huggingface.co/datasets/PritRai75/"
        f"youtube-spam-collection-audited/resolve/main/data/{s}.csv"
        for s in ["train", "validation", "test"]
    },
}

TOXIC_LABELS = ["toxic", "severe_toxic", "obscene", "threat", "insult", "identity_hate"]
SEED = 42
# scikit-learn 1.10 renamed C to alpha; keep C so older versions still work.
warnings.filterwarnings("ignore", category=FutureWarning)


def download():
    DATA.mkdir(exist_ok=True)
    for name, url in SOURCES.items():
        path = DATA / name
        if path.exists():
            continue
        print(f"Downloading {name} ...")
        urllib.request.urlretrieve(url, path)


def make_vectorizer(max_word=100_000, max_char=200_000):
    return FeatureUnion(
        [
            (
                "word",
                TfidfVectorizer(
                    ngram_range=(1, 2), min_df=2, max_features=max_word,
                    sublinear_tf=True, strip_accents="unicode",
                ),
            ),
            (
                "char",
                TfidfVectorizer(
                    analyzer="char_wb", ngram_range=(2, 5), min_df=2,
                    max_features=max_char, sublinear_tf=True,
                ),
            ),
        ]
    )


def best_threshold(y_true, prob):
    """Pick the probability cut-off with the best F1 (balances precision and recall)."""
    grid = np.arange(0.05, 0.96, 0.01)
    scores = [f1_score(y_true, (prob >= t).astype(int), zero_division=0) for t in grid]
    return round(float(grid[int(np.argmax(scores))]), 2)


def binary_metrics(y_true, prob, threshold=0.5):
    pred = (prob >= threshold).astype(int)
    p, r, f, _ = precision_recall_fscore_support(y_true, pred, average="binary", zero_division=0)
    return {
        "accuracy": round(accuracy_score(y_true, pred), 4),
        "precision": round(p, 4),
        "recall": round(r, 4),
        "f1": round(f, 4),
        "roc_auc": round(roc_auc_score(y_true, prob), 4),
        "threshold": threshold,
        "positives_in_test": int(np.sum(y_true)),
        "test_size": int(len(y_true)),
    }


# ---------------------------------------------------------------- toxic
def train_toxic():
    train = pd.read_csv(DATA / "jigsaw_train.csv")
    test = pd.read_csv(DATA / "jigsaw_test.csv").merge(
        pd.read_csv(DATA / "jigsaw_test_labels.csv"), on="id"
    )
    test = test[test["toxic"] != -1]  # -1 = not scored in the Kaggle competition

    train, val = train_test_split(train, test_size=0.1, random_state=SEED)

    vec = make_vectorizer()
    t0 = time.time()
    Xtr = vec.fit_transform(train["comment_text"])
    Xval = vec.transform(val["comment_text"])
    Xte = vec.transform(test["comment_text"])

    heads, thresholds, metrics = {}, {}, {}
    for label in TOXIC_LABELS:
        clf = LogisticRegression(C=4.0, max_iter=1000, class_weight="balanced")
        clf.fit(Xtr, train[label])
        heads[label] = clf
        # threshold chosen on the validation split, never on the test set
        thresholds[label] = best_threshold(val[label].values, clf.predict_proba(Xval)[:, 1])
        metrics[label] = binary_metrics(test[label].values, clf.predict_proba(Xte)[:, 1], thresholds[label])
        print(f"  {label:14s} F1={metrics[label]['f1']:.3f}  AUC={metrics[label]['roc_auc']:.3f}")

    metrics["mean_roc_auc"] = round(float(np.mean([metrics[l]["roc_auc"] for l in TOXIC_LABELS])), 4)
    metrics["train_size"] = int(len(train))
    metrics["train_seconds"] = round(time.time() - t0, 1)
    joblib.dump({"vectorizer": vec, "heads": heads, "thresholds": thresholds, "labels": TOXIC_LABELS}, MODELS / "toxic.joblib", compress=3)
    return metrics


# ---------------------------------------------------------------- spam
def clean(text):
    return html.unescape(str(text)).replace("\ufeff", "").strip()


def load_youtube(split):
    df = pd.read_csv(DATA / f"youtube_{split}.csv")
    return pd.DataFrame({"text": df["content"].map(clean), "y": df["label_corrected"].astype(int)})


def train_spam():
    """Train on YouTube comments + SMS, test on unseen YouTube videos and held-out SMS."""
    sms = pd.read_csv(DATA / "sms.tsv", sep="\t", header=None, names=["label", "text"])
    sms["y"] = (sms["label"] == "spam").astype(int)
    sms_tr, sms_te = train_test_split(sms[["text", "y"]], test_size=0.2, stratify=sms["y"], random_state=SEED)
    yt_tr = pd.concat([load_youtube("train"), load_youtube("validation")])
    yt_te = load_youtube("test")
    tr = pd.concat([yt_tr, sms_tr], ignore_index=True)

    t0 = time.time()
    model = Pipeline(
        [
            ("tfidf", make_vectorizer(max_word=50_000, max_char=100_000)),
            ("clf", LogisticRegression(C=10.0, max_iter=1000, class_weight="balanced")),
        ]
    )
    model.fit(tr["text"], tr["y"])
    metrics = {
        "youtube_comments_test": binary_metrics(yt_te["y"].values, model.predict_proba(yt_te["text"])[:, 1]),
        "sms_test": binary_metrics(sms_te["y"].values, model.predict_proba(sms_te["text"])[:, 1]),
        "train_size": int(len(tr)),
        "train_seconds": round(time.time() - t0, 1),
    }
    for k in ["youtube_comments_test", "sms_test"]:
        print(f"  spam {k:22s} F1={metrics[k]['f1']:.3f}  AUC={metrics[k]['roc_auc']:.3f}")
    joblib.dump(model, MODELS / "spam.joblib", compress=3)
    return metrics


# ---------------------------------------------------------------- intent (optional)
def train_intent():
    """Train on your own labeled comments: data/my_intent_comments.csv (text,intent)."""
    path = DATA / "my_intent_comments.csv"
    if not path.exists():
        print(f"  skipped: put your labeled comments in {path} (columns: text,intent)")
        return None
    df = pd.read_csv(path).dropna()
    tr, te = train_test_split(df, test_size=0.2, stratify=df["intent"], random_state=SEED)
    model = Pipeline(
        [
            ("tfidf", make_vectorizer(max_word=20_000, max_char=50_000)),
            ("clf", LogisticRegression(C=10.0, max_iter=2000, class_weight="balanced")),
        ]
    )
    model.fit(tr["text"], tr["intent"])
    pred = model.predict(te["text"])
    print(classification_report(te["intent"], pred, digits=3, zero_division=0))
    joblib.dump(model, MODELS / "intent.joblib", compress=3)
    return {
        "accuracy": round(accuracy_score(te["intent"], pred), 4),
        "macro_f1": round(f1_score(te["intent"], pred, average="macro"), 4),
        "train_size": int(len(tr)),
        "test_size": int(len(te)),
    }


TASKS = {"toxic": train_toxic, "spam": train_spam, "intent": train_intent}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--task", choices=list(TASKS) + ["all"], default="all")
    args = ap.parse_args()

    download()
    MODELS.mkdir(exist_ok=True)
    REPORTS.mkdir(exist_ok=True)

    metrics_path = REPORTS / "metrics.json"
    all_metrics = json.loads(metrics_path.read_text()) if metrics_path.exists() else {}
    names = ["toxic", "spam"] if args.task == "all" else [args.task]
    if args.task == "all" and (DATA / "my_intent_comments.csv").exists():
        names.append("intent")
    for name in names:
        print(f"Training {name} ...")
        result = TASKS[name]()
        if result is not None:
            all_metrics[name] = result
    metrics_path.write_text(json.dumps(all_metrics, indent=2))
    print(f"Saved models to {MODELS} and metrics to {metrics_path}")


if __name__ == "__main__":
    main()
