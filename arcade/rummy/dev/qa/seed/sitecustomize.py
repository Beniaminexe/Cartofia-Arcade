"""Test-only seed log for random QA runs (INBOX #38). Enabled only when QA_SEED_LOG is set.

serve.py seeds each match with secrets.randbits(64); the deal, reshuffles and first player
all follow from that seed. With QA_SEED_LOG this hook appends every match seed and every
106-tile shuffle (the deal, as a wall order) to that file. With QA_SEED as well, the match
seed is pinned to it, so a failing run can be replayed exactly. No game code changes.
"""
import json
import os
import random
import secrets

_LOG = os.environ.get("QA_SEED_LOG")

if _LOG:
    _randbits = secrets.randbits
    _shuffle = random.Random.shuffle
    _pinned = os.environ.get("QA_SEED")

    def _write(line):
        with open(_LOG, "a", encoding="utf-8") as f:
            f.write(line + "\n")

    def randbits(k):
        value = int(_pinned) if (k == 64 and _pinned) else _randbits(k)
        if k == 64:
            _write("seed %d" % value)
        return value

    def shuffle(self, x):
        _shuffle(self, x)
        if len(x) == 106:
            _write("deal " + json.dumps(list(x)))

    secrets.randbits = randbits
    random.Random.shuffle = shuffle
