#!/usr/bin/env python3
"""Ladder simulation behind docs/23 (rank points). No dependencies: python3 tools/rank/ladder_sim.py
Skill levels are assumptions: each player is a chance to get through round 1, 2, 3 and to win the Final.
HARD = how much tougher the field gets per tier (1 = not at all)."""
import random, sys

RESULT = dict(r1=10, r2=25, r3=40, third=60, second=75, crown=110)
COST = [0, 5, 15, 25, 35, 45]  # Bronze Silver Gold Platinum Diamond Ace (Bronze doubles instead)
TIERS = ["Bronze", "Silver", "Gold", "Platinum", "Diamond", "Ace"]
SIZE, DAILY, MATCHES_PER_DAY = 400, 20, 3
SKILL = {
    "Always out in round 1": (0, 0, 0, 0), "New player": (.25, .30, .35, .10), "Learning": (.45, .45, .45, .20),
    "Evenly matched": (.667, .625, .60, .333), "Good": (.80, .75, .70, .45), "Top player": (.90, .85, .80, .60),
}
HARD = [1] * 6 if "--flat" in sys.argv else [1, 1, .95, .90, .85, .80]


def play(p, tier, rng):
    for chance, name in zip(p, ("r1", "r2", "r3")):
        if rng.random() > chance * HARD[tier]:
            return name
    return "crown" if rng.random() < p[3] * HARD[tier] else rng.choice(("second", "third"))


def points(tier, result):
    return 2 * RESULT[result] if tier == 0 else max(0, RESULT[result] - 5) if tier == 1 else RESULT[result] - COST[tier]


def season(p, matches, rng):
    score, reached = 0, {}
    for m in range(1, matches + 1):
        t = min(5, score // SIZE)
        score += points(t, play(p, t, rng)) + (DAILY if t < 3 and m % MATCHES_PER_DAY == 1 else 0)
        score = max(score, t * SIZE)  # never out of a tier you reached
        for k in range(1, 6):
            if score >= k * SIZE:
                reached.setdefault(k, m)
    return reached


for name, p in SKILL.items():
    rng, runs = random.Random(7), 1500
    got = [season(p, 120, rng) for _ in range(runs)]
    out = []
    for k in range(1, 6):
        hits = sorted(g[k] for g in got if k in g)
        if len(hits) * 2 >= runs:
            out.append(f"{TIERS[k]} {hits[len(hits) // 2]} ({100 * len(hits) // runs}%)")
    print(f"{name:22}", " · ".join(out))
