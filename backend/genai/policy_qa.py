"""Policy helper: answers questions from the policy files in ml/policy_docs.

No AI model writes the answer. The helper finds the policy section that best
matches the question (BM25 search) and returns its own sentences word for word,
with the file, the document ID and the section number. If nothing matches well
enough, it says the question is not covered instead of guessing.
"""

from __future__ import annotations

import math

import snowballstemmer
import os
import re
from dataclasses import dataclass, field
from functools import lru_cache

DOCS_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "ml", "policy_docs")

# Below this score the question is treated as "not covered by the policies".
MIN_SCORE = 2.6
NOT_COVERED = "The company's policy files don't cover this question. Please ask your HR partner."

STOPWORDS = set(
    """a an the and or of to in on for at by with from is are was were be been am do does did i me my we our you your
    it its this that these those what which who whom when where how why can could should would will shall may might must
    there their them they he she his her as if than then so not no any all each per get got have has had about into
    over under up out off also only just policy company acme corp employee employees during while""".split()
)

# Everyday words people use, mapped to the words the policy files use.
SYNONYMS = {
    "pto": "annual leave", "vacation": "annual leave", "holiday": "annual leave", "holidays": "annual leave",
    "sick": "sick leave", "ill": "sick leave", "illness": "sick leave", "doctor": "medical certificate",
    "wfh": "remote work hybrid", "home": "remote home", "remote": "remote hybrid", "office": "office in-office",
    "baby": "maternity paternity", "pregnant": "maternity", "father": "paternity", "mother": "maternity",
    "hotel": "hotel lodging accommodation", "food": "meals per diem", "meal": "meals per diem",
    "flight": "air travel flight", "fly": "air travel flight", "train": "rail travel",
    "course": "learning development l&d budget course", "training": "learning development l&d",
    "certification": "certifications", "internet": "connectivity internet", "laptop": "hardware equipment",
    "bonus": "retention bonus", "quit": "resigns leaves voluntarily", "resign": "resigns leaves voluntarily", "salary": "salary base",
    "promotion": "promotion promoted", "promoted": "promotion", "transfer": "internal transfers mobility",
    "harassment": "harassment discrimination", "bully": "bullying harassment", "complaint": "grievance escalation",
    "moonlighting": "outside employment moonlighting", "side": "outside employment", "freelance": "consulting outside employment",
    "dad": "paternity", "mom": "maternity", "kid": "child birth", "child": "child birth", "born": "birth",
    "report": "escalation grievance", "misconduct": "misconduct escalation", "fraud": "fraud whistleblower",
    "wifi": "wi-fi network vpn", "disconnect": "right disconnect", "pip": "performance improvement plan pip",
    "claim": "reimbursement claim", "refund": "reimbursement", "reimburse": "reimbursement",
    "money": "reimbursement allowance stipend", "stipend": "stipend allowance", "allowance": "allowance stipend",
    "chair": "equipment ergonomic", "desk": "equipment ergonomic", "monitor": "equipment monitor",
    "furniture": "equipment ergonomic", "keyboard": "equipment peripherals",
    # everyday words -> policy words
    "trip": "travel", "travelling": "travel", "traveling": "travel", "spend": "up to", "limit": "up to cap",
    "boss": "manager", "approve": "approval approved", "approves": "approval approved", "approved": "approval approved",
    "sign": "approval sign-off", "fast": "within days", "quickly": "within days", "soon": "within days",
    "early": "advance prior notice", "advance": "advance notice prior", "before": "prior advance",
    "apply": "request submitted", "receipt": "receipts invoices", "receipts": "invoices receipts", "bill": "costs invoices",
    "deadline": "within days submitted", "late": "after days denied", "online": "availability core hours",
    "job": "employment role", "move": "transfer internal mobility", "moving": "transfer internal mobility",
    "switch": "transfer internal mobility", "stop": "block", "prevent": "block", "yearly": "annual calendar year",
    "lunch": "lunch team-building", "dinner": "dinner meals", "breakfast": "breakfast meals", "outing": "outings team-building",
    "award": "awards recognition", "reward": "awards recognition", "unused": "carry forward", "leftover": "carry forward",
    "rollover": "carry forward", "newborn": "birth", "manager": "manager",
    "buy": "purchase", "buying": "purchase", "bought": "purchase", "earn": "accrues", "earned": "accrues",
    "email": "communications", "emails": "communications", "messages": "communications", "calls": "communications",
    "slack": "communications", "night": "outside workday", "evening": "outside workday", "weekend": "outside workday",
    "airport": "public", "cafe": "public", "coffee": "public", "station": "public", "mall": "public",
    "wife": "paternity", "husband": "maternity", "proof": "certificate documentation",
    "paperwork": "certificate documentation", "document": "certificate documentation",
}

