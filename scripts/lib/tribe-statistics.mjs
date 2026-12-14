import assert from "node:assert/strict";

export function wilson(successes, n) {
  if (!n) return [null, null];
  const z = 1.959963984540054,
    p = successes / n,
    d = 1 + (z * z) / n,
    center = (p + (z * z) / (2 * n)) / d,
    half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, center - half) * 100, Math.min(1, center + half) * 100];
}

export function summarizePlayers(rows, players) {
  const mean = (field) => {
    const values = rows.map((p) => p[field]).filter(Number.isFinite);
    return values.length
      ? values.reduce((a, b) => a + b, 0) / values.length
      : null;
  };
  const n = rows.length,
    victories = rows.filter((p) => p.win).length,
    sole = rows.filter((p) => p.win && p.winShare === 1).length,
    share = rows.reduce((v, p) => v + p.winShare, 0),
    scores = rows.map((p) => p.score).sort((a, b) => a - b),
    [lower, upper] = wilson(victories, n);
  assert.ok(rows.every((p) => !p.win || (p.winShare > 0 && p.winShare <= 1)));
  return {
    players,
    appearances: n,
    sole_wins: sole,
    shared_wins: victories - sole,
    win_rate_pct: n ? (100 * victories) / n : null,
    win_share_pct: n ? (100 * share) / n : null,
    equal_win_share_pct: 100 / players,
    win_wilson95_low_pct: lower,
    win_wilson95_high_pct: upper,
    objective_completion_pct: n
      ? (rows.filter((p) => p.objectiveMet).length * 100) / n
      : null,
    mean_score: n ? scores.reduce((a, b) => a + b, 0) / n : null,
    median_score: n
      ? (scores[Math.floor((n - 1) / 2)] + scores[Math.floor(n / 2)]) / 2
      : null,
    min_score: scores[0] ?? null,
    max_score: scores.at(-1) ?? null,
    normal_appearances: rows.filter((p) => p.mode === "normal").length,
    simultaneous_appearances: rows.filter((p) => p.mode === "simultaneous")
      .length,
    mean_reserve: mean("reserve"),
    mean_credits: mean("credits"),
    mean_ships: mean("ships"),
    mean_tech_value: mean("techValue"),
    mean_power_slots: mean("powerSlots"),
  };
}

export function csv(rows, fields = Object.keys(rows[0] ?? {})) {
  const cell = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  return (
    fields.map(cell).join(",") +
    "\r\n" +
    rows
      .map((row) =>
        fields
          .map((key) =>
            cell(
              typeof row[key] === "number" && !Number.isInteger(row[key])
                ? Number(row[key].toFixed(6))
                : row[key],
            ),
          )
          .join(","),
      )
      .join("\r\n") +
    "\r\n"
  );
}
