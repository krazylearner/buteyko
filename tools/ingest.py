"""Phase 1 ingestion: PDF -> PII-scrubbed clean text -> chunked RAG knowledge base.

Offline tool; no network calls and no API keys required. PDF text extraction uses
pypdf, which must be importable (set PYPDF_PATH to a directory containing it if
it is installed outside the normal environment).
"""

import json
import os
import re
import sys

if "PYPDF_PATH" in os.environ:
    sys.path.insert(0, os.environ["PYPDF_PATH"])

try:
    from pypdf import PdfReader
except ImportError as exc:  # pragma: no cover
    raise SystemExit("pypdf is required. Install it or set PYPDF_PATH.") from exc

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")
CLEAN = os.path.join(ROOT, "data", "clean")
RAG = os.path.join(ROOT, "data", "rag")

SOURCES = [
    {
        "source_id": "HV-CARDIO-2017",
        "file": "Hyperventilation-cardiovascular-healthv170812 (1).pdf",
        "title": "Hyperventilation and Cardiovascular Health — The Buteyko Clinic breathing retraining programme",
        "author": "Virginia Cattell (per PDF metadata)",
        "source_ref": "data/raw/Hyperventilation-cardiovascular-healthv170812 (1).pdf",
    },
    {
        "source_id": "KOLB-CHV-1.2",
        "file": "buteyko-reversal-of-chronic-hyperventilation-kolb-v1.2.pdf",
        "title": "Buteyko For the Reversal of Chronic Hyperventilation (rev. 1.2)",
        "author": "Peter Kolb BSc(Eng), MSc(Med) (per PDF text)",
        "source_ref": "data/raw/buteyko-reversal-of-chronic-hyperventilation-kolb-v1.2.pdf",
    },
    {
        "source_id": "BBA-DESENS-2021",
        "file": "1-Resp-Care-Breath-Hold-BBA-v2.pdf",
        "title": "Desensitize the Feeling of Breathlessness with Buteyko Breath-Holding Techniques",
        "author": "Buteyko Breathing Association (UK)",
        "source_ref": "data/raw/1-Resp-Care-Breath-Hold-BBA-v2.pdf",
        # This PDF's ToUnicode table is broken: "ti" extracts as "=", "tt" as
        # "<", "ft" as "Q" (roman font) and "ti" as "I" (italic font). The
        # replacements below were derived from the extracted text and checked
        # against a rendered copy of the page. Page 2 is blank.
        "char_fixes": {
            "li<le": "little",
            "a<ack": "attack",
            "un=l": "until",
            "=me": "time",
            "=ming": "timing",
            "crea=ng": "creating",
            "emo=onal": "emotional",
            "par=cular": "particular",
            "posi=on": "position",
            "prac=ce": "practice",
            "prac=sing": "practising",
            "situa=on": "situation",
            "oQen": "often",
            "Desensi=za=on": "Desensitization",
            "condiIons": "conditions",
            "dysfuncIonal": "dysfunctional",
            "informaIon": "information",
        },
    },
    {
        "source_id": "BBA-COUGH-2026",
        "file": "Buteyko-Breathing-leaflet-revamp-Manage-Coughing-26150.pdf",
        "title": "Manage Coughing with Buteyko Cough Control Techniques",
        "author": "Buteyko Breathing Association (UK); PDF metadata author: Alex Phillips (design)",
        "source_ref": "data/raw/Buteyko-Breathing-leaflet-revamp-Manage-Coughing-26150.pdf",
        # The PDF has no text layer (all text is drawn as vector outlines), so
        # page text comes from a reviewed local OCR transcription instead.
        "ocr_file": "ocr/BBA-COUGH-2026.txt",
    },
    {
        "source_id": "RBH-NOSE-2018",
        "file": "Nose-clearing-exercises.pdf",
        "title": "Nose clearing exercises (patient information)",
        "author": "Royal Berkshire NHS Foundation Trust — Respiratory Medicine / Physiotherapy",
        "source_ref": "data/raw/Nose-clearing-exercises.pdf",
    },
]

LIGATURE_FIXES = {"\ufb01": "fi", "\ufb02": "fl"}

TARGET_WORDS = 450   # ~580 tokens, within the 300-800 token target
OVERLAP_WORDS = 60

EMAIL_RE = re.compile(r"[\w.\-]+@[\w.\-]+\.\w+")
# International-prefix numbers only: avoids eating page numbers, references and
# ordinary quantities such as "60 to 90-minute" in the source text.
PHONE_RE = re.compile(r"\+\d{1,3}(?:[\s.-]\d{1,4}){2,4}")
ADDRESS_RE = re.compile(
    r"(?:20 Arthur Street\s*\n\s*Freemans Bay\s*\n\s*Auckland 1011\s*\n\s*New Zealand"
    r"|64 VALENCIA ROAD,\s*CARMEL,\s*6076\s*\n?\s*WESTERN AUSTRALIA)",
    re.IGNORECASE,
)
LABELLED_PHONE_RE = re.compile(
    r"\b(?:Mobile|Phone|Tel|Telephone|Messages|Fax)[ \t]*:[ \t]*[+0-9][0-9 \t\-()+]*",
    re.IGNORECASE,
)
APOSTROPHE_RE = re.compile(r"(?<=[A-Za-z])\?(?=[A-Za-z])")


