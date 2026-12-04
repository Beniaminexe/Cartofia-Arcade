"""Run Cartopoly's static client and the real Cartofia API on one loopback origin."""

import argparse
from contextlib import closing
import os
from pathlib import Path
import re
import sqlite3
import sys


DEV_DIR = Path(__file__).resolve().parent
STATIC_ROOT = DEV_DIR.parents[2]
API_DIR = STATIC_ROOT.parent / "api"
DATA_DIR = Path(os.environ.get("CARTOPOLY_DEV_DATA_DIR", DEV_DIR / ".devdata"))
GAME_URL = "/arcade/cartopoly/"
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


def configure_cartopoly(fast, seed, animation_scale, harvest_fixture):
    from cartopoly import server

    server.ANIMATION_TIME_SCALE = animation_scale
    if fast:
        server.BOT_DELAY_SECONDS = 0.015
        server.POLL_SECONDS = 0.005
        server.AUCTION_SECONDS = 2
        server.TRADE_SECONDS = 5
        reset_turn = server.Room.reset_turn

        def fast_reset_turn(room, now):
            reset_turn(room, now)
            if room.turn_left is not None:
                room.turn_left = min(room.turn_left, 2)
                room.turn_deadline = now + room.turn_left

        server.Room.reset_turn = fast_reset_turn

    if seed is not None or harvest_fixture:
        real_game = server.CartopolyGame

        def seeded_game(settings, **_kwargs):
            game = real_game(settings, seed=seed if seed is not None else 9)
            if harvest_fixture:
                # Predict the opening roll without consuming it. The browser still
                # rolls through the normal socket, engine and playback queue.
                probe = real_game.from_dict(game.to_dict())
                seat = game.decision_seat
                roll = probe.apply(seat, {"type": "roll"})[0]["total"]
                spaces = game.board["spaces"]
                landing = 1 if harvest_fixture == "pass" else 0
                if harvest_fixture == "card":
                    landing = next(i for i, space in enumerate(spaces) if space.get("deck") == "tofis_pick")
                    game.state["decks"]["tofis_pick"] = [
                        next(i for i, card in enumerate(game.board["decks"]["tofis_pick"]) if card["id"] == "fryer_tasting")
                    ]
                game.state["players"][seat]["position"] = (landing - roll) % len(spaces)
            return game

        server.CartopolyGame = seeded_game


def make_app(fast=False, seed=None, animation_scale=1, harvest_fixture=None, ludo_baseline=False):
    local_environment()
    from flask import Flask, abort, redirect, request, send_file
    from api_server import app as api_app
    from auth_routes import _session_row_from_tokens, _set_session_cookie, _write_session
    from profile_routes import _ensure_profile

    configure_cartopoly(fast, seed, animation_scale, harvest_fixture)
    if grace := os.environ.get("CARTOPOLY_DEV_LOBBY_GRACE_SECONDS"):
        from cartopoly import server as cartopoly_server
        from ludo import server as ludo_server

        seconds = int(grace)
        if seconds <= 0:
            raise ValueError("CARTOPOLY_DEV_LOBBY_GRACE_SECONDS must be positive")
        cartopoly_server.LOBBY_GRACE_SECONDS = seconds
        ludo_server.manager.lobby_grace_seconds = seconds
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
        user_id = f"cartopoly-dev:{username}"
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
        if ludo_baseline and relative.parts[:2] == ("arcade", "ludo"):
            if len(relative.parts) == 2 and request.path.endswith("/"):
                relative = relative / "index.html"
            if len(relative.parts) == 3:
                fixture = DATA_DIR / "ludo-baseline" / relative.name
                if fixture.is_file():
                    return send_file(fixture, max_age=0)
        path = (STATIC_ROOT / relative).resolve()
        if not path.is_relative_to(STATIC_ROOT):
            abort(404)
        if path.is_dir():
            if not request.path.endswith("/"):
                return redirect(request.path + "/")
            path /= "index.html"
        if not path.is_file():
            abort(404)
        return send_file(path, max_age=0)

    def dispatch(environ, start_response):
        section = environ["PATH_INFO"].split("/", 2)[1:2]
        app = api_app if section in (["api"], ["ws"]) else static_app
        return app(environ, start_response)

    return dispatch


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765, help="Listening port (0 chooses a free port)")
    parser.add_argument("--fast", action="store_true", help="Shorten Cartopoly clocks for browser tests")
    parser.add_argument("--seed", type=int, help="Use deterministic matches for browser tests")
    parser.add_argument("--animation-scale", type=float, default=1, choices=(0, 0.1, 0.4, 1),
                        help="Scale movement pacing in the browser checks")
    parser.add_argument("--harvest-fixture", choices=("pass", "land", "card"),
                        help="Set up an opening move that earns a Harvest payment")
    parser.add_argument("--ludo-baseline", action="store_true", help="Serve saved Ludo client files from .devdata/ludo-baseline")
    args = parser.parse_args()
    app = make_app(args.fast, args.seed, args.animation_scale, args.harvest_fixture, args.ludo_baseline)
    from werkzeug.serving import make_server

    with make_server("127.0.0.1", args.port, app, threaded=True) as server:
        origin = f"http://127.0.0.1:{server.server_port}"
        print(f"Cartopoly dev stack: {origin}", flush=True)
        print(f"Play at {origin}{GAME_URL} or sign in at {origin}/__dev/login/Alice", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
