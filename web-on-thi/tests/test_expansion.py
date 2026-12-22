"""
Automated verification suite for the MTCN Quiz Expansion (Đáp án.docx + 80 câu gốc).
Run: python web-on-thi/tests/test_expansion.py
"""
import json
import os
import re
import sys
import unittest
from collections import Counter

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WEB_DIR = os.path.join(ROOT, "web-on-thi")
QUESTIONS_JS = os.path.join(WEB_DIR, "js", "questions.js")
STORAGE_JS = os.path.join(WEB_DIR, "js", "storage.js")
ENGINE_JS = os.path.join(WEB_DIR, "js", "quiz-engine.js")
APP_JS = os.path.join(WEB_DIR, "js", "app.js")
INDEX_HTML = os.path.join(WEB_DIR, "index.html")
STYLES_CSS = os.path.join(WEB_DIR, "css", "styles.css")

VALID_TYPES = {"original", "detail", "negative", "scenario", "compare_order"}
REQUIRED_KEYS = {
    "id",
    "sourceId",
    "origin",
    "questionType",
    "chapter",
    "question",
    "options",
    "correctIndex",
    "explanation",
    "source",
    "updateNote",
}
BAD_VNI_RE = re.compile(
    r"([a-zA-Z](?:ö|ñ|ø|û|ï)|mơi trường|\bcĩ\b|\bphịng\b|\bkhơng\b|chụi lủa|koaïi|trảy chàn|muỗi kẽm)"
)
EMOJI_RE = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]")


