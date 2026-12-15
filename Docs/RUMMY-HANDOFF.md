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
