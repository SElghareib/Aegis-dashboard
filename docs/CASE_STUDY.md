# Case study: turning a mock dashboard into a defensible AI product

## Problem

The starting repository had a polished security dashboard UI and an unrelated AI-workspace backend. Core outcomes were random, document content was discarded, and the documented backend could not start from a clean install. It demonstrated visual ambition but not systems judgment.

## Approach

I narrowed the product to one valuable workflow: upload knowledge, ask a question, inspect evidence, and gate sensitive actions behind approval. I replaced simulated outcomes with relational persistence and deterministic retrieval, centralized authorization, and documented limitations rather than inflating claims.

## Key decisions

- **Evidence over spectacle:** citations and source chunks make every answer inspectable.
- **Local-first AI:** deterministic TF-IDF avoids credentials, cost, and data-sharing barriers while establishing a measurable baseline.
- **One authorization boundary:** a shared role dependency prevents router-level policy drift.
- **Explicit state:** approvals have pending/approved/rejected transitions and reject double decisions. A grounded-summary export is only downloadable after approval; the download itself is workspace-authorized and audited.
- **Honest architecture:** synchronous indexing is acceptable only because uploads are tightly bounded.

## Difficult trade-offs

A vector database would look more impressive but add operational complexity before quality was measured. A mock LLM would make demos look generative while undermining trust. The release instead chooses reproducible retrieval and says exactly what it does not do.

## Evidence

The test suite targets the risks that matter: tenant isolation, real source attribution, approval invariants, validation, and no-answer behavior. It also verifies that exports are blocked before approval, available after approval, and unavailable across workspace boundaries. CI is configured to run lint, tests, type checks, and a production build. See repository status for verified execution evidence.

## What I would do next

Add a versioned retrieval evaluation set, PostgreSQL integration tests, and migrations. Only then introduce semantic embeddings and a generative provider, comparing both against the lexical baseline.
