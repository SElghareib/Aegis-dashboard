"""Run the local retrieval benchmark. No network or external AI is used."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from app.core.database import Base  # noqa: E402
from app.models import Document, Workspace  # noqa: E402
from app.services.knowledge import index_document, search  # noqa: E402


def main() -> int:
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    cases = json.loads((ROOT / "evals/retrieval_cases.json").read_text())
    with Session() as db:
        workspace = Workspace(name="Evaluation", description="Synthetic local benchmark")
        db.add(workspace)
        db.flush()
        for path in sorted((ROOT / "evals/documents").glob("*.txt")):
            document = Document(workspace_id=workspace.id, filename=path.name, content_type="text/plain",
                                size_bytes=path.stat().st_size, raw_text=path.read_text())
            db.add(document)
            db.flush()
            index_document(db, document)
        db.commit()
        hits = 0
        reciprocal_ranks = []
        answerable_count = 0
        no_answer_correct = 0
        no_answer_count = 0
        for case in cases:
            results = search(db, workspace.id, case["query"], limit=3)
            expected = case["expected_document"]
            names = [result["document_name"] for result in results]
            if expected is None:
                no_answer_count += 1
                no_answer_correct += int(not results)
                print(f"NO-ANSWER | {case['query']} | results={len(results)}")
                continue
            answerable_count += 1
            hit = expected in names
            hits += int(hit)
            rank = names.index(expected) + 1 if hit else 0
            reciprocal_ranks.append(1 / rank if rank else 0)
            print(f"{'HIT' if hit else 'MISS':4} | rank={rank} | {case['query']} | {names}")
        recall = hits / answerable_count if answerable_count else 0
        mrr = sum(reciprocal_ranks) / len(reciprocal_ranks) if reciprocal_ranks else 0
        no_answer_accuracy = no_answer_correct / no_answer_count if no_answer_count else 1
        print(f"\nRecall@3: {recall:.3f}")
        print(f"MRR: {mrr:.3f}")
        print(f"No-answer accuracy: {no_answer_accuracy:.3f}")
    if recall < 1.0 or no_answer_accuracy < 1.0:
        print("Retrieval benchmark failed.", file=sys.stderr)
        return 1
    print("Retrieval benchmark passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
