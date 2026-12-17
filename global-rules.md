# Global project rules

- Inspect the existing workspace, follow the approved project phase, and preserve existing work unless a change is needed and approved.
- Never change a remote database, production data, or deployment target without explicit approval. Use the local development database for local tests.
- Enforce authentication, role checks, validation, and data-integrity rules on the server; a hidden UI control is not authorization.
- Admin setup and account management must be restricted to the intended one-time or Admin-only workflow. Never ship default credentials or store plaintext passwords.
- For account setup password validation, accept passwords from 6 through 128 characters inclusive in both the user interface and server validation. Do not silently change this project requirement.
- Audit every affected page and shared UI for unintended or corrupted characters, including mojibake, replacement glyphs, stray symbols, and visible error/debug text. Correct the underlying source or encoding issue rather than masking it, preserve intentional language and symbols, and verify the rendered result plus relevant build or tests before considering the work complete.
- Run relevant build, lint, and local behavior tests; report the actual results and any remaining limitations.
- Keep project decisions and checkpoints factual; never record passwords, tokens, personal account data, or secrets in project notes.