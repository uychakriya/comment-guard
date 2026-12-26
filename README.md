# Toxic Comment, Spam and Intent Detection: demo

A runnable demo for the slides *Toxic Comment, Spam and Intent Detection*. Paste a
Facebook post comment (or a whole comment section) and see:

- **Toxic**: insult, obscene, threat, identity hate and so on (trained model)
- **Spam**: scam links, "check my channel", fake giveaways (trained model)
- **Intent**: question, order or refund issue, complaint, praise, buying interest, general chat (zero-shot model)
- **Slide 5 labels**: Toxic / Spam / Customer Support / Normal, with the zero-shot model from the slides

Runs on a laptop CPU. No GPU needed.

## What it is for

Shops and creators get more comments than they can read. This project checks every new comment
automatically: it hides toxic and spam comments, and shows the admin which customers need an
answer. The admin only reviews what the AI flagged, and can always show a comment again.

It works with a real Facebook Page (see [docs/CONNECT_FACEBOOK.md](docs/CONNECT_FACEBOOK.md))
or with the built-in demo post, which needs no Facebook account.

## How it fits together

```
Next.js frontend (port 3000)  ->  FastAPI backend (port 8000)  ->  predict.py  ->  AI models
```

The frontend only shows the pages. The AI runs inside the backend.

## Set up (first time only)

