"""Use the disposable Rummy server's SQLite session rows instead of an external IdP."""
from pathlib import Path
import sys
import os

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "arcade/rummy/dev"))
import serve


def local_auth(groups=None):
    if not os.environ.get("RUMMY_DEV_DATA_DIR"):
        raise RuntimeError("Expected a temporary, local preview database")
    serve.local_environment()
    import api_server  # initialise the real app after configuring disposable paths
    import auth_routes

    auth_routes._validate_session = lambda db, row, *, verify_access: row
    if groups:
        build = auth_routes._session_row_from_tokens

        def fixture_session(tokens, claims):
            name = claims["preferred_username"]
            return build(tokens, dict(claims, groups=["member", *groups.get(name, [])]))

        auth_routes._session_row_from_tokens = fixture_session


if __name__ == "__main__":
    local_auth()
    serve.main()
