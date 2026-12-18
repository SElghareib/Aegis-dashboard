"""Deterministic, dependency-free lexical retrieval.

This is intentionally honest: no synthetic embeddings or fabricated similarity scores.
Documents are scored with TF-IDF cosine similarity and answers are extractive summaries.
"""
import math
import re
from collections import Counter
from sqlalchemy.orm import Session
from ..models import Chunk, Document

TOKEN_RE = re.compile(r"[a-z0-9]+")
STOP_WORDS = {"the", "a", "an", "and", "or", "to", "of", "in", "is", "are", "what", "how", "does", "for", "on", "it"}


def tokenize(text: str) -> list[str]:
    return [word for word in TOKEN_RE.findall(text.lower()) if word not in STOP_WORDS and len(word) > 1]


def chunk_text(text: str, size: int = 700, overlap: int = 100) -> list[str]:
    text = re.sub(r"\s+", " ", text).strip()
    if not text:
        return []
    if len(text) <= size:
        return [text]
    chunks: list[str] = []
    start = 0
    while start < len(text):
        end = min(start + size, len(text))
        if end < len(text):
            boundary = text.rfind(". ", start, end)
            if boundary > start + size // 2:
                end = boundary + 1
        chunk = text[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)
    return chunks


def index_document(db: Session, document: Document) -> int:
    for chunk in document.chunks:
        db.delete(chunk)
    db.flush()
    pieces = chunk_text(document.raw_text)
    for index, content in enumerate(pieces):
        db.add(Chunk(document_id=document.id, chunk_index=index, content=content))
    document.status = "indexed" if pieces else "failed"
    db.flush()
    return len(pieces)


def search(db: Session, workspace_id: int, query: str, limit: int = 4) -> list[dict]:
    rows = db.query(Chunk, Document).join(Document, Chunk.document_id == Document.id).filter(
        Document.workspace_id == workspace_id, Document.status == "indexed"
    ).all()
    if not rows:
        return []
    query_terms = Counter(tokenize(query))
    if not query_terms:
        return []
    documents = [Counter(tokenize(chunk.content)) for chunk, _ in rows]
    document_frequency = Counter()
    for terms in documents:
        document_frequency.update(terms.keys())
    total = len(rows)

    def vector(counter: Counter) -> dict[str, float]:
        return {term: (1 + math.log(count)) * (math.log((total + 1) / (document_frequency[term] + 1)) + 1)
                for term, count in counter.items()}

    query_vector = vector(query_terms)
    query_norm = math.sqrt(sum(value * value for value in query_vector.values())) or 1
    scored = []
    for (chunk, document), terms in zip(rows, documents, strict=True):
        doc_vector = vector(terms)
        doc_norm = math.sqrt(sum(value * value for value in doc_vector.values())) or 1
        dot = sum(value * doc_vector.get(term, 0) for term, value in query_vector.items())
        score = dot / (query_norm * doc_norm)
        if score > 0:
            scored.append({"document_id": document.id, "document_name": document.filename,
                           "chunk_index": chunk.chunk_index, "excerpt": chunk.content[:600],
                           "score": round(score, 6)})
    return sorted(scored, key=lambda item: item["score"], reverse=True)[:limit]


def answer_query(db: Session, workspace_id: int, query: str, limit: int = 4) -> tuple[str, list[dict]]:
    sources = search(db, workspace_id, query, limit=limit)
    if not sources:
        return "I could not find relevant information in this workspace's indexed documents.", []
    sentences = []
    for source in sources[:2]:
        excerpt = source["excerpt"]
        parts = re.split(r"(?<=[.!?])\s+", excerpt)
        relevant = [part for part in parts if set(tokenize(query)) & set(tokenize(part))]
        selected = " ".join(relevant[:2] or parts[:2])
        if selected and selected not in sentences:
            sentences.append(selected)
    answer = " ".join(sentences)[:1600]
    return f"Based on the indexed workspace documents: {answer}", sources