# Whole phrases first, so "work from home" means the hybrid rules and not any "home".
PHRASES = {
    "work from home": "hybrid remote remotely", "working from home": "hybrid remote remotely",
    "home office": "home office equipment reimbursement", "pay back": "repaid clawback",
    "second job": "outside dual employment moonlighting", "side job": "outside dual employment moonlighting",
    "another team": "internal transfer teams", "other team": "internal transfer teams",
    "doctor's note": "medical certificate", "time off": "leave", "day off": "leave", "days off": "leave",
    "paid leave": "annual leave", "each year": "per calendar year", "per year": "per calendar year",
    "need to show": "certificate documentation required", "have to show": "certificate documentation required",
    "roll over": "carry forward", "same day": "advance notice", "last minute": "advance notice",
    "my wife": "paternity father", "my partner": "paternity maternity", "my husband": "maternity mother",
    "i am pregnant": "maternity", "i'm pregnant": "maternity",
}

# Question words that say nothing about the topic. They never count against coverage.
NEUTRAL = set("""spend take give need much many long fast early late stop get make want know tell new still same use own
    allowed allow able possible okay ok rule rules days day week weeks month months year years time money happen happens
    pay paid work working job someone anyone person people things thing first last next way kind type lot
    some another every answer reply respond""".split())


_STEMMER = snowballstemmer.stemmer("english")


def _stem(w: str) -> str:
    """Snowball (Porter 2) stem, so "reimbursed" and "reimbursement" match."""
    return _STEMMER.stemWord(w)


def _tokens(text: str, expand: bool = False) -> list[str]:
    text = text.lower()
    if expand:
        for phrase, words in PHRASES.items():
            text = text.replace(phrase, f"{phrase} {words}")
    words = re.findall(r"[a-z0-9&]+(?:-[a-z0-9]+)*", text)
    out: list[str] = []
    for w in words:
        if expand and w in SYNONYMS:
            out.extend(_tokens(SYNONYMS[w]))
        if w not in STOPWORDS and len(w) > 1:
            out.append(_stem(w))
            if "-" in w:  # "team-building" also counts as "team" and "building"
                out.extend(_stem(p) for p in w.split("-") if p not in STOPWORDS and len(p) > 1)
    return out


NEUTRAL_WEIGHT = 0.3
SYNONYM_WEIGHT = 0.5  # a word the person typed counts twice as much as a word we added for it


def query_terms(question: str) -> dict[str, float]:
    """Search words with weights: typed words 1.0, words from a matched phrase 1.0, single-word synonyms 0.5."""
    text = question.lower()
    terms: dict[str, float] = {}
    for phrase, words in PHRASES.items():
        if phrase in text:
            for t in _tokens(words):
                terms[t] = 1.0
    for w in re.findall(r"[a-z0-9&]+(?:-[a-z0-9]+)*", text):
        for t in _tokens(w):
            # filler words ("use", "take", "days") barely count when ranking
            terms[t] = max(terms.get(t, 0), NEUTRAL_WEIGHT if w in NEUTRAL else 1.0)
        if w in SYNONYMS:
            for t in _tokens(SYNONYMS[w]):
                terms[t] = max(terms.get(t, 0), SYNONYM_WEIGHT)
    return terms


