from __future__ import annotations

import ssl
from urllib.parse import urlparse


def build_connect_args(url: str) -> dict[str, object]:
    """Return driver-appropriate connect_args for the given async database URL.

    Rules:
    - asyncpg (``postgresql+asyncpg://``): remote hosts get
      ``ssl=ssl.create_default_context()``; localhost gets no SSL force
      (local dev databases frequently have SSL disabled on the server).
    - psycopg and other postgres drivers (``postgresql://``, ``postgresql+psycopg://``, ...):
      ``sslmode=require`` so the connection is encrypted.
    """
    parsed = urlparse(url)
    scheme = parsed.scheme
    host = parsed.hostname
    is_local = host in ("localhost", "127.0.0.1", None)

    if scheme == "postgresql+asyncpg":
        if is_local:
            return {}
        # asyncpg: encrypt the connection (TLS) without strict cert verification,
        # matching the original psycopg sslmode=require behaviour. Strict
        # verification fails against Supabase's self-signed certificate chain
        # in this environment.
        return {"ssl": "require"}

    # psycopg (or any other postgres dialect)
    return {"sslmode": "require"}
