# Comment Checker: Toxic, Spam and Intent Detection

An AI tool that helps online shops and creators manage the comments on their Facebook posts.
It hides toxic and spam comments, and shows which customers need an answer.

## The problem

A busy Facebook post gets more comments than one person can read:

- Insults and scam links stay visible and drive customers away.
- Real questions, orders and complaints get lost between other comments.
- Blocking fixed keywords misses disguised words such as "Fr33 c@sh".

## Our solution

Every new comment goes through these steps:

1. **Check for toxic content**: insults, threats, obscene words and identity hate.
2. **Check for spam**: scam links, fake giveaways, "check out my channel".
3. **Find the intent**: question, order or refund issue, complaint, praise, buying interest or general chat.
4. **Act**: toxic and spam comments are hidden. Questions, orders, complaints and buying interest go to a "Needs a reply" list.
5. **Let a person decide**: the admin reviews what the AI flagged and can show any comment again.

It supports English, and Khmer through a multilingual model. It runs on a normal laptop with no GPU.
You can try everything on the built-in demo post, without a Facebook account. It can also
connect to a real Facebook Page (see [docs/CONNECT_FACEBOOK.md](docs/CONNECT_FACEBOOK.md)).

## How it fits together

```
Next.js frontend (port 3000)  ->  FastAPI backend (port 8000)  ->  AI models
```

| Part | Built with |
|---|---|
| Website | Next.js, React, TypeScript |
| Backend | Python, FastAPI, SQLite |
| Toxic and spam detection | Our own trained models (scikit-learn) |
| Intent detection, and Khmer | Ready-made zero-shot models (Hugging Face Transformers) |

## 1. Install the tools

