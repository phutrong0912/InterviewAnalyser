"""Private CV review. Persist derived signals only, never source documents."""
from pathlib import Path
import re
import subprocess
import sys
from threading import BoundedSemaphore
import unicodedata

from fastapi import HTTPException

_parser_slot = BoundedSemaphore(1)


def extract(data, suffix):
    # Keep decompression and document parser memory separate from Live and Whisper.
    if suffix not in {"pdf", "docx"}:
        raise HTTPException(422, "Use a text PDF or DOCX.")
    if not _parser_slot.acquire(timeout=5):
        raise HTTPException(503, "Another file is being read. Please retry shortly.")
    try:
        result = subprocess.run(
            [sys.executable, "-I", str(Path(__file__).with_name("cv_reader.py")), suffix],
            input=data, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=10, check=True,
        )
        return result.stdout.decode("utf-8")
    except subprocess.SubprocessError:
        raise HTTPException(422, "Use an unlocked text PDF (up to 10 pages) or a valid DOCX. You can also paste text.") from None
    finally:
        _parser_slot.release()


SKILLS = """Python|JavaScript|TypeScript|Java|C++|C#|.NET|Ruby|Scala|Swift|Kotlin|Rust|Golang|PHP|HTML|CSS|React|Angular|Vue|Next.js|Node.js|Express|Spring Boot|FastAPI|Django|Flask|REST API|GraphQL|Tailwind|SQL|PostgreSQL|MySQL|MongoDB|Redis|Kafka|Docker|Kubernetes|Linux|AWS|Azure|GCP|CI/CD|Terraform|Git|GitHub Actions|Microservices|Machine Learning|Deep Learning|PyTorch|TensorFlow|NLP|Pandas|NumPy|Excel|Power BI|Tableau|Data analysis|Figma|UX|UI|SEO|Marketing|Sales|CRM|Accounting|Finance|Customer service|Project management|Agile|Scrum|Testing|Communication|Leadership|Teamwork|Problem solving|English""".split("|")
ALIASES = {
    "PostgreSQL": ["postgres"], "React": ["reactjs", "react.js"], "Vue": ["vue.js"],
    "Node.js": ["nodejs"], "Kubernetes": ["k8s"], "JavaScript": ["js"],
    "AWS": ["amazon web services"], "GCP": ["google cloud"], "REST API": ["restful api", "rest apis"],
    "Machine Learning": ["ml", "học máy"], "Communication": ["giao tiếp"], "English": ["tiếng anh"],
    "Teamwork": ["làm việc nhóm"], "Data analysis": ["phân tích dữ liệu"],
    "Project management": ["quản lý dự án"], "Sales": ["bán hàng"], "Accounting": ["kế toán"],
    "Customer service": ["chăm sóc khách hàng"], "Leadership": ["lãnh đạo"],
}


QUALIFICATIONS = [
    ("Associate", r"associate.s degree|cao đẳng"),
    ("Bachelor", r"bachelor|b\.?sc\b|cử nhân|tốt nghiệp đại học"),
    ("Master", r"master.s degree|master of|m\.?sc\b|mba\b|thạc sĩ"),
    ("Doctorate", r"ph\.?d\b|doctorate|tiến sĩ"),
]
KEYWORDS = [
    "accessibility", "automation", "budgeting", "caching", "cloud computing", "customer retention",
    "data visualization", "distributed systems", "documentation", "forecasting", "inventory",
    "mentoring", "negotiation", "performance tuning", "product design", "quality assurance",
    "reporting", "research", "risk management", "scalability", "stakeholder management",
    "unit tests", "user research", "version control", "đàm phán", "báo cáo", "tự động hóa",
    "nghiên cứu", "quản lý rủi ro", "tối ưu hiệu suất", "lập kế hoạch",
]


def keywords(text):
    return [word for word in KEYWORDS if re.search(r"\b" + word + r"\b", text, re.I)]


def qualification(text, minimum=False):
    degrees = [name for name, pattern in QUALIFICATIONS if re.search(r"\b(?:" + pattern + r")", text, re.I)]
    return degrees[0 if minimum else -1] if degrees else None


def skills(text):
    found = []
    for name in SKILLS:
        for term in [name, *ALIASES.get(name, [])]:
            hit = re.search(r"(?<!\w)(?<!\w\.)" + re.escape(term) + r"(?!\w)", text, re.I)
            if hit:
                found.append((hit.start(), name))
                break
    go = re.search(r"\bGo(?=\s*(?:[,;/|]|$|programming|developer|engineer|language))", text)
    if go:
        found.append((go.start(), "Golang"))
    return list(dict.fromkeys(name for _, name in sorted(found)))


def years(text):
    values = re.findall(r"\b(\d{1,2})\+?\s*(?:years?|yrs?|năm)\b", text, re.I)
    return max((int(n) for n in values if int(n) < 60), default=None)


