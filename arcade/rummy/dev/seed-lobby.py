"""Populate only the disposable database created by check-lobby.cjs."""
import os
from pathlib import Path

from serve import local_environment

data = Path(os.environ["RUMMY_DEV_DATA_DIR"])
if not data.name.startswith("rummy-lobby-") or not (data / "profiles.db").is_file():
    raise SystemExit("Expected a running lobby check")

local_environment()
from profile_routes import _ensure_profile, _unlock_achievement
from rummy.store import PRESETS, _open

names = ["Mara", "Alex Pop", "Dani", "Luca", "Ana Maria", "Iris", "Theo", "Radu", "Mina", "Ben", "Oana"]
with _open() as db, db:
    for i, name in enumerate(names):
        slug = name.lower().replace(" ", "_")
        uid = "rummy-dev:" + slug
        _ensure_profile(db, uid, {"preferred_username": slug, "name": name})
        for n, preset in enumerate(PRESETS):
            wins = (3 - n) if not i else (8 - i if i < 3 else (i + n) % 4)
            games = (9 - n) if not i else 18 + i + n
            db.execute(
                "INSERT INTO rummy_player_stats "
                "(user_id,preset,games_played,wins,best_hand,closes,opens,breaks) VALUES (?,?,?,?,?,?,?,?)",
                (uid, preset, games, wins, 185 + n * 10 - i * 5, wins + n + 1, games - 2, 2 + n + i),
            )
    player = "rummy-dev:mara"
    db.execute("INSERT INTO rummy_achievement_totals VALUES (?,?)", (player, 6))
    for key in ("first_game", "first_open", "glued", "first_close", "first_win", "joker", "quick_win",
                "classic_win", "hand_200"):
        assert _unlock_achievement(player, "rummy_" + key, db=db)[0]
