"""Run Spud Rummy's static client and the real Cartofia API on one loopback origin."""

import argparse
from contextlib import closing
from functools import wraps
import json
import os
from pathlib import Path
import re
import socket
import sqlite3
import sys


DEV_DIR = Path(__file__).resolve().parent
STATIC_ROOT = DEV_DIR.parents[2]
API_DIR = STATIC_ROOT.parent / "cartofia-api"
DATA_DIR = Path(os.environ.get("RUMMY_DEV_DATA_DIR", DEV_DIR / ".devdata"))
GAME_URL = "/arcade/rummy/"
SESSION_SECONDS = 86400


def local_environment():
    DATA_DIR.mkdir(exist_ok=True)
    profiles = str(DATA_DIR / "profiles.db")
    os.environ.update({
        "PROFILES_DB_PATH": profiles,
        "PROFILE_MEDIA_DIR": str(DATA_DIR / "media"),
        "ARCHIVE_DATA_DIR": str(DATA_DIR / "archive"),
        "ARCHIVE_DB_PATH": str(DATA_DIR / "archive" / "archive.db"),
        "MC_USER_SERVERS_DB": profiles,
        "SESSION_COOKIE_NAME": "cartofia_session",
        "SESSION_COOKIE_SECURE": "0",
        "API_ALLOWED_ORIGINS": "",
        "OIDC_USERINFO_URL": "",
        "OIDC_AUTHORIZE_URL": "",
        "OIDC_TOKEN_URL": "",
        "OIDC_END_SESSION_URL": "",
        "MC_CONTROLLER_URL": "",
        "MC_CONTROLLER_TOKEN": "",
        "MC_DISCORD_WEBHOOK": "",
        "DISCORD_BOT_TOKEN": "",
        "DISCORD_CLIENT_ID": "",
        "DISCORD_CLIENT_SECRET": "",
    })
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(API_DIR))


def audit_game():
    """One Quick match per process. The parent test reads this private pipe.

    Build RULES §13 permissions independently of the projections under test.
    Send only sorted sets to Node, never a wall order or a browser response.
    """
    from rummy.engine import RummyGame

    def observe(method):
        @wraps(method)
        def checked(game, *args, **kwargs):
            result = method(game, *args, **kwargs)
            public = {entry["tile"] for entry in game.discard_row}
            for formation in game.formations:
                public.update(entry["tile"] for entry in formation["tiles"])
            if game.atu_indicator:
                public.add(game.atu_indicator)
            if game.atu_announced:
                public.add(game.atu_tile)
            if game.last_hand:
                for seat, rack in enumerate(game.racks):
                    if not game.resigned[seat]:
                        public.update(rack)
                if game.last_hand.get("closing_tile"):
                    public.add(game.last_hand["closing_tile"])
            allowed = [sorted(public | set(rack)) if not game.resigned[seat] else sorted(public)
                       for seat, rack in enumerate(game.racks)]
            record = {"seq": game.seq, "allowed": allowed,
                      "holder": game.atu_holder if game.atu_announced else None}
            print("RUMMY_AUDIT " + json.dumps(record), flush=True)
            return result
        return checked

    for name in ("__init__", "apply", "next_hand"):
        setattr(RummyGame, name, observe(getattr(RummyGame, name)))


def make_app(audit=False, fast=False):
    local_environment()
    if audit:
        audit_game()
    from flask import Flask, Response, abort, redirect, request, send_file
    from api_server import app as api_app
    from auth_routes import _session_row_from_tokens, _set_session_cookie, _write_session
    from profile_routes import _ensure_profile

    if fast:
        from rummy import server

        server.BOT_PACE = {kind: (0.12, 0.18) for kind in server.BOT_PACE}
        server.ANIMATION_TIME_SCALE = 0.25

    static_app = Flask(__name__, static_folder=None)
    for app in (api_app, static_app):
        app.config["TRUSTED_HOSTS"] = ["127.0.0.1", "localhost"]

    @static_app.get("/__dev/login/<name>")
    def login(name):
        if request.headers.get("Sec-Fetch-Site") == "cross-site":
            abort(403)
        name = " ".join(name.split())
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 _'-]{0,19}", name):
            abort(400, "Use a name of 1–20 letters, digits, spaces, underscores, apostrophes or hyphens.")
        username = re.sub(r"[^a-z0-9]", "_", name.lower())
        user_id = f"rummy-dev:{username}"
        claims = {"sub": user_id, "preferred_username": username, "name": name, "groups": ["member"]}
        session = _session_row_from_tokens({"expires_in": SESSION_SECONDS}, claims)
        with closing(sqlite3.connect(DATA_DIR / "profiles.db")) as db:
            _ensure_profile(db, user_id, claims)
            _write_session(db, session, request.user_agent.string, request.remote_addr)
        response = redirect(GAME_URL)
        _set_session_cookie(response, session["session_id"], SESSION_SECONDS)
        response.headers["Cache-Control"] = "no-store"
        return response

    @static_app.get("/")
    @static_app.get("/<path:filename>")
    def static_page(filename=""):
        # The repository and local databases may contain files a static site must never serve.
        relative = Path(filename)
        if "\\" in filename or ":" in filename or any(part.startswith(".") for part in relative.parts):
            abort(404)
        path = (STATIC_ROOT / relative).resolve()
        if not path.is_relative_to(STATIC_ROOT):
            abort(404)
        if path.is_dir():
            if not request.path.endswith("/"):
                return redirect(request.path + "/")
            path /= "index.html"
        if not path.is_file():
            abort(404)
        # Browser checks are loopback-only. Keep the local game fonts and
        # omit the site's optional external typefaces from this dev response.
        if relative.as_posix() == "assets/site.css":
            styles = path.read_text(encoding="utf-8")
            styles = re.sub(r"@import url\(['\"]https://fonts\.googleapis\.com/[^'\"]*['\"]\);", "", styles)
            return Response(styles, mimetype="text/css")
        return send_file(path, max_age=0)

    def dispatch(environ, start_response):
        section = environ["PATH_INFO"].split("/", 2)[1:2]
        app = api_app if section in (["api"], ["ws"]) else static_app
        if section == ["ws"] and environ.get("HTTP_UPGRADE", "").lower() == "websocket":
            # Flask-Sock already performed the upgrade and exchanged close
            # frames. Werkzeug would append its empty HTTP 200 to the socket,
            # which Chromium interprets as an invalid WebSocket frame.
            def after_socket(status, headers, exc_info=None):
                if status.startswith("200 "):
                    try:
                        environ["werkzeug.socket"].shutdown(socket.SHUT_WR)
                    except OSError:
                        pass  # Peer already closed.
                return start_response(status, headers, exc_info)

            return app(environ, after_socket)
        return app(environ, start_response)

    return dispatch


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765, help="Listening port (0 chooses a free port)")
    parser.add_argument("--audit", action="store_true", help="Report tile permissions to check-hidden via stdout")
    parser.add_argument("--fast", action="store_true", help="Shorten bot waits in the browser checks")
    args = parser.parse_args()
    app = make_app(audit=args.audit, fast=args.fast)
    from werkzeug.serving import make_server

    with make_server("127.0.0.1", args.port, app, threaded=True) as server:
        origin = f"http://127.0.0.1:{server.server_port}"
        print(f"Spud Rummy dev stack: {origin}", flush=True)
        print(f"Play at {origin}{GAME_URL} or sign in at {origin}/__dev/login/Alice", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
