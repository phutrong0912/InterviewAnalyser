"""Tests for calibrated interview scoring spread and ML feature parity."""
from app.services.scoring_service import (
    compute_clarity_score,
    compute_fluency_score,
    compute_overall_score,
    compute_vocabulary_score,
    generate_overall_assessment,
)
from app.ml.answer_features import extract_features_from_answer


def test_calibrated_scoring_ranks_high_medium_low():
    high_speech = {
        "filler_words": {"rate_per_minute": 0.0, "score": 100},
        "pauses": {"long_pauses": 0, "average_pause_duration": 0.5, "score": 95},
        "total_words": 175,
    }
    high_content = {
        "fluency_score": 88, "clarity_score": 92,
        "vocabulary_diversity": 0.78, "repetition_rate": 0.05, "keywords": ["k"] * 10,
    }

    med_speech = {
        "filler_words": {"rate_per_minute": 8.0, "score": 68},
        "pauses": {"long_pauses": 0, "average_pause_duration": 0.6, "score": 85},
        "total_words": 135,
    }
    med_content = {
        "fluency_score": 82, "clarity_score": 88,
        "vocabulary_diversity": 0.70, "repetition_rate": 0.08, "keywords": ["k"] * 5,
    }

    low_speech = {
        "filler_words": {"rate_per_minute": 11.0, "score": 45},
        "pauses": {"long_pauses": 3, "average_pause_duration": 2.0, "score": 45},
        "total_words": 71,
    }
    low_content = {
        "fluency_score": 78, "clarity_score": 85,
        "vocabulary_diversity": 0.72, "repetition_rate": 0.14, "keywords": ["k"] * 2,
    }

    def score_profile(sp, ct, aq, pace, rel, prof):
        fl = compute_fluency_score(sp, ct)
        cl = compute_clarity_score(ct, sp)
        vc = compute_vocabulary_score(ct, sp)
        ov = compute_overall_score({
            "communication_score": round((cl + fl) / 2, 1),
            "answer_quality_score": aq,
            "clarity_score": cl,
            "fluency_score": fl,
            "speaking_pace_score": pace,
            "confidence_score": fl,
            "relevance_score": rel,
            "vocabulary_score": vc,
            "professionalism_score": prof,
            "nonverbal_score": 70,
        })
        return ov, fl, cl, vc

    hi_ov, hi_fl, hi_cl, hi_vc = score_profile(high_speech, high_content, 85, 95, 84, 80)
    md_ov, md_fl, md_cl, md_vc = score_profile(med_speech, med_content, 66, 85, 62, 72)
    lo_ov, lo_fl, lo_cl, lo_vc = score_profile(low_speech, low_content, 52, 70, 50, 55)

    assert hi_ov > md_ov + 10
    assert md_ov > lo_ov + 10
    assert hi_fl > md_fl > lo_fl
    assert hi_cl > md_cl > lo_cl
    assert hi_vc > md_vc > lo_vc


def test_overall_assessment_uses_overall_score():
    text = generate_overall_assessment({"overall_score": 62.0, "communication_score": 95.0})
    assert "Fair interview performance" in text
    assert "Excellent" not in text


def test_ml_answer_feature_parity():
    result = extract_features_from_answer(
        question="What is the difference between INNER JOIN and LEFT JOIN?",
        answer="INNER JOIN returns only matching rows from both tables, while LEFT JOIN keeps all rows from the left table with NULLs when no match exists.",
        reference="INNER JOIN returns rows that match in both tables. LEFT JOIN returns all rows from the left table and matched rows from the right table, filling NULL when unmatched.",
    )
    assert isinstance(result, dict) and "features" in result and "meta" in result
    feats = result["features"]
    assert isinstance(feats, dict) and len(feats) >= 5
    for val in feats.values():
        assert isinstance(val, (int, float))


def test_to_native_converts_numpy_scalars_for_postgres():
    import numpy as np
    from app.routes.interviews import _to_native

    payload = {
        "avg_pause_duration": np.float64(0.38),
        "total_words": np.int64(33),
        "ok": np.bool_(True),
        "nested": [{"x": np.float32(1.5)}],
    }
    clean = _to_native(payload)
    assert type(clean["avg_pause_duration"]) is float
    assert type(clean["total_words"]) is int
    assert type(clean["ok"]) is bool
    assert type(clean["nested"][0]["x"]) is float