| Tool | Mac | Windows |
|---|---|---|
| Python 3.12 | [python.org](https://www.python.org/downloads/) | [python.org](https://www.python.org/downloads/), and keep the `py` launcher ticked |
| Node.js (LTS) | [nodejs.org](https://nodejs.org) | [nodejs.org](https://nodejs.org) |
| pnpm | [pnpm.io/installation](https://pnpm.io/installation) | [pnpm.io/installation](https://pnpm.io/installation) |

You also need internet for the setup and for the first comment you analyze.

## 2. Set up the project (first time only)

Open a terminal **in the project folder**, the one that contains this README.

**Mac (Terminal)**

```bash
python3.12 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
cd frontend
pnpm install
```

**Windows (PowerShell or Command Prompt)**

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
cd frontend
pnpm install
```

## 3. Run the project

Open **two** terminal windows, both in the project folder, and keep both open.

**Mac**

Terminal 1, backend:

```bash
cd backend
../.venv/bin/python -m uvicorn api:app --port 8000
```

Terminal 2, frontend:

```bash
cd frontend
pnpm dev
```

**Windows**

Terminal 1, backend:

```powershell
cd backend
..\.venv\Scripts\python.exe -m uvicorn api:app --port 8000
```

Terminal 2, frontend:

```powershell
cd frontend
pnpm dev
```

Then open **http://localhost:3000** in your browser. To stop, press `Ctrl + C` in each window.

The first comment is slow, because the backend downloads a language model once: about
740 MB for English and 1.1 GB for Khmer.

## 4. Test the project

### Test by hand

**Check one comment.** Open **Check one**, paste a comment and press **Analyze**:

| Comment | Expected result |
|---|---|
| My order #402 arrived broken, I need a refund. | Safe, order or refund issue |
| love this song, the singer did so well 😍 | Safe, praise |
| Check out my channel for free followers!!! 🔥🔥 | Spam |
| you are so stupid, nobody wants you here | Toxic |
| Scammer | Scam |
| ឯងជាមនុស្សល្ងង់ មិនគួរនៅទីនេះទេ។ (choose **Khmer and other languages**) | Toxic |

**Try the whole solution.**

1. Open **Demo post** and post these comments:
   - `how much is the white dress? do you have size M?` stays visible.
   - `you are so stupid, nobody wants you here` is hidden.
   - `Check out my channel for free followers!!!` is hidden.
2. Open **Inbox > Demo inbox**. The two hidden comments are waiting for review.
3. Press **Keep hidden** on the insult and **Show it again** on the spam.
4. Open **Needs a reply**, find the question and press **Mark as answered**.
5. Go back to **Demo post**. The spam comment is visible again, and the insult is still hidden.

### Automatic tests

12 browser tests check the main pages, the demo post, the inbox and a fake Facebook. They never touch
a real Facebook Page. You need Google Chrome, and steps 1 and 2 above must be done.

The commands are the same on Mac and Windows. From the project folder:

```bash
cd e2e
pnpm install
pnpm test
```

The end should say `12 passed`. The first run needs both language models. If it times out while
they download, analyze one English and one Khmer comment on the website first, then run it again.
Use `pnpm test:watch` to watch the browser, and `pnpm report` to open the last report.

## If something goes wrong

| Problem | Fix |
|---|---|
| The page says the backend is not running | Start Terminal 1 and try again |
| "Address already in use" on port 8000 | The backend is already running in another window; stop that one first |
| Windows: `py` is not recognized | Install Python 3.12 from python.org again, with the `py` launcher ticked |
| Windows: PowerShell says running scripts is disabled | Use Command Prompt instead |
| `pnpm` is not found | Install pnpm, then open a new terminal window |
| scikit-learn version error | Retrain the models (see below) |

## The pages

| Page | What it does |
|---|---|
| Facebook inbox | Paste the caption of a Facebook post to scan only that post. Review flagged comments, and see who needs a reply. |
| Demo inbox | The same review page for comments on the demo post. Needs no caption and no Facebook account. |
| Demo post | A pretend Facebook post. Comment on it and the AI hides bad comments straight away. They are listed and counted in the Demo inbox. |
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
| `POST /facebook/post`, `POST /facebook/stop` | Chooses the one Facebook post to scan; stops scanning |
| `GET /demo`, `POST /demo` | Reads and adds demo post comments |
| `GET /health` | Shows that the backend is running |

## Retrain the models (optional)

The trained models are already included (made with scikit-learn 1.10). Retraining downloads
about 130 MB of data the first time. Training and scoring take about 5 minutes each. Run from the project folder:

**Mac**

```bash
.venv/bin/python train.py                # trains toxic + spam, writes reports/metrics.json
.venv/bin/python eval_zero_shot.py       # scores intent, compares zero-shot vs trained
cp models/*.joblib backend/models/       # the backend has its own copy of the models
```

**Windows**

```powershell
.\.venv\Scripts\python.exe train.py
.\.venv\Scripts\python.exe eval_zero_shot.py
copy models\*.joblib backend\models\
```

Restart the backend to load the new models.

## Datasets

| Task | Dataset | Why | Size | License |
|---|---|---|---|---|
| Toxic | [Jigsaw Toxic Comment Classification](https://huggingface.co/datasets/thesofakillers/jigsaw-toxic-comment-classification-challenge) (Kaggle 2018) | The standard toxic comment benchmark; real user comments with 6 toxicity labels | 159,571 train, 63,978 test | CC BY-SA 3.0 (Wikipedia text) |
| Spam | [YouTube Spam Collection](https://huggingface.co/datasets/PritRai75/youtube-spam-collection-audited) (Alberto & Lochter, UCI) | Real comment-section spam, the closest public match to Facebook comments | 1,956 comments, 5 videos | CC BY 4.0 |
| Spam | [SMS Spam Collection](https://archive.ics.uci.edu/dataset/228/sms+spam+collection) (Almeida & Hidalgo, UCI) | Adds scam and prize-message spam ("WIN a FREE...") | 5,572 messages | CC BY 4.0 |
| Intent | No training set: zero-shot model | There is no public, licensed dataset of Facebook comments labeled by intent | 60 test comments in `samples/` | written for this project |

YouTube spam uses the audited labels (88 of 1,956 original labels corrected, e.g.
"1 like = 1 prayer" is not spam). Its train and test sets are split **by video**, so
the test score is on comments from videos the model never saw.

## Models

**Trained models (toxic and spam)**: TF-IDF features (word 1-2 grams + character
2-5 grams) into Logistic Regression. Character n-grams let the model read
obfuscated words such as "Fr33 c@sh" that a keyword blocklist misses.
For toxic, each of the 6 labels has its own classifier, and its probability
cut-off is chosen on a validation split to balance precision and recall.

**Zero-shot model (intent and overall type)**: `MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli`
(English) and `MoritzLaurer/mDeBERTa-v3-base-mnli-xnli` (multilingual, for Khmer).
The model checks sentences like "This comment is a complaint."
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
so accuracy would be misleading. The model leans towards catching
harmful comments (high recall) and leaves some false alarms for human review.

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

### Difficult examples (English)

| Input | Expected | Demo verdict |
|---|---|---|
| Win a free iPhone 17 now! Click link to claim. | Spam | Spam ✅ |
| My order #402 arrived broken, I need a refund. | Customer Support | Intent: order or refund issue ✅ |
| That guitar solo was sick, you totally killed it! | Normal | Toxic ❌ (slang looks negative) |
| Earn $500 d@ily working fr0m h0me, DM me. | Spam | Not flagged ❌ |
| Wow, thanks for doing literally nothing all day. | Toxic | Not flagged ❌ (sarcasm) |

The last three are known mistakes. This is why a person still reviews what the AI flags.

## Train intent on your own comments (optional)

If you label your own Facebook comments, save them as
`data/my_intent_comments.csv` with columns `text,intent` (same format as
`samples/intent_test_comments.csv`, a few hundred rows or more), then run
`train.py --task intent` the same way as above. Copy `models/intent.joblib` into
`backend/models/` and restart the backend. The app then uses your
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
demo/                   simulated Facebook post
e2e/                    automatic browser tests
docs/                   how to connect a Facebook Page
app.py                  first version of the demo, made with Gradio
predict.py, models/     the copies used by app.py and train.py
train.py                downloads data, trains toxic + spam (+ your intent data)
eval_zero_shot.py       intent score + trained vs zero-shot comparison
reports/                metrics.json, zero_shot_metrics.json, intent_zero_shot_report.txt
samples/                60 hand-labeled test comments for intent
```

## Limits

- Short accusations such as "Scammer" or "it just the fake" are flagged as toxic by a fixed rule in
  `backend/scoring.py`, because the models miss them. The rule is not part of the test scores.
- The toxic data is Wikipedia talk-page comments, and the spam data is YouTube and SMS.
  They are close to, but not the same as, Facebook comments.
- The trained models are English only. Khmer relies on the multilingual zero-shot
  model, which is less accurate.
- The 60 intent test comments were written for this project, not collected from real posts.
