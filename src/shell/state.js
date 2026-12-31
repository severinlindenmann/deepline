// Shared state of the game shell (PER-347). S holds what main.js kept in module variables (sim, mode, run, ...);
// A holds the functions one part of the shell calls in another, so the parts import no cycles (each registers its own at its end).
export const S = {};
export const A = {};