@dataclass
class Section:
    file: str
    doc_id: str
    doc_title: str
    number: str
    title: str
    lines: list[str] = field(default_factory=list)
    part: str = ""

    @property
    def text(self) -> str:
        return "\n".join(self.lines)


def _doc_id(raw: list[str], fallback: str) -> str:
    for l in raw[:12]:
        m = re.match(r"^\s*(?:Document ID|Policy Code|Policy ID|Doc(?:ument)? No\.?)\s*:\s*(\S.*)$", l, re.I)
        if m:
            return m.group(1).strip()
    return fallback


def _parse_text(name: str, text: str) -> list[Section]:
    """Reads a policy written like the built-in ones: "1.1 Title" headings and "-" bullet lines."""
    raw = text.splitlines()
    doc_id = _doc_id(raw, name)
    doc_title = next((l.strip() for l in raw[1:4] if l.strip() and not l.startswith("=")), name)
    sections: list[Section] = []
    part = ""
    for line in raw:
        m = re.match(r"^(\d+\.\d+)\s+(.+)$", line.strip())
        if m:
            sections.append(Section(name, doc_id, doc_title.title(), m.group(1), m.group(2).strip(), part=part))
        elif line.startswith("SECTION"):
            part = line.split(":", 1)[-1].strip().title()  # context for search, not quoted
        elif re.fullmatch(r"[-=_\s]*", line):
            continue
        elif sections and line.strip().startswith(("-", "*")):
            sections[-1].lines.append(line.rstrip())
    return [s for s in sections if s.lines]


def _parse(path: str) -> list[Section]:
    return _parse_text(os.path.basename(path), open(path, encoding="utf-8").read())


HEADING = re.compile(r"^\s*(?:#{1,4}\s+(?P<md>.+)|(?P<num>\d+(?:\.\d+){0,2})[.)]?\s+(?P<title>[A-Z].{2,90}))\s*$")


def parse_uploaded(name: str, text: str) -> list[Section]:
    """Reads a policy file someone uploaded, in whatever plain layout it has.

    Headings can be numbered ("2.1 Sick leave", "3. Travel") or Markdown ("## Travel").
    Each sentence under a heading becomes one quotable line, so answers quote the file word for word.
    """
    text = text.replace("\r\n", "\n")
    strict = _parse_text(name, text)
    if len(strict) >= 2:
        return strict
    raw = text.splitlines()
    doc_id = _doc_id(raw, os.path.splitext(name)[0])
    id_line = re.compile(r"^\s*(?:Document ID|Policy Code|Policy ID|Doc(?:ument)? No\.?|Effective Date|Version|Owner)\s*:", re.I)
    doc_title = next((l.strip(" #=") for l in raw if l.strip(" #=-") and not id_line.match(l)), name)
    title_done = False
    kept = []
    for l in raw:
        if id_line.match(l):
            continue
        if not title_done and l.strip(" #=-"):
            title_done = True
            if l.strip(" #=") == doc_title:
                continue
        kept.append(l)
    raw = kept
    sections: list[Section] = []
    auto = 0
    para: list[str] = []

    def flush():
        if not para:
            return
        if not sections:
            sections.append(Section(name, doc_id, doc_title.title(), "0.1", "General"))
        joined = " ".join(para)
        for sent in re.split(r"(?<=[.!?])\s+(?=[A-Z0-9(\"])", joined):
            if len(sent.strip()) > 3:
                sections[-1].lines.append(sent.strip())
        para.clear()

    for line in raw:
        stripped = line.strip()
        if not stripped or re.fullmatch(r"[-=_*\s]+", stripped):
            flush()
            continue
        m = HEADING.match(line)
        if m and len(stripped) < 100 and not stripped.endswith((".", ",", ";")):
            flush()
            auto += 1
            number = m.group("num") or f"{auto}"
            if "." not in number:
                number = f"{number}.0"
            title = (m.group("md") or m.group("title")).strip()
            sections.append(Section(name, doc_id, doc_title.title(), number, title))
        elif stripped.startswith(("-", "*", "•")):
            flush()
            if not sections:
                sections.append(Section(name, doc_id, doc_title.title(), "0.1", "General"))
            sections[-1].lines.append(stripped.lstrip("-*• ").strip())
        else:
            para.append(stripped)
    flush()
    return [s for s in sections if s.lines]


