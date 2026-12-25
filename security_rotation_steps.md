# Credential Rotation Steps — Manual Actions Required

> Do not run these here. These are the exact steps you must perform after this remediation.
> No replacement credentials are invented here. No PostgreSQL system config is changed here.

## 1. JWT signing keys (backend/.env — JWT_PRIVATE_KEY, JWT_PUBLIC_KEY)

**Current state (by filename only):**
- `backend/.env` contains `JWT_PRIVATE_KEY` and `JWT_PUBLIC_KEY` as quoted multi-line PEM values.
- `backend/.env.new` exists as an untracked file that clears those two keys to empty.
- `backend/jwt_private.pem`, `backend/jwt_public.pem`, `backend/jwt_private_fixed.pem`, `backend/jwt_public_fixed.pem` exist on disk but are NOT tracked by Git (git ls-files returns none of them), and `.gitignore` excludes `*.pem`. No PEM or KEY file appears in any commit tree.

**Why rotate:**
- The `.env` on disk holds a real RSA private key. Even though `.env` is not tracked by Git now, the working tree file is still reachable to anyone with repo access.
- If `.env` was ever committed in another branch or local clone, that history would need separate cleanup.

**Manual steps:**
1. Back up the current `.env` privately (outside the repo) if you may need to compare values later.
2. Generate a fresh RSA keypair:
   - One option: `openssl genpkey -algorithm RSA -out backend/jwt_private.pem -pkeyopt rsa_keygen_bits:2048` and `openssl pkey -in backend/jwt_private.pem -pubout -out backend/jwt_public.pem`.
   - Another option: use the application's ephemeral key generation if it already supports creating a persistent keypair on first run.
3. Write the new PEM values into `backend/.env` as `JWT_PRIVATE_KEY` and `JWT_PUBLIC_KEY`. Keep them quoted if the existing config expects quoted multi-line strings.
4. Confirm Pydantic Settings parses the new values correctly. The existing `.env` uses quoted multi-line PEM; if the parser does not strip quotes, JWT signing/verification may break.
5. Replace the on-disk PEM files if you generated new ones, or delete the old PEM files if the app reads keys only from `.env`.
6. Update `.env.new` if it is meant to be the template for a clean local env.
7. Test logins after rotation. If tokens issued before rotation must still be valid, you need a key-rotation plan rather than a hard cutover.

## 2. Django-style SECRET_KEY (backend/.env — SECRET_KEY)

**Current state (by filename only):**
- `backend/.env` sets `SECRET_KEY=dev-secret-key-change-in-production`.
- `backend/app/core/config.py` documents this same default.

**Manual steps:**
1. Generate a new secret (for example, a random URL-safe string).
2. Set `SECRET_KEY` in `backend/.env` to that new value.
3. If any signing or session material depends on this key, issue new tokens/clear local state after the change.

## 3. Database credentials (backend/.env — DATABASE_URL family)

**Current state (by filename only):**
- `backend/.env` contains database connection values for the dev database.
- The test database URL points at `lifelink_test` on localhost:5432.

**Manual steps:**
1. Decide whether the local dev database itself should keep its current credentials or be recreated with new ones.
2. If recreating: provision a new database/user with fresh credentials, update `DATABASE_URL` (and any separate read/write or test URLs) in `backend/.env`, and re-run migrations/seeding against the new database.
3. If keeping the same database but only rotating the secret: change the database password, update `backend/.env`, and restart the backend so it reconnects.
4. Do not change PostgreSQL system configuration from this document. Only change application-level connection values in `.env`.

## 4. Remove local .env from Git tracking safely

**Current state:**
- `.gitignore` already excludes `.env` (line 7), `.env.local`, `.env.*.local`, and PEM/KEY files.
- `git check-ignore -v backend/.env` confirms it is ignored now.
- `git ls-files backend/.env` returns nothing, and `.env` does not appear in any commit tree reachable from this clone.
- The file is tracked by Git in this working tree's index view only as an ignored file; `git status -s` does not show it as modified or untracked because it is ignored.

**Manual steps:**
1. Confirm the file is not tracked: `git ls-files backend/.env` should return empty (already verified).
2. If `git status` ever shows `!! backend/.env` or similar, that is the "ignored but present" marker and is harmless. It does not mean the file is committed.
3. If you ever staged it by accident, unstage with `git rm --cached backend/.env` (cached only — does not delete the working file). Do not use `git rm` without `--cached` unless you want to delete your local config.
4. If you need a clean local env template, keep using `.env.example` (tracked) and create a fresh local `.env` from it.

## 5. If rotation requires rewriting history

**Current state:**
- There is no remote (`git remote -v` returns nothing).
- There are 3 commits, all on `master`. No other branches.
- `.env` is not in the commit history reachable from this clone (`git rev-list --all` finds no `backend/.env` blob).

**Manual steps (only if you later discover .env was committed elsewhere):**
1. Do NOT force-push or rewrite history without explicit approval.
2. If a remote exists later and `.env` is in its history, the safe approach is to rotate the credentials first, then decide whether to rewrite history (e.g., `git filter-repo` or BFG) or to leave the history and rely on credential rotation.
3. After any history rewrite, every clone must be re-cloned or rebased; coordinate that before pushing.

## 6. What was NOT done here

- No secret values were displayed, copied, or written to any report or terminal.
- No replacement credentials were generated or written to disk.
- No PostgreSQL system configuration was changed.
- No Git history was rewritten.
- No remote was created or pushed to.
- The working `backend/.env` was not deleted.
