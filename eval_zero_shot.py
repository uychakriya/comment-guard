"""Score the zero-shot model (slides 4-5) and compare it with the trained models.

  1. Intent: zero-shot on samples/intent_test_comments.csv (60 hand-labeled comments).
  2. Toxic and spam: trained model vs zero-shot on the same random test comments.

    python eval_zero_shot.py            # 300 comments per task, about 5-10 minutes on a CPU
    python eval_zero_shot.py --n 100
"""

import argparse
import json
import warnings
from pathlib import Path

import pandas as pd
from sklearn.metrics import accuracy_score, classification_report, f1_score, precision_recall_fscore_support

import predict
from train import DATA, REPORTS, SEED, load_youtube

warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parent
MODEL = "English (DeBERTa-v3)"


def prf(y, pred):
    p, r, f, _ = precision_recall_fscore_support(y, pred, average="binary", zero_division=0)
    return {"precision": round(p, 4), "recall": round(r, 4), "f1": round(f, 4), "n": int(len(y))}


def zero_shot_yes(texts, label):
    """Binary zero-shot: the comment's top slide-5 label is `label`."""
    return [int(max(s, key=s.get) == label) for s in predict.slide_zero_shot(texts, MODEL)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=300, help="test comments per task for toxic and spam")
    args = ap.parse_args()
    results = {}

    # 1. intent
    df = pd.read_csv(ROOT / "samples" / "intent_test_comments.csv")
    scores = predict.intent_scores(df["text"].tolist(), MODEL)
    pred = [max(s, key=s.get) for s in scores]
    results["intent_zero_shot"] = {
        "accuracy": round(accuracy_score(df["intent"], pred), 4),
        "macro_f1": round(f1_score(df["intent"], pred, average="macro"), 4),
        "n": int(len(df)),
    }
    report = classification_report(df["intent"], pred, digits=3, zero_division=0)
    (REPORTS / "intent_zero_shot_report.txt").write_text(report)
    print("Intent (zero-shot)\n" + report)

    # 2. toxic: Jigsaw test sample, balanced so the sample has enough toxic comments
    test = pd.read_csv(DATA / "jigsaw_test.csv").merge(pd.read_csv(DATA / "jigsaw_test_labels.csv"), on="id")
    test = test[test["toxic"] != -1]
    half = args.n // 2
    sample = pd.concat(
        [test[test.toxic == 1].sample(half, random_state=SEED), test[test.toxic == 0].sample(half, random_state=SEED)]
    )
    texts, y = sample["comment_text"].tolist(), sample["toxic"].values
    trained = [int(predict.is_toxic(s)) for s in predict.toxic_scores(texts)]
    results["toxic_balanced_sample"] = {"trained": prf(y, trained), "zero_shot": prf(y, zero_shot_yes(texts, "Toxic"))}
    print("Toxic:", results["toxic_balanced_sample"])

    # 3. spam: YouTube comments from unseen videos
    yt = load_youtube("test").sample(min(args.n, 886), random_state=SEED)
    texts, y = yt["text"].tolist(), yt["y"].values
    trained = [int(p >= 0.5) for p in predict.spam_scores(texts)]
    results["spam_youtube_sample"] = {"trained": prf(y, trained), "zero_shot": prf(y, zero_shot_yes(texts, "Spam"))}
    print("Spam:", results["spam_youtube_sample"])

    (REPORTS / "zero_shot_metrics.json").write_text(json.dumps(results, indent=2))
    print(f"Saved {REPORTS / 'zero_shot_metrics.json'}")


if __name__ == "__main__":
    main()
