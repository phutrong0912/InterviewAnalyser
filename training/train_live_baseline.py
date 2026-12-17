"""Run with python -m training.train_live_baseline. No private data or original artifacts needed.

Illustrative English answers with provisional rubric labels, not expert ratings.
No training answer is its own reference. Do not reuse the historical test metrics.
"""
import json
import sys
from pathlib import Path

from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from app.ml.answer_features import extract_features_from_answer
from app.services.live_practice_questions import EN_QUESTIONS

# Ordered by question id. Incomplete, partial and detailed practice responses.
EXAMPLES = [
    ("I enjoy work.", "I am a backend developer with internship experience.",
     "My current role is backend developer. During my internship I reduced latency by 20 percent. My API experience fits this role."),
    ("We disagreed.", "I listened to my teammate and we discussed the options.",
     "I listened to their concerns about cost, compared two options and proposed a pilot. The result was a cheaper solution and I learned to ask earlier."),
    ("It was late.", "I told the team about the risk and changed priorities.",
     "A supplier missed a deadline. I communicated the risk early, agreed on priorities and shipped the critical work. We added a buffer to prevent recurrence."),
    ("I picked one.", "I asked both stakeholders about goals and discussed trade-offs.",
     "I clarified their goals, compared trade-offs and agreed on the decision criteria. We shipped the safer change first and measured the outcome with error rates."),
    ("Both store things.", "A tuple is immutable and a list can change.",
     "I use a tuple for a fixed sequence like coordinates because it is immutable. A list lets me append or remove items as requirements change."),
    ("Lists are risky.", "A mutable default can retain changes between calls.",
     "Default arguments are evaluated once when the function is defined. A list can retain changes across calls. I use None and create a fresh list inside the function."),
    ("They join tables.", "An inner join returns matching rows from both tables.",
     "An inner join returns only matching rows. A left join also keeps unmatched rows from the left table with NULL in right side columns."),
    ("I sort them.", "I use dense_rank ordered by salary descending.",
     "I use DENSE_RANK in a CTE, partition by department and order by salary descending. Then I filter for ranks one and two to include ties."),
    ("I check links.", "I use a slow pointer and a fast pointer.",
     "Move one pointer one step and the other two steps. If they meet there is a cycle. Reaching the end means no cycle. This uses constant extra space."),
    ("It opens a page.", "The browser uses DNS and connects to the server.",
     "Resolve the domain with DNS, connect to the server, negotiate TLS and validate the certificate. Then send an encrypted HTTP request and render the response."),
]
FEATURES = ["semantic_similarity", "ref_bigram_coverage", "question_term_coverage",
            "question_similarity", "structure_score"]


def train():
    rows, labels = [], []
    for question, examples in zip(EN_QUESTIONS, EXAMPLES, strict=True):
        for answer, label in zip(examples, (20, 55, 90), strict=True):
            values = extract_features_from_answer(answer, question["question"], question["expected_answer"])["features"]
            rows.append([values[k] for k in FEATURES])
            labels.append(label)
    scaler = StandardScaler().fit(rows)
    model = Ridge(alpha=6).fit(scaler.transform(rows), labels)
    weights = model.coef_ / scaler.scale_
    data = dict(model_version="practice-en-1", model_type="Ridge", trained_rows=len(rows),
                feature_names=FEATURES, label_source="Illustrative English answers, provisional labels (20/55/90)",
                split="Training only; no independent validation", weights=weights.tolist(),
                intercept=float(model.intercept_ - weights @ scaler.mean_))
    (ROOT / "backend/app/ml/practice_ridge.json").write_text(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    train()
