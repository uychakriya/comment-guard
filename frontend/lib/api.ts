const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type ModelName = "english" | "multilingual";
export type Scores = Record<string, number>;

export type Result = {
  text: string;
  is_toxic: boolean;
  is_accusation: boolean;
  is_spam: boolean;
  has_khmer: boolean;
  top_intent: string | null;
  toxic: Scores;
  spam: number;
  intent: Scores | null;
  general: Scores | null;
};

export type Analysis = {
  cutoffs: { toxic: Scores; spam: number };
  results: Result[];
};

export type Metric = {
  precision: number;
  recall: number;
  f1: number;
  roc_auc: number;
  test_size: number;
};

type Compared = { trained: { f1: number }; zero_shot: { f1: number } };

export type Metrics = {
  trained: {
    toxic: Record<string, Metric | number>;
    spam: { youtube_comments_test: Metric; sms_test: Metric };
  };
  zero_shot: {
    intent_zero_shot: { accuracy: number; macro_f1: number; n: number };
    toxic_balanced_sample: Compared;
    spam_youtube_sample: Compared;
  };
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new Error(
      "The backend is not running. Start it in a second Terminal window, then try again.",
    );
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      typeof body?.detail === "string"
        ? body.detail
        : "The backend rejected this request. Keep each comment under 5,000 characters.",
    );
  }
  return body as T;
}

export function analyze(comments: string[], model: ModelName, useZeroShot = true) {
  return request<Analysis>("/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ comments, model, use_zero_shot: useZeroShot }),
  });
}

export function readCsv(file: File) {
  const form = new FormData();
  form.append("file", file);
  return request<{ comments: string[] }>("/read-csv", { method: "POST", body: form });
}

export type ModeratedComment = {
  id: number;
  source: "facebook" | "demo";
  author: string;
  text: string;
  created_at: string;
  is_toxic: number;
  is_accusation?: boolean; // missing until the backend is restarted
  is_spam: number;
  intent: string | null;
  hidden: number;
  reviewed: number;
  error: string | null;
};
export type Source = ModeratedComment["source"];
export type Group = "review" | "reply" | "fine" | "done";
export type Inbox = {
  comments: (ModeratedComment & { group: Group })[];
  facebook: {
    configured: boolean;
    page: string | null;
    post: ChosenPost | null;
    last_check: string | null;
    error: string | null;
  };
};
export type ChosenPost = {
  id: string;
  caption: string;
  created_at: string | null;
  found: number | null; // null until the first scan is done
  scanned_at: string | null;
};
export type PublicComment = {
  id: number;
  author: string;
  text: string;
  created_at?: string; // missing until the backend is restarted
};

const postJson = <T>(path: string, body: unknown) =>
  request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const getInbox = () => request<Inbox>("/inbox");
export const decide = (id: number, hidden: boolean) =>
  postJson<ModeratedComment>(`/inbox/${id}`, { hidden });
export const choosePost = (caption: string) => postJson<ChosenPost>("/facebook/post", { caption });
export const stopScanning = () => postJson<{ post: null }>("/facebook/stop", {});
export const getDemo = () => request<{ caption: string; comments: PublicComment[] }>("/demo");
export const postDemo = (author: string, text: string) =>
  postJson<ModeratedComment>("/demo", { author, text });

export const getMetrics = () => request<Metrics>("/metrics");

export const errorText = (err: unknown) =>
  err instanceof Error ? err.message : "Something went wrong. Try again.";

export const hasKhmer = (text: string) => /[\u1780-\u17ff]/.test(text);

export function label(name: string) {
  const text = name.replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
}