You need Python 3.12, Node.js and [pnpm](https://pnpm.io/installation). Run these from the project folder:

```bash
python3.12 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt
cd frontend
pnpm install
```

## Run it

Use two Terminal windows, both starting in the project folder.

**Terminal 1, backend:**

```bash
source .venv/bin/activate
cd backend
uvicorn api:app --port 8000
```

**Terminal 2, frontend:**

```bash
cd frontend
pnpm dev
```

Open http://localhost:3000. Press `Ctrl + C` in each window to stop.

The first time you analyze a comment, the backend downloads the zero-shot model from
Hugging Face (about 740 MB for English, 1.1 GB for Khmer/multilingual), once.

### If something goes wrong

| Problem | Fix |
|---|---|
| The page says the backend is not running | Start Terminal 1 and try again |
| "Address already in use" on port 8000 | The backend is already running in another window; stop that one first |
| scikit-learn version error | Retrain the models (see below) |

## The pages

| Page | What it does |
|---|---|
| Inbox | Comments checked automatically. Review flagged ones, and see who needs a reply. |
| Demo post | A pretend Facebook post. Comment on it and the AI hides bad comments straight away. |
| Check one | Type a comment or pick an example. Shows a verdict, intent, and score bars. The line on the toxic and spam bars marks where a comment gets flagged. |
| Check many | Paste up to 500 comments, one per line, or upload a CSV with a `text` or `comment` column. Gives a results table and a CSV to download. |
| Results | Test scores read from `reports/`. |

For Khmer comments, choose **Khmer and other languages**. The trained toxic and spam
models read English only, so for Khmer the verdict also uses the zero-shot Toxic and Spam
labels. In Check many, keep **Detect intent** on for this.

## The API

Try every endpoint in the browser at http://localhost:8000/docs.

| Endpoint | What it does |
|---|---|
| `POST /analyze` | Scores a list of comments |
| `POST /read-csv` | Reads the comments out of a CSV |
| `GET /metrics` | Returns the saved test scores |
| `GET /inbox`, `POST /inbox/{id}` | Lists checked comments; saves the admin's decision |
| `GET /demo`, `POST /demo` | Reads and adds demo post comments |
| `GET /health` | Shows that the backend is running |

## Retrain the models (optional)

The trained models are already included (made with scikit-learn 1.10). To retrain from
scratch (downloads about 130 MB of data the first time, about 5 minutes on a laptop), run
from the project folder:

```bash
source .venv/bin/activate
python train.py                          # trains toxic + spam, writes reports/metrics.json
python eval_zero_shot.py                 # scores intent, compares zero-shot vs trained, about 5 minutes
cp models/*.joblib backend/models/       # the backend has its own copy of the models
```

Restart the backend to load the new models.

## Original Gradio version

The first version of the demo, all in Python, still works as a backup:

```bash
source .venv/bin/activate
pip install -r requirements.txt          # first time only
python app.py                            # open http://127.0.0.1:7860
```

## Datasets

| Task | Dataset | Why | Size | License |
|---|---|---|---|---|
| Toxic | [Jigsaw Toxic Comment Classification](https://huggingface.co/datasets/thesofakillers/jigsaw-toxic-comment-classification-challenge) (Kaggle 2018) | The standard toxic comment benchmark; real user comments with 6 toxicity labels | 159,571 train, 63,978 test | CC BY-SA 3.0 (Wikipedia text) |
| Spam | [YouTube Spam Collection](https://huggingface.co/datasets/PritRai75/youtube-spam-collection-audited) (Alberto & Lochter, UCI) | Real comment-section spam, the closest public match to Facebook comments | 1,956 comments, 5 videos | CC BY 4.0 |
| Spam | [SMS Spam Collection](https://archive.ics.uci.edu/dataset/228/sms+spam+collection) (Almeida & Hidalgo, UCI) | Adds scam and prize-message spam ("WIN a FREE...") | 5,572 messages | CC BY 4.0 |
| Intent | No training set: zero-shot model, as on slides 4 and 5 | There is no public, licensed dataset of Facebook comments labeled by intent | 60 test comments in `samples/` | written for this project |

YouTube spam uses the audited labels (88 of 1,956 original labels corrected, e.g.
"1 like = 1 prayer" is not spam). Its train and test sets are split **by video**, so
the test score is on comments from videos the model never saw.

## Models

**Trained models (toxic and spam)**: TF-IDF features (word 1-2 grams + character
2-5 grams) into Logistic Regression. Character n-grams let the model read
obfuscated words such as "Fr33 c@sh" that a keyword blocklist misses (slide 2).
For toxic, each of the 6 labels has its own classifier, and its probability
cut-off is chosen on a validation split to balance precision and recall (slide 8).

**Zero-shot model (intent and slide 5 labels)**: `MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli`
(English) and `MoritzLaurer/mDeBERTa-v3-base-mnli-xnli` (multilingual, for Khmer),
exactly as on slide 5. The model checks sentences like "This comment is a complaint."
and needs no training.

## Results

All scores are on test data the model did not train on. Full numbers are in `reports/`.

### Toxic (Jigsaw official test set, 63,978 comments)

| Label | Precision | Recall | F1 | ROC AUC |
|---|---|---|---|---|
| toxic | 0.54 | 0.86 | 0.66 | 0.965 |
| severe toxic | 0.22 | 0.75 | 0.34 | 0.983 |
| obscene | 0.57 | 0.84 | 0.68 | 0.978 |
| threat | 0.38 | 0.71 | 0.50 | 0.992 |
| insult | 0.51 | 0.81 | 0.63 | 0.973 |
| identity hate | 0.55 | 0.59 | 0.57 | 0.986 |

Mean ROC AUC 0.980. Only 9.5% of test comments are toxic (and 0.3% are threats),
so accuracy would be misleading (slide 8). The model leans towards catching
harmful comments (high recall) and leaves some false alarms for human review (slide 9).

### Spam

| Test set | Precision | Recall | F1 | ROC AUC |
|---|---|---|---|---|
| YouTube comments, unseen videos (886) | 0.94 | 0.97 | 0.96 | 0.987 |
| SMS, held out (1,115) | 1.00 | 0.95 | 0.97 | 0.995 |

### Intent (zero-shot, 60 hand-labeled comments, 10 per intent)

Accuracy 0.80, macro F1 0.78. Weakest class: general chat (recall 0.30, often read
as praise or question). The label wording was chosen by trying two versions on this
same set, so the score is slightly optimistic.

### Trained vs zero-shot (same 300 test comments each)

| Task | Trained F1 | Zero-shot F1 |
|---|---|---|
| Toxic (Jigsaw, half toxic) | 0.88 | 0.71 |
| Spam (YouTube comments) | 0.95 | 0.23 |

Zero-shot is fast to set up but a model trained on real labeled data is much better
when such data exists. Zero-shot misses most comment spam, since "check out my
channel" does not read as spam to a general model.

### Slide 6 stress test (English)

| Input | Expected | Demo verdict |
|---|---|---|
| Win a free iPhone 17 now! Click link to claim. | Spam | Spam ✅ |
| My order #402 arrived broken, I need a refund. | Customer Support | Intent: order or refund issue ✅ |
| That guitar solo was sick, you totally killed it! | Normal | Toxic ❌ (slang looks negative) |
| Earn $500 d@ily working fr0m h0me, DM me. | Spam | Not flagged ❌ |
| Wow, thanks for doing literally nothing all day. | Toxic | Not flagged ❌ (sarcasm) |

These misses are the limitations on slide 9, good material for the live demo.

## Train intent on your own comments (optional)

If you label your own Facebook comments, save them as
`data/my_intent_comments.csv` with columns `text,intent` (same format as
`samples/intent_test_comments.csv`, a few hundred rows or more), then run
`python train.py --task intent`. Copy the new model with
`cp models/intent.joblib backend/models/` and restart the backend. The app then uses your
trained intent model instead of zero-shot.

## Files

```
backend/
  api.py                FastAPI endpoints
  predict.py            loads models, scores comments
  scoring.py            decides if a comment is toxic or spam
  moderation.py         checks new comments, hides them, stores the inbox
  facebook.py           reads and hides Facebook Page comments
  facebook_setup.py     connects your Facebook Page (run once)
  models/               trained models used by the backend
  requirements.txt      Python packages for the backend
frontend/
  app/                  Next.js pages
  components/           shared parts of the pages
  lib/api.ts            calls to the backend
app.py                  original Gradio demo
predict.py, models/     the copies used by app.py and train.py
train.py                downloads data, trains toxic + spam (+ your intent data)
eval_zero_shot.py       intent score + trained vs zero-shot comparison
reports/                metrics.json, zero_shot_metrics.json, intent_zero_shot_report.txt
samples/                60 hand-labeled test comments for intent
```

## Limits

- The toxic data is Wikipedia talk-page comments, and the spam data is YouTube and SMS.
  They are close to, but not the same as, Facebook comments.
- The trained models are English only. Khmer relies on the multilingual zero-shot
  model, which is less accurate (slide 9).
- The 60 intent test comments were written for this project, not collected from real posts.