class PolicyIndex:
    def __init__(self, docs_dir: str = DOCS_DIR, extra: list[Section] | None = None):
        self.sections: list[Section] = []
        for f in sorted(os.listdir(docs_dir)):
            if f.endswith(".txt"):
                self.sections.extend(_parse(os.path.join(docs_dir, f)))
        self.sections.extend(extra or [])
        self.vectors = None  # meaning vectors, made on first use
        # The title counts three times, because it says what the section is about.
        self.docs = [_tokens(" ".join([s.title] * 3 + [s.doc_title, s.part] + s.lines)) for s in self.sections]
        n = len(self.docs)
        self.avg = sum(map(len, self.docs)) / max(n, 1)
        df: dict[str, int] = {}
        for d in self.docs:
            for t in set(d):
                df[t] = df.get(t, 0) + 1
        self.idf = {t: math.log(1 + (n - c + 0.5) / (c + 0.5)) for t, c in df.items()}

    def _bm25(self, q: dict[str, float], d: list[str], k1: float = 1.4, b: float = 0.6) -> float:
        score = 0.0
        for t, weight in q.items():
            f = d.count(t)
            if f:
                score += weight * self.idf.get(t, 0) * f * (k1 + 1) / (f + k1 * (1 - b + b * len(d) / self.avg))
        return score

    def search(self, question: str, k: int = 3) -> list[tuple[float, Section]]:
        q = query_terms(question)
        ranked = sorted(((self._bm25(q, d), s) for d, s in zip(self.docs, self.sections)), key=lambda x: -x[0])
        return ranked[:k]


def _best_lines(question: str, section: Section, limit: int = 3) -> list[str]:
    """Keeps the lines of the section that share the most words with the question."""
    q = set(_tokens(question, expand=True))
    scored = []
    for i, line in enumerate(section.lines):
        overlap = len(q & set(_tokens(line)))
        scored.append((overlap, i, line))
    top = max(o for o, _, _ in scored)
    if top == 0:
        return section.lines[:limit]
    keep: list[int] = []
    for o, i, _ in scored:
        if o == top or (o > 0 and o >= top - 1 and len(keep) < limit):
            keep.append(i)
    # A sub-point ("*") needs the line above it to make sense.
    for i in list(keep):
        if section.lines[i].lstrip().startswith("*"):
            j = i
            while j > 0 and section.lines[j].lstrip().startswith("*"):
                j -= 1
            if j not in keep:
                keep.append(j)
    keep = sorted(set(keep))[: limit + 2]
    return [section.lines[i] for i in keep]


def _clean(line: str) -> str:
    return re.sub(r"^\s*[-*]\s*", "", line).strip()


def _covers(question: str, section: Section, score: float) -> bool:
    """False when the question is mostly about something the section never mentions.

    Example: "Can I bring my dog to the office?" shares "office" with the hybrid
    work rules, but "dog" and "bring" appear nowhere in them.
    """
    vocab = set(_tokens(" ".join([section.title, section.doc_title, section.part] + section.lines)))
    words = [w for w in re.findall(r"[a-z0-9&]+(?:-[a-z0-9]+)*", question.lower())
             if w not in STOPWORDS and w not in NEUTRAL and len(w) > 1 and not w.isdigit()]
    found = missing = 0
    q = question.lower()
    for phrase, extra in PHRASES.items():
        if phrase in q and set(_tokens(extra)) & vocab:
            found += 1
            words = [w for w in words if w not in phrase.split()]
    for w in words:
        forms = {_stem(w)} | set(_tokens(SYNONYMS.get(w, "")))
        if forms & vocab:
            found += 1
        elif _stem(w) not in get_index().idf:
            missing += 1  # the word is in no policy file at all
    return not (missing > found or (missing >= 1 and score < 2 * MIN_SCORE - 1))


