// The confidence score (0-100) comes from this fixed formula, never from a
// number the model writes. Each part is worth a fixed number of points.

function timeOfDeathPoints(tod) {
  if (!tod) return 0;
  if (tod.verified) return 20;
  if (tod.olderThanHistory) return 10;
  return tod.commit ? 5 : 0;
}

function attemptPoints(attempts) {
  return [15, 8, 0][attempts - 1] ?? 0;
}

function secondOpinionPoints(second) {
  if (second?.verdict === 'HOLDS' && !second.modified) return 15;
  if (second?.verdict === 'BROKEN' || second?.verdict === 'COULD_NOT_CHECK') return 0;
  return second ? 5 : 0;
}

// Returns { score, parts: [{ name, points, max }] }. An unsolved case scores 0.
export function confidence(state) {
  const solved = state.outcome === 'solved' && Boolean(state.fix);
  const parts = [
    { name: 'repro test failed before the fix', points: state.reproduced ? 20 : 0, max: 20 },
    { name: 'repro and existing tests pass on the fix', points: solved ? 30 : 0, max: 30 },
    { name: 'time of death found and verified', points: timeOfDeathPoints(state.timeOfDeath), max: 20 },
    { name: 'fix found with few attempts', points: solved ? attemptPoints(state.attempts?.length ?? 0) : 0, max: 15 },
    { name: 'second opinion could not break the fix', points: solved ? secondOpinionPoints(state.secondOpinion) : 0, max: 15 },
  ];
  const score = solved ? parts.reduce((sum, p) => sum + p.points, 0) : 0;
  return { score, parts };
}