def review(text):
    text = unicodedata.normalize("NFC", text.strip())
    words = text.split()
    if len(words) < 12 or len(text) > 50000:
        raise HTTPException(422, "Use at least 12 readable words and at most 50,000 characters. Paste text for scanned files.")
    def has(pattern):
        return bool(re.search(pattern, text, re.I))

    tags = skills(text)
    sections = {
        "Experience": has(r"experience|employment|kinh nghiệm|công tác"),
        "Education": has(r"education|university|degree|học vấn|đại học|cao đẳng"),
        "Skills": has(r"skills|technologies|kỹ năng|công nghệ"),
        "Projects": has(r"projects?|portfolio|dự án"),
    }
    email = has(r"[\w.+-]{1,64}@[\w.-]{1,200}\.\w+")
    phone = has(r"(?<!\d)\+?\d[\d .()-]{7,17}\d(?!\d)")
    metrics = has(r"\d[\d,.]*\s*(?:%|users|clients|customers|ms\b|hours|khách hàng|người dùng|giờ)")
    verbs = has(r"\b(built|designed|implemented|managed|led|improved|developed|increased|reduced|created|xây dựng|phát triển|quản lý|thiết kế|triển khai|tăng|giảm)\b")
    repeated = has(r"\b(\w{3,})\s+\1\b")
    typo = has(r"\b(experiance|managment|developement|responsable|teh|recieve)\b")
    dates = has(r"\b(?:19|20)\d{2}\b")
    checks = {
        "ATS readability": [email, phone, sections["Skills"], sections["Experience"], dates],
        "Skills": [len(tags) >= n for n in (1, 2, 3, 5)],
        "Experience & projects": [sections["Experience"], sections["Projects"], metrics, dates],
        "Education": [sections["Education"], has("bachelor|master|diploma|certificate|cử nhân|kỹ sư|chứng chỉ|university|đại học")],
        "Writing": [verbs, not repeated, not typo, metrics],
        "Structure": [150 <= len(words) <= 900, len(text.splitlines()) >= 5, sum(sections.values()) >= 3],
    }
    scores = {k: round(100 * sum(v) / len(v)) for k, v in checks.items()}
    tips = [f"Add a clear {name} heading if applicable." for name, ok in sections.items() if not ok]
    for ok, tip in [
        (email and phone, "Include a readable email and phone number in the main text."),
        (dates, "Add employment dates with four-digit years."),
        (len(tags) >= 3, "Name specific tools you used in each project."),
        (metrics, "Quantify a result with a verified percentage, time saved or number of customers."),
        (verbs, "Start bullets with action verbs such as Led, Built or Improved."),
        (not repeated, "Remove adjacent repeated words."),
        (not typo, "Check common spelling mistakes in the text."),
        (all(checks["Structure"]), "Use short sections and a concise, single-column layout."),
    ]:
        if not ok:
            tips.append(tip)
    skill = tags[0] if tags else "[skill]"
    return dict(score=round(sum(scores.values()) / len(scores)), scores=scores, skills=tags,
                years=years(text), degree=qualification(text), keywords=keywords(text), words=len(words), sections=sections, tips=tips,
                rewrite=f"Used {skill} to [specific action] for [project], improving [metric] by [verified result].")


def compare(analysis, jd):
    jd = unicodedata.normalize("NFC", jd.strip())
    required = skills(jd)
    if not required or len(jd) < 20:
        raise HTTPException(422, "Add a fuller job description with recognizable skills or tools.")
    matched = [s for s in required if s in analysis["skills"]]
    missing = [s for s in required if s not in matched]
    required_years = years(jd)
    actual = analysis["years"]
    coverage = 100 * len(matched) / len(required)
    experience = min(100, round(100 * actual / required_years)) if required_years and actual is not None else None
    degree = qualification(jd, minimum=True)
    levels = [name for name, _ in QUALIFICATIONS]
    degree_match = None
    if degree and analysis.get("degree"):
        degree_match = levels.index(analysis["degree"]) >= levels.index(degree)
    extra = keywords(jd)
    present = set(analysis.get("keywords", []))
    return dict(degree=degree, degree_match=degree_match,
                shared_terms=[term for term in extra if term in present],
                missing_terms=[term for term in extra if term not in present],
                score=round(coverage if experience is None else .8 * coverage + .2 * experience),
                matched=matched, missing=missing, coverage=round(coverage), experience=experience,
                years=required_years, plan=[f"Build a small example using {s} and explain one trade-off."
                                          for s in missing[:4]])


