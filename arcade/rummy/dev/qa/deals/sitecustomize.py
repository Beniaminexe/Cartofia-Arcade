"""Test-only permutations for rare legal hands. Enabled only by controlled.cjs.
No game imports or state changes. serve.py still deals, plays and scores the match.
The normal randomly shuffled G4 / six-seat / session runs do not use this path.
"""
import os
import random
import json

if os.environ.get("QA_PERMUTATION"):
    original = random.Random.shuffle
    config = json.loads(os.environ["QA_PERMUTATION"])

    def fixture(self, tiles):
        if len(tiles) != 106 or "JK.0" not in tiles or "R1.1" not in tiles:
            return original(self, tiles)
        # Rack specification in first-player order, independent of starter RNG.
        hands = config["hands"]
        reserved = [t for row in hands for t in row] + config["draws"]
        if config.get("indicator"):
            reserved.append(config["indicator"])
        assert len(set(reserved)) == len(reserved) and set(reserved) <= set(tiles)
        pool = [t for t in tiles if t not in reserved]
        players = [h + [pool.pop() for _ in range(14 - len(h))] for h in hands]
        order = [config["indicator"]] if config.get("indicator") else []
        order.extend(t for row in zip(*players) for t in row)
        order.extend(config["draws"])  # includes the starter's extra tile
        tiles[:] = pool + order[::-1]
        assert len(tiles) == len(set(tiles)) == 106

    random.Random.shuffle = fixture
