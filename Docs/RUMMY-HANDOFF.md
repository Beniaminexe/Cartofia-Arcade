# Spud Rummy — handoff log

Append-only. Agents write here instead of editing files they don't own. The
orchestrator reads this at every gate and marks each entry.

Format:

```
## <date> · <from lane> → <to lane or "human">
Status: open | done | rejected (why) | task
What: one sentence on what is needed.
Why: what breaks without it, with the file and line.
```

Use "human" for: a fixture you believe is wrong, a rule RULES.md doesn't
cover, or anything that changes what players see.

---

## 2026-12-15 · orchestrator → human
Status: done
What: baseline for the API suite on feature/rummy (base origin/feature/ludo aa4225d): `pytest tests/ -q` gives 522 passed, 1 skipped, 0 failed. No baseline failures.
Why: gates fail only on new failures. Note: the tests need `websocket-client`, which is not in requirements.txt; it is installed in `.venv` to match the Cartopoly venv.

## 2026-12-15 · R-RULES → human
Status: open
What: RULES.md §3 contradicts itself. Its worked example says "6 6 6, 12 13 1 and 2 2 2 shows 75 points (15 + 10 + 10 + 25 + 15)", which counts the high 1 as 25 towards the opening. The table above it, and fixture `val-high-run-one` (12 13 1 = 30), count a high 1 as 10, so that opening is 60. Which is right?
Why: formations.py follows the table and the fixtures (60); tests/test_rummy_formations.py::test_rules_example_opening_follows_the_value_table pins it. If the example is right, the table, `val-high-run-one`, `open-high-one-run` (55) and `val-joker-as-high-one` all change.

## 2026-12-15 · R-RULES → R-VALJS
Status: open
What: an empty joker map (`{}`) is treated as a map: on tiles with no joker it is `bad_request` ("a map on an intent that places no joker"), and on tiles with jokers it is `bad_request` (keys not exactly the jokers). validate.js should do the same, or we agree to treat `{}` as no map in both.
Why: RULES §2.4 doesn't say what `{}` means; the browser and server must agree (formations.py `_check_jokers_map`).

## 2026-12-15 · orchestrator → R-VALJS
Status: done
What: the empty-joker-map entry above is settled: validate.js already treats `{}` as `bad_request` in both cases, the same as formations.py. No change needed.
Why: checked by calling validate.js directly at G1.

## 2026-12-15 · orchestrator → R-VALJS
Status: rejected (not needed in wave 1)
What: after the Codex review, formations.py rejects a corrupt table formation (wrong order, a joker on an impossible face, a 1- or 2-tile formation) with `bad_request`; validate.js still trusts the formation it is given (e.g. it scores a set R7 Y7 JK(as "1") as 35).
Why: the browser only receives formations from the server, which stores them via formations.py, so a corrupt one never reaches it. Revisit if R-UI or R-NET ever builds table formations itself.

## 2026-12-15 · orchestrator → human
Status: done (misread, no change)
What: closes the R-RULES "RULES.md §3 contradicts itself" entry above. Not a contradiction: the example's 75 is the *score* (a 1 scores 25 wherever it sits); the same lay's *opening count* is 60 (a high 1 counts 10 towards an opening). formations.py already gives both; test_rummy_formations.py::test_rules_example_75_point_lay now pins 60 and 75. Proposed wording (one sentence after the §3 example, "Its opening count is 60 …") waits for the human's yes.
Why: so the next lane doesn't misread §3 the same way.

## 2026-12-15 · orchestrator → human
Status: open (deploy note)
What: the API test suite imports `websocket` (`websocket-client`), which requirements.txt doesn't list. It is installed in the rummy `.venv` (1.9.2, as in the Cartopoly venv). Not added to requirements.txt on this branch.
Why: a fresh venv from requirements.txt can't collect test_blackjack_server.py, test_cartopoly_server.py, test_game_invites.py or test_ludo_server.py (ModuleNotFoundError: websocket).

## 2026-12-15 · orchestrator → human (and every wave 2+ lane)
Status: open (deploy note)
What: the rummy `.venv` runs Python 3.13.9 (same as the Cartopoly venv), but rummy/AGENTS.md says Python 3.11. Until the human confirms the Python the production API runs, wave 2+ code stays 3.11-compatible (no 3.12+ syntax or stdlib, e.g. no `type` statements, PEP 695 generics, `itertools.batched`, f-string nesting of the same quotes).
Why: code that needs a newer Python than the server's breaks only on the server. formations.py is 3.11-compatible.

## 2026-12-15 · orchestrator → every lane
Status: done
What: closes the Python version entry above. Production runs the API in Proxmox CT 2000 (`cartofia-api.service`, `/opt/cartofia-api/.venv`) on **Python 3.11.2**. Both AGENTS.md files now say so; every gate also runs the API suite under Python 3.11 (`rummy\.venv311`, outside the repos). At this commit: 703 passed, 1 skipped under both 3.13.9 and 3.11.9.
Why: code using 3.12+ features would break only on the server.
