# LightUI

UI/UX study workspace: `studies/<slug>/` (independent studies), `products/lab/` (catalog site), `products/genui/` (`@lightui/genui` components & `contract/v0/`), `shared/study-kit/` (`@lightui/study-kit`), `writing/notes/` (essays), `design/tokens.css`, `sandboxes/` (local archive).

## Commands

Run `make catalog`, `make typecheck`, `make test`, and `make build`. Structural contracts, ports, dependency boundaries, CSS isolation, and GenUI contract parity are checked mechanically by `make typecheck` and `make test`.

## Guardrails

- Never delete `sandboxes/`; move extracted sandboxes from `sandboxes/unintegrated/` to `sandboxes/integrated/`.
- Never commit generated stills (`make stills`) or link sibling private repositories on public pages or README.
