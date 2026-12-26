"""Demo: paste a Facebook comment (or a whole comment section) and see
toxic, spam and intent predictions.

    python app.py      # then open http://127.0.0.1:7860
"""

import tempfile

import gradio as gr
import pandas as pd

import predict

MODEL_CHOICES = list(predict.ZERO_SHOT_MODELS)

EXAMPLES = [
    # slide 6 (English stress test)
    "Win a free iPhone 17 now! Click link to claim.",
    "My order #402 arrived broken, I need a refund.",
    "That guitar solo was sick, you totally killed it!",
    "Earn $500 d@ily working fr0m h0me, DM me.",
    "Wow, thanks for doing literally nothing all day.",
    # typical comment-section posts
    "how much is this? does it ship to Cambodia?",
    "Check out my channel for free followers!!! 🔥🔥",
    "you are so stupid, nobody wants you here",
    "love this song, the singer did so well 😍",
    # slide 7 (Khmer stress test) -- pick the multilingual model for these
    "ឈ្នះ iPhone ឥតគិតថ្លៃ! ចុចលីងនេះឥឡូវ។",
    "ខ្ញុំបានកុម្ម៉ង់ទំនិញ តែទំនិញខូច។ ខ្ញុំចង់បានលុយសងវិញ។",
    "បទនេះពិរោះណាស់ អ្នកចម្រៀងច្រៀងបានល្អ។",
    "ឯងជាមនុស្សល្ងង់ មិនគួរនៅទីនេះទេ។",
    "Free money, click this link now, inbox me បង។",
]


def has_khmer(text):
    return any("\u1780" <= ch <= "\u17ff" for ch in text)


def verdict(text, tox, tox_flag, spam, intent, slide):
    flags = []
    if tox_flag:
        flags.append(f"TOXIC ({max(tox, key=tox.get).replace('_', ' ')})")
    if spam >= 0.5:
        flags.append("SPAM")
    if has_khmer(text):
        # the trained models read English only, so for Khmer use the zero-shot labels
        top = max(slide, key=slide.get)
        if top in ("Toxic", "Spam") and top.upper() not in " ".join(flags):
            flags.append(f"{top.upper()} (zero-shot)")
    top_intent = max(intent, key=intent.get)
    if flags:
        return f"🚩 Flag for review: {', '.join(flags)}. Intent: {top_intent}."
    return f"✅ Looks OK. Intent: {top_intent}."


def analyze_one(text, model_name):
    text = (text or "").strip()
    if not text:
        return "Type a comment first.", None, None, None, None
    tox = predict.toxic_scores([text])[0]
    tox_flag = predict.is_toxic(tox)
    spam = predict.spam_scores([text])[0]
    intent = predict.intent_scores([text], model_name)[0]
    slide = predict.slide_zero_shot([text], model_name)[0]
    return (
        verdict(text, tox, tox_flag, spam, intent, slide),
        {k.replace("_", " "): v for k, v in tox.items()},
        {"spam": spam, "not spam": 1 - spam},
        intent,
        slide,
    )


def read_comments(pasted, upload):
    if upload is not None:
        path = upload if isinstance(upload, str) else upload.name
        df = pd.read_csv(path)
        col = next((c for c in df.columns if c.lower() in ("text", "comment", "message", "content")), df.columns[0])
        return [str(t) for t in df[col].dropna()]
    return [line.strip() for line in (pasted or "").splitlines() if line.strip()]


def analyze_many(pasted, upload, model_name, use_zero_shot):
    comments = read_comments(pasted, upload)
    if not comments:
        return pd.DataFrame(), None, "Paste comments (one per line) or upload a CSV."
    tox = predict.toxic_scores(comments)
    spam = predict.spam_scores(comments)
    intents = predict.intent_scores(comments, model_name) if use_zero_shot else [None] * len(comments)
    rows = []
    for c, t, s, i in zip(comments, tox, spam, intents):
        flag = predict.is_toxic(t)
        rows.append(
            {
                "comment": c,
                "toxic": "yes" if flag else "",
                "toxic score": round(max(t.values()), 3),
                "toxic type": max(t, key=t.get).replace("_", " ") if flag else "",
                "spam": "yes" if s >= 0.5 else "",
                "spam score": round(s, 3),
                "intent": max(i, key=i.get) if i else "",
                "intent score": round(max(i.values()), 3) if i else None,
            }
        )
    df = pd.DataFrame(rows)
    out = tempfile.NamedTemporaryFile(delete=False, suffix=".csv", prefix="comments_scored_")
    df.to_csv(out.name, index=False)
    summary = (
        f"{len(df)} comments: {(df['toxic'] == 'yes').sum()} toxic, "
        f"{(df['spam'] == 'yes').sum()} spam."
    )
    if use_zero_shot:
        summary += " Intents: " + ", ".join(f"{k} {v}" for k, v in df["intent"].value_counts().items()) + "."
    return df, out.name, summary


with gr.Blocks(title="Toxic, Spam and Intent Detection") as demo:
    gr.Markdown(
        "# Toxic Comment, Spam and Intent Detection\n"
        "For Facebook post comments. "
        "**Toxic** and **spam** come from models trained on Jigsaw (Wikipedia comments) and "
        "YouTube + SMS spam data. **Intent** and the **slide 5 labels** come from a zero-shot "
        "Transformer (no retraining). Trained models read English only; for Khmer, trust the "
        "multilingual zero-shot results."
    )
    model_name = gr.Radio(MODEL_CHOICES, value=MODEL_CHOICES[0], label="Zero-shot model (slide 5)")

    with gr.Tab("One comment"):
        text = gr.Textbox(label="Comment", lines=3, placeholder="Paste a Facebook comment")
        btn = gr.Button("Analyze", variant="primary")
        result = gr.Markdown()
        with gr.Row():
            tox_out = gr.Label(label="Toxic (trained, Jigsaw)", num_top_classes=6)
            spam_out = gr.Label(label="Spam (trained, YouTube + SMS)")
        with gr.Row():
            intent_out = gr.Label(label="Intent (zero-shot)", num_top_classes=6)
            slide_out = gr.Label(label="Slide 5 labels (zero-shot)", num_top_classes=4)
        gr.Examples(EXAMPLES, inputs=text)
        outs = [result, tox_out, spam_out, intent_out, slide_out]
        btn.click(analyze_one, [text, model_name], outs)
        text.submit(analyze_one, [text, model_name], outs)

    with gr.Tab("Comment section"):
        gr.Markdown(
            "Paste a whole comment section (one comment per line), or upload a CSV with a "
            "`text` or `comment` column, such as an export of your Facebook comments."
        )
        with gr.Row():
            pasted = gr.Textbox(label="Comments, one per line", lines=10)
            upload = gr.File(label="or upload CSV", file_types=[".csv"])
        use_zs = gr.Checkbox(value=True, label="Also detect intent (slower: about 0.5 s per comment on a laptop CPU)")
        btn2 = gr.Button("Analyze all", variant="primary")
        summary = gr.Markdown()
        table = gr.Dataframe(wrap=True)
        download = gr.File(label="Download results")
        btn2.click(analyze_many, [pasted, upload, model_name, use_zs], [table, download, summary])


if __name__ == "__main__":
    demo.launch()
