// The persona registry IS src/sim/personas.js (PER-332): 30+ personas (plans) and 12 scenarios (starts). Nothing is defined twice.
// This file only adds what the gate needs on top: which group a persona belongs to, and a persona per card.
export { PERSONAS, SCENARIOS, playRun } from '../../src/sim/personas.js';
import { PERSONAS } from '../../src/sim/personas.js';

// groups for reading the report: smart = the reference player, casual/idle = low click play, broken = must lose, ablation = smart minus one decision
export const groupOf = (name) => {
  const p = PERSONAS[name];
  if (!p) return 'unknown';
  if (name === 'smart') return 'smart';
  if (name === 'passive' || name === 'rush') return 'broken';
  if (name === 'idle' || name === 'boost' || name === 'phone') return 'casual';
  return p.ablate ? 'ablation' : 'style';
};
// personas that sit still on purpose: the stall detector skips them
export const QUIET = new Set(['passive']);