def interview_pool(row, language):
    vi = language == "vi-VN"
    match = row.match or {}
    topics = list(dict.fromkeys(match.get("matched", []) + row.analysis["skills"] + row.analysis.get("keywords", [])))[:6]
    if not topics:
        topics = [name for name, present in row.analysis["sections"].items() if present] or ["CV"]
        if vi:
            names = {"Experience": "kinh nghiệm", "Education": "học vấn", "Skills": "kỹ năng", "Projects": "dự án"}
            topics = [names.get(topic, topic) for topic in topics]
    questions = []

    def add(topic, level, en, vn, answer, reference):
        questions.append(dict(question_id=f"cv-{len(questions)}", category=topic, difficulty=level,
                              question=vn if vi else en, expected_answer=reference if vi else answer,
                              source="cv", language=language))

    for s in topics:
        add(s, "Easy", f"Walk me through your work with {s}. What was your personal contribution?",
            f"Bạn đã làm gì với {s}? Hãy mô tả đóng góp cụ thể của bạn.",
            f"Describe the project, your responsibilities, how you applied {s} and the result.",
            f"Nêu bối cảnh, trách nhiệm cá nhân, cách áp dụng {s} và kết quả.")
        add(s, "Medium", f"Why did you choose {s} over an alternative? What trade-off did you accept?",
            f"Tại sao bạn chọn {s} thay vì một giải pháp khác? Bạn đánh đổi điều gì?",
            f"Compare {s} with an alternative using constraints, costs and evidence.",
            f"So sánh {s} với phương án khác theo giới hạn, chi phí và bằng chứng.")
        add(s, "Hard", f"Describe a difficult failure involving {s}. How did you verify your fix?",
            f"Kể về một sự cố khó khi dùng {s}. Bạn đã kiểm chứng cách khắc phục ra sao?",
            "Explain the symptoms, root cause, corrective action and measurable verification.",
            "Giải thích dấu hiệu, nguyên nhân, hành động khắc phục và số liệu kiểm chứng.")
    for s in match.get("missing", [])[:4]:
        add(s, "Medium", f"The role mentions {s}. How would you get up to speed and show progress?",
            f"Vị trí yêu cầu {s}. Bạn sẽ học và chứng minh tiến bộ như thế nào?",
            f"Connect transferable skills to {s}, a practice task, a timeline and a test of success.",
            f"Liên hệ kỹ năng hiện có với {s}, nêu bài tập, thời hạn và tiêu chí thành công.")
    if not row.analysis["skills"]:
        for q in questions:
            if q["category"] in topics:
                focus = q["category"]
                q["question"] = ({
                    "Easy": f"Looking at {focus} on your CV, what prepared you for this role?",
                    "Medium": f"Which example from {focus} best demonstrates a skill this role needs?",
                    "Hard": f"What gap in {focus} did you have to overcome, and what changed?",
                } if not vi else {
                    "Easy": f"Từ phần {focus} trong CV, điều gì đã giúp bạn chuẩn bị cho vị trí này?",
                    "Medium": f"Ví dụ nào trong phần {focus} thể hiện rõ kỹ năng mà vị trí yêu cầu?",
                    "Hard": f"Bạn đã khắc phục hạn chế nào liên quan đến {focus} và kết quả ra sao?",
                })[q["difficulty"]]
                q["expected_answer"] = ("Nêu ví dụ, cách hành động, kết quả và mối liên hệ với vị trí."
                                        if vi else "Give an example, your action, the result and how it relates to the role.")
    return questions


def follow_up(session, key, answer):
    snapshot = session.question_snapshot or {}
    if snapshot.get(key, {}).get("source") != "cv":
        return None
    idx = session.question_ids.index(key) + 1
    if idx >= len(session.question_ids) or idx % 2 == 0:
        return None
    next_id = session.question_ids[idx]
    if any(r["question_id"] == next_id for r in session.results):
        return None
    row = dict(snapshot[next_id])
    vi = row["language"] == "vi-VN"
    terms = skills(answer[:5000])
    topic = row["category"]
    if terms:
        en = f"You mentioned {terms[0]}. What lesson from using it would you apply to {topic}, and how would you test the outcome?"
        vn = f"Bạn vừa nhắc tới {terms[0]}. Bạn sẽ áp dụng bài học nào từ đó cho {topic} và kiểm chứng kết quả ra sao?"
        ref = f"Describe your decision with {terms[0]}, how it transfers to {topic}, and a test with measurable results."
        ref_vi = f"Nêu quyết định khi dùng {terms[0]}, cách áp dụng cho {topic} và phép thử có kết quả đo được."
    elif re.search(r"\d", answer):
        en = f"You cited a number. How did you measure it and which metric would you use for {topic}?"
        vn = f"Bạn vừa nêu một con số. Bạn đo nó ra sao và sẽ chọn chỉ số nào cho {topic}?"
        ref = "Explain the baseline, measurement method, comparison period and potential confounders."
        ref_vi = "Nêu mốc ban đầu, phương pháp đo, khoảng thời gian so sánh và các yếu tố gây nhiễu."
    else:
        en = f"Give a specific example from that experience. How would you apply it to {topic}?"
        vn = f"Hãy nêu ví dụ cụ thể từ trải nghiệm vừa rồi. Bạn sẽ áp dụng nó vào {topic} như thế nào?"
        ref = "Describe the situation, personal responsibility, action, result and transferable lesson."
        ref_vi = "Mô tả bối cảnh, trách nhiệm cá nhân, hành động, kết quả và bài học có thể áp dụng."
    row["question"] = vn if vi else en
    row["expected_answer"] = ref_vi if vi else ref
    session.question_snapshot = {**snapshot, next_id: row}
    return {"question_id": next_id, "question": row["question"]}