def read_text(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def load_questions():
    raw = read_text(QUESTIONS_JS)
    m = re.search(r"window\.MTCN_QUESTIONS\s*=\s*(\[.*\]);\s*$", raw, re.S)
    if not m:
        raise AssertionError("Cannot parse window.MTCN_QUESTIONS JSON array in questions.js")
    return json.loads(m.group(1))


class TestQuestionsExpansion(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.questions = load_questions()
        cls.originals = [q for q in cls.questions if q.get("id", 0) <= 80]
        cls.expanded = [q for q in cls.questions if q.get("id", 0) > 80]

    def test_total_count_and_contiguous_ids(self):
        self.assertGreaterEqual(
            len(self.questions),
            180,
            f"Expected at least 180 total questions (80 original + >=100 expanded), got {len(self.questions)}",
        )
        ids = [q["id"] for q in self.questions]
        self.assertEqual(ids, list(range(1, len(self.questions) + 1)), "IDs must be contiguous 1..N")

    def test_schema_and_metadata_for_every_question(self):
        for q in self.questions:
            qid = q.get("id")
            self.assertEqual(set(q.keys()), REQUIRED_KEYS, f"Schema keys mismatch at Q{qid}")
            self.assertIsInstance(q["sourceId"], int, f"sourceId must be int at Q{qid}")
            self.assertTrue(1 <= q["sourceId"] <= 80, f"sourceId out of 1..80 at Q{qid}")
            self.assertIn(q["chapter"], {0, 1, 2, 3, 4, 5}, f"Invalid chapter at Q{qid}")
            self.assertIn(q["questionType"], VALID_TYPES, f"Invalid questionType at Q{qid}")

            if qid <= 80:
                self.assertEqual(q["origin"], "original", f"Q{qid} must have origin='original'")
                self.assertEqual(q["sourceId"], qid, f"Q{qid} must have sourceId == id")
                self.assertEqual(q["questionType"], "original", f"Q{qid} must have questionType='original'")
            else:
                self.assertEqual(q["origin"], "expanded", f"Q{qid} must have origin='expanded'")
                self.assertNotEqual(q["questionType"], "original", f"Expanded Q{qid} cannot use questionType='original'")

            self.assertTrue(isinstance(q["question"], str) and q["question"].strip(), f"Empty question at Q{qid}")
            opts = q["options"]
            self.assertTrue(isinstance(opts, list) and len(opts) == 4, f"Q{qid} must have exactly 4 options")
            self.assertEqual(len(set(o.strip() for o in opts)), 4, f"Duplicate options at Q{qid}")
            for opt in opts:
                self.assertTrue(isinstance(opt, str) and opt.strip(), f"Empty option at Q{qid}")
                self.assertIsNone(re.match(r"^[A-Da-d][\.\)]\s", opt), f"Option prefix at Q{qid}: {opt}")

            self.assertIsInstance(q["correctIndex"], int, f"correctIndex must be int at Q{qid}")
            self.assertTrue(0 <= q["correctIndex"] <= 3, f"correctIndex out of 0..3 at Q{qid}")
            self.assertTrue(isinstance(q["explanation"], str) and q["explanation"].strip(), f"Empty explanation at Q{qid}")
            self.assertTrue(isinstance(q["source"], str) and q["source"].strip(), f"Empty source at Q{qid}")
            if q["updateNote"] is not None:
                self.assertTrue(isinstance(q["updateNote"], str) and q["updateNote"].strip(), f"Blank updateNote at Q{qid}")

    def test_no_duplicate_question_texts(self):
        normalized = [re.sub(r"\s+", " ", q["question"].strip().lower()) for q in self.questions]
        counts = Counter(normalized)
        dups = {k: v for k, v in counts.items() if v > 1}
        self.assertEqual(dups, {}, f"Found duplicate question texts: {list(dups.keys())[:5]}")

    def test_expanded_type_quotas_and_coverage(self):
        self.assertGreaterEqual(len(self.expanded), 100, "Must add at least 100 expanded questions")
        type_counts = Counter(q["questionType"] for q in self.expanded)
        self.assertGreaterEqual(type_counts["detail"], 35, f"Need >=35 'detail' questions, got {type_counts['detail']}")
        self.assertGreaterEqual(type_counts["negative"], 25, f"Need >=25 'negative' questions, got {type_counts['negative']}")
        self.assertGreaterEqual(type_counts["scenario"], 20, f"Need >=20 'scenario' questions, got {type_counts['scenario']}")
        self.assertGreaterEqual(
            type_counts["compare_order"],
            20,
            f"Need >=20 'compare_order' questions, got {type_counts['compare_order']}",
        )

        covered_sources = {q["sourceId"] for q in self.expanded}
        self.assertGreaterEqual(
            len(covered_sources),
            50,
            f"Expanded questions should cover >=50 distinct sourceIds out of 80, got {len(covered_sources)}",
        )

    def test_negative_questions_contain_negation_cue(self):
        cue = re.compile(r"(không|ngoại trừ|sai|chưa đúng|tránh|cấm)", re.I)
        missing = [q["id"] for q in self.expanded if q["questionType"] == "negative" and not cue.search(q["question"])]
        self.assertEqual(missing, [], f"'negative' questions missing negation cue: {missing}")

    def test_answer_distribution_and_length_balance(self):
        self.assertGreaterEqual(len(self.expanded), 100, "Must have >=100 expanded questions to check distribution")
        for label, subset in [("all", self.questions), ("expanded", self.expanded)]:
            n = len(subset)
            dist = Counter(q["correctIndex"] for q in subset)
            for idx in range(4):
                ratio = dist[idx] / n
                self.assertTrue(
                    0.20 <= ratio <= 0.30,
                    f"Unbalanced correctIndex[{idx}] in {label}: {dist[idx]}/{n} ({ratio:.1%}), expected 20%-30%",
                )

        # Length balance specifically on expanded questions
        exp_n = len(self.expanded)
        longest_correct = 0
        shortest_correct = 0
        for q in self.expanded:
            lens = [len(o) for o in q["options"]]
            ci = q["correctIndex"]
            if lens[ci] == max(lens) and lens.count(max(lens)) == 1:
                longest_correct += 1
            if lens[ci] == min(lens) and lens.count(min(lens)) == 1:
                shortest_correct += 1
        self.assertLessEqual(
            longest_correct / exp_n,
            0.45,
            f"Too many expanded Qs have longest option as correct: {longest_correct}/{exp_n}",
        )
        self.assertLessEqual(
            shortest_correct / exp_n,
            0.45,
            f"Too many expanded Qs have shortest option as correct: {shortest_correct}/{exp_n}",
        )

    def test_no_vni_or_typo_artifacts(self):
        for q in self.questions:
            blob = " ".join([q["question"], *q["options"], q["explanation"], q["source"], q["updateNote"] or ""])
            found = BAD_VNI_RE.findall(blob)
            self.assertEqual(found, [], f"VNI/typo artifact in Q{q['id']}: {found}")


class TestStaticContracts(unittest.TestCase):
    def test_offline_safety_and_no_emojis(self):
        module_re = re.compile(r"type\s*=\s*['\"]module['\"]")
        for fp in [INDEX_HTML, STYLES_CSS, QUESTIONS_JS, STORAGE_JS, ENGINE_JS, APP_JS]:
            txt = read_text(fp)
            rel = os.path.relpath(fp, WEB_DIR)
            self.assertNotIn("fetch(", txt, f"fetch() forbidden in {rel}")
            self.assertIsNone(module_re.search(txt), f"ES module forbidden in {rel}")
            if fp.endswith((".html", ".js")):
                # Strip comments before checking innerHTML
                no_comments = re.sub(r"/\*[\s\S]*?\*/|//[^\n]*", "", txt)
                self.assertNotIn("innerHTML", no_comments, f"innerHTML forbidden in {rel}")
            if fp != QUESTIONS_JS:
                self.assertEqual(EMOJI_RE.findall(txt), [], f"Emoji icon forbidden in {rel}")

    def test_ui_contracts_and_dom_ids(self):
        html = read_text(INDEX_HTML)
        app = read_text(APP_JS)
        storage = read_text(STORAGE_JS)

        html_ids = set(re.findall(r'id="([^"]+)"', html))
        app_ids = set(re.findall(r"getElementById\(['\"]([^'\"]+)['\"]\)", app))
        self.assertEqual(app_ids - html_ids, set(), f"Missing DOM IDs in index.html: {app_ids - html_ids}")

        # Required new UI controls (Phase 2 + Phase 3)
        for req_id in [
            "brand-sub",
            "filter-origin",
            "exam-origin",
            "filter-search",
            "btn-shuffle-practice",
            "exam-pool-info",
        ]:
            self.assertIn(req_id, html_ids, f"index.html must include id='{req_id}'")
            self.assertIn(req_id, app_ids, f"app.js must bind id='{req_id}'")

        # Phase 3 UX polish contracts
        css = read_text(STYLES_CSS)
        self.assertIn("chip-link", app, "app.js must render interactive .chip-link for sourceId navigation")
        self.assertIn("chip-link", css, "styles.css must style .chip-link")
        self.assertNotIn("#64748B", css, "styles.css must use CSS tokens instead of hardcoded #64748B on .select-input")
        exam_result_block = app.split("function renderExamResult()", 1)[1].split("function renderWrongView()", 1)[0]
        self.assertIn(
            "buildQuestionChips",
            exam_result_block,
            "renderExamResult() must render buildQuestionChips(d.question) for each reviewed exam item",
        )

        # Storage must not hardcode id <= 80
        self.assertNotIn("id <= 80", storage, "storage.js must remove hardcoded 'id <= 80' cap")

    def test_js_token_balance(self):
        tok_re = re.compile(r"'(?:\\.|[^'\\])*'|\"(?:\\.|[^\"\\])*\"|/\*[\s\S]*?\*/|//[^\n]*|([\(\)\[\]\{\}])")
        pairs = {")": "(", "]": "[", "}": "{"}
        for fp in [STORAGE_JS, ENGINE_JS, APP_JS]:
            src = read_text(fp)
            stack = []
            for m in tok_re.finditer(src):
                ch = m.group(1)
                if not ch:
                    continue
                if ch in "([{":
                    stack.append(ch)
                else:
                    self.assertTrue(stack and stack[-1] == pairs[ch], f"Unbalanced {ch} in {os.path.basename(fp)}")
                    stack.pop()
            self.assertEqual(stack, [], f"Unclosed delimiters in {os.path.basename(fp)}: {stack}")


if __name__ == "__main__":
    unittest.main(verbosity=2)
