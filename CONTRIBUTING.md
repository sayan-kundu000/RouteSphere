# Contributing to RouteSphere (Assessment 10)

## Branch & Release Strategy
- Protect `main` via pull request checks running `.github/workflows/ci.yml`.
- Use feature branches: `feat/<module-name>`, `fix/<issue-id>`, `docs/<topic>`.
- Tag verified releases semantically (`v1.0.0`) after all unit, API, integration, and Python pytest checks pass.

## Engineering Standards
- Never commit secrets, API tokens, or `.env` files. Only update `.env.example` with placeholders.
- Enforce authorization and Zod/Pydantic validation strictly on the server.
- Document architecture trade-offs and sandboxed integrations transparently.
