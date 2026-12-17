"""Loopback-only Cartopoly lobby fixtures. Uses serve.py's real app and schema."""
from contextlib import closing
from pathlib import Path
import re
import sqlite3
import sys

import serve


def seed():
    serve.local_environment()
    import profile_routes
    from cartopoly import store

    with closing(sqlite3.connect(serve.DATA_DIR / "profiles.db")) as db, db:
        db.executescript(store._SCHEMA)
        for i, name in enumerate(("Hazel", "Stefan", "Nova", "Ollie", "Crisp", "Poppy", "Finn", "Juno", "Maple", "Pip")):
            uid = "cartopoly-dev:" + name.lower()
            profile_routes._ensure_profile(db, uid, {"name": name, "preferred_username": name.lower()})
            if i % 3 != 1:
                db.execute("UPDATE profiles SET avatar_path=? WHERE user_id=?",
                           (("sprout", "tractor", "crown", "fries", "wedge", "sack")[i % 6] + ".svg", uid))
            for j, preset in enumerate(store.PRESETS):
                wins = (10 - i + j * 3) % 11
                db.execute("INSERT INTO cartopoly_player_stats VALUES (?,?,?,?,?,?)",
                           (uid, preset, 12 + i + j, wins, 6530 - i * 271 + j * 73,
                            215 + i * 38 + j * 74 if wins else None))
        player = "cartopoly-dev:stefan"
        db.execute("INSERT INTO cartopoly_achievement_totals VALUES (?,?,?,?)", (player, 18, 8, 7))
        for key in ("first_game", "first_title", "first_win", "first_build", "played_25", "first_trade"):
            profile_routes._unlock_achievement(player, "cartopoly_" + key, db=db)


def start(port):
    app = serve.make_app(seed=19)
    from werkzeug.serving import make_server
    from werkzeug.wrappers import Response

    # The shared site stylesheet imports external fonts. Use only its local fallbacks
    # in this check, and serve the fake profiles' avatar URLs as local crew SVGs.
    css = (serve.STATIC_ROOT / "assets/site.css").read_text(encoding="utf8")
    css = re.sub(r"@import url\(['\"]https://fonts\.googleapis\.com/[^\n]*?['\"]\);", "", css)
    artwork = Path(__file__).resolve().parents[1] / "art/pawns-v3/crew"

    def local(environ, start_response):
        path = environ["PATH_INFO"]
        if path == "/assets/site.css":
            return Response(css, mimetype="text/css")(environ, start_response)
        avatar = re.fullmatch(r"/media/profiles/avatars/([a-z]+\.svg)", path)
        if avatar and (artwork / avatar[1]).is_file():
            return Response((artwork / avatar[1]).read_bytes(), mimetype="image/svg+xml")(environ, start_response)
        return app(environ, start_response)

    with make_server("127.0.0.1", port, local, threaded=True) as server:
        print("Lobby ready", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    if sys.argv[1] == "seed":
        seed()
    else:
        start(int(sys.argv[1]))