_INDEX: PolicyIndex | None = None
_EXTRA: list[Section] = []


def get_index() -> PolicyIndex:
    """The search index, built once and rebuilt only when uploaded policies change."""
    global _INDEX
    if _INDEX is None:
        _INDEX = PolicyIndex(extra=_EXTRA)
    return _INDEX


def set_uploaded_documents(docs: list[tuple[str, str]]) -> None:
    """docs: (file name, full text) for every uploaded policy."""
    global _INDEX, _EXTRA
    _EXTRA = [s for name, text in docs for s in parse_uploaded(name, text)]
    _INDEX = None


def built_in_documents() -> list[dict]:
    out = []
    for f in sorted(os.listdir(DOCS_DIR)):
        if f.endswith(".txt"):
            secs = _parse(os.path.join(DOCS_DIR, f))
            out.append({"filename": f, "title": secs[0].doc_title if secs else f, "doc_id": secs[0].doc_id if secs else f,
                        "sections": len(secs), "builtIn": True})
    return out


SEM_AGREE = 0.6  # meaning score needed before an agreement can overrule the keyword check


def _cite(s: Section) -> dict:
    return {"section": f"{s.number} {s.title}", "source": s.file, "policyCode": f"{s.doc_id} (Section {s.number})"}


def _meaning_top(question: str) -> tuple[int, float] | None:
    """Index and score of the section closest in meaning, or None when the model is off."""
    from backend.genai import semantic

    idx = get_index()
    if idx.vectors is None and semantic.available():
        idx.vectors = semantic.embed_passages(
            [f"{s.doc_title}. {s.part}. {s.title}. " + " ".join(_clean(l) for l in s.lines) for s in idx.sections])
    q = semantic.embed_query(question) if idx.vectors is not None else None
    if q is None:
        return None
    sims = idx.vectors @ q
    i = int(sims.argmax())
    return i, float(sims[i])


def answer_policy_question(question: str) -> dict:
    """Finds the policy section that answers the question and quotes it word for word.

    Two independent checks decide if the files cover the question: keyword search
    (BM25 with synonyms) and a local meaning model. Keywords pick the section. If
    the keyword check doubts the question but both methods pick the same section,
    it is answered with medium confidence. Otherwise it is refused, with the
    closest sections listed so the person can still read them.
    """
    question = (question or "").strip()
    if not question:
        raise ValueError("Please type a question.")
    idx = get_index()
    hits = idx.search(question)
    score, best = hits[0]
    covered = score >= MIN_SCORE and _covers(question, best, score)
    method = "keywords"
    if not covered and score >= MIN_SCORE / 2:
        top = _meaning_top(question)
        if top and idx.sections[top[0]] is best and top[1] >= SEM_AGREE:
            covered, method = True, "keywords + meaning agree"
    if not covered:
        return {
            "answer": NOT_COVERED,
            "source": "Not covered by policy", "policyCode": None, "section": None, "quote": [],
            "confidence": "none", "score": round(score, 2), "related": [],
            "closest": [_cite(s) for sc, s in hits[:2] if sc >= MIN_SCORE],
            "method": method,
        }
    lines = _best_lines(question, best)
    return {
        "answer": " ".join(_clean(l) for l in lines),
        "source": best.file,
        "policyCode": f"{best.doc_id} (Section {best.number})",
        "section": f"{best.number} {best.title}",
        "quote": [_clean(l) for l in best.lines],
        "confidence": "high" if score >= 2 * MIN_SCORE and method == "keywords" else "medium",
        "score": round(score, 2),
        "related": [_cite(s) for sc, s in hits[1:] if sc >= MIN_SCORE],
        "closest": [],
        "method": method,
        "docTitle": best.doc_title,
    }