def scrub(text):
    """Remove contact PII; keep source/reference URLs for citations."""
    text = ADDRESS_RE.sub("[address removed]", text)
    text = LABELLED_PHONE_RE.sub("[phone removed]", text)
    text = EMAIL_RE.sub("[email removed]", text)
    text = PHONE_RE.sub("[phone removed]", text)
    # Source PDFs encode some typographic apostrophes as '?'.
    text = APOSTROPHE_RE.sub("'", text)
    for ligature, replacement in LIGATURE_FIXES.items():
        text = text.replace(ligature, replacement)
    return text


def apply_char_fixes(text, fixes):
    for broken, fixed in fixes.items():
        text = text.replace(broken, fixed)
    return text


def load_ocr_pages(ocr_relpath):
    """Read page text for a PDF with no text layer, from a reviewed transcription."""
    path = os.path.join(CLEAN, ocr_relpath)
    with open(path, encoding="utf-8") as fh:
        content = fh.read()
    parts = re.split(r"\[\[PAGE (\d+)\]\]", content)
    pages = [(int(parts[i]), parts[i + 1].strip()) for i in range(1, len(parts), 2)]
    if not pages:
        raise SystemExit(f"No [[PAGE n]] markers in {path}")
    return pages


def normalise(text):
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = [line.strip() for line in text.split("\n")]
    paragraphs = []
    current = []
    for line in lines:
        if line:
            current.append(line)
        elif current:
            paragraphs.append(" ".join(current))
            current = []
    if current:
        paragraphs.append(" ".join(current))
    return [p for p in paragraphs if p]


def chunk_paragraphs(paragraphs, source_id):
    """Greedy word-based chunks with small overlap; each chunk stays on one page."""
    chunks = []
    pending = []
    count = 0

    def flush():
        nonlocal pending, count
        if not pending:
            return
        text = " ".join(pending)
        chunks.append(text)
        tail = text.split()
        pending = [" ".join(tail[-OVERLAP_WORDS:])] if len(tail) > OVERLAP_WORDS else list(tail)
        count = sum(len(p.split()) for p in pending)

    for para in paragraphs:
        words = len(para.split())
        if count + words > TARGET_WORDS and pending:
            flush()
        if words > TARGET_WORDS:
            parts = para.split()
            for i in range(0, len(parts), TARGET_WORDS - OVERLAP_WORDS):
                piece = " ".join(parts[i:i + TARGET_WORDS])
                if piece:
                    chunks.append(piece)
            pending = []
            count = 0
        else:
            pending.append(para)
            count += words
    flush()
    return chunks


def main():
    os.makedirs(CLEAN, exist_ok=True)
    os.makedirs(RAG, exist_ok=True)
    all_chunks = []

    for src in SOURCES:
        path = os.path.join(RAW, src["file"])
        if not os.path.exists(path):
            print("MISSING:", path)
            continue
        if src.get("ocr_file"):
            pages = load_ocr_pages(src["ocr_file"])
        else:
            reader = PdfReader(path)
            pages = [(n, page.extract_text() or "") for n, page in enumerate(reader.pages, 1)]
        clean_lines = [
            f"source_id: {src['source_id']}",
            f"title: {src['title']}",
            f"author: {src['author']}",
            f"source_ref: {src['source_ref']}",
            "",
        ]
        n_chunks = 0
        for page_no, raw_text in pages:
            cleaned = scrub(raw_text)
            if src.get("char_fixes"):
                cleaned = apply_char_fixes(cleaned, src["char_fixes"])
            clean_lines.append(f"[[PAGE {page_no}]]")
            clean_lines.append(cleaned.strip())
            clean_lines.append("")

            paragraphs = normalise(cleaned)
            for chunk_text in chunk_paragraphs(paragraphs, src["source_id"]):
                n_chunks += 1
                all_chunks.append({
                    "id": f"{src['source_id']}-p{page_no}-c{n_chunks}",
                    "source_id": src["source_id"],
                    "title": src["title"],
                    "author": src["author"],
                    "page": page_no,
                    "source_ref": f"{src['source_ref']}#page={page_no}",
                    "approx_tokens": round(len(chunk_text.split()) * 1.3),
                    "text": chunk_text,
                })

        clean_path = os.path.join(CLEAN, f"{src['source_id']}.txt")
        with open(clean_path, "w", encoding="utf-8") as fh:
            fh.write("\n".join(clean_lines))
        print(f"{src['source_id']}: {len(pages)} pages, {n_chunks} chunks -> {clean_path}")

    chunks_path = os.path.join(RAG, "chunks.jsonl")
    with open(chunks_path, "w", encoding="utf-8") as fh:
        for chunk in all_chunks:
            fh.write(json.dumps(chunk, ensure_ascii=False) + "\n")
    print(f"Total {len(all_chunks)} chunks -> {chunks_path}")

    pii_hits = []
    for src in SOURCES:
        clean_path = os.path.join(CLEAN, f"{src['source_id']}.txt")
        if not os.path.exists(clean_path):
            continue
        with open(clean_path, encoding="utf-8") as fh:
            # Header lines contain the raw filename, whose digits are not PII.
            text = "\n".join(
                line for line in fh
                if not line.startswith(("source_id:", "title:", "author:", "source_ref:"))
            )
        if (
            EMAIL_RE.search(text)
            or PHONE_RE.search(text)
            or LABELLED_PHONE_RE.search(text)
            or ADDRESS_RE.search(text)
            or re.search(r"\b041[-\s]\d{3}[-\s]\d{4}\b", text)
        ):
            pii_hits.append(src["source_id"])
    print("PII check:", "FAIL " + ", ".join(pii_hits) if pii_hits else "OK (no email/phone/address patterns)")


if __name__ == "__main__":
    main()
