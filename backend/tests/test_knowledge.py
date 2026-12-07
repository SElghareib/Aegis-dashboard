from collections import Counter
from app.services.knowledge import chunk_text, tokenize


def test_chunking_preserves_all_non_whitespace_content():
    text = " ".join(f"sentence{i}." for i in range(300))
    chunks = chunk_text(text, size=300, overlap=50)
    assert len(chunks) > 2
    original = Counter(tokenize(text))
    combined = Counter(tokenize(" ".join(chunks)))
    assert all(combined[token] >= count for token, count in original.items())


def test_chunking_handles_empty_and_short_documents():
    assert chunk_text("   ") == []
    assert chunk_text("Short policy.") == ["Short policy."]


def test_tokenization_normalizes_and_removes_stop_words():
    assert tokenize("The REFUND policy and process") == ["refund", "policy", "process"]
