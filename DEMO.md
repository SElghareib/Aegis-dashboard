# Aegis — frontend-only demo

This branch is a self-contained product walkthrough. It does not call the FastAPI backend or PostgreSQL. Authentication, workspaces, documents, saved answers, citations, approvals, audit events, and exports are simulated in the browser and persisted in localStorage.

## Run the interface

From the repository root:

```powershell
docker compose up -d --build frontend
```

Open http://localhost:3001. The frontend service can run without the backend, migration job, or database.

For local Node development:

```powershell
npm ci
npm run dev
```

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Owner | admin@nexus.dev | NexusAdmin123! |
| Administrator | operator@nexus.dev | NexusOperator123! |
| Viewer | viewer@nexus.dev | NexusViewer123! |

The sign-in screen has buttons that fill these credentials.

## What is included

The Platform Demo Workspace starts with four indexed policy documents, five saved answers with source citations, and one pending grounded-summary export approval. The interface includes overview metrics, source management, answer history, citation inspection, the approval queue, audit trail, a static API contract reference, simulated uploads, and local exports.

Viewer accounts are read-only: they can inspect documents and saved answers but cannot upload, delete, create new answers, create workspaces, review approvals, or export summaries. The administrator cannot approve their own request; the owner can.

## Data boundary

Nothing is sent to a backend. Demo records and changes are stored under the `aegis.frontend-demo.v1` localStorage key. Clearing that key restores the original sample workspace. The API reference is explanatory only; no API call is made.
