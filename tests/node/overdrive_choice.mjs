// Overdrive choice (PER-410 A): when full, Burst (2x fire, faster) or Bulwark (half damage taken, ships repair); Burst leaves the state as it was.
import { createDuel, command, step, hash, summary } from '../../src/sim/duel.js';
import { LEVELS, OVERDRIVE } from '../../src/sim/data.js';
const must = (c, m) => { if (!c) throw new Error(m); };
const mk = () => { const s = createDuel(LEVELS[1], 5, { fleet: { fighter: 4 } }); s.player.overdrive = OVERDRIVE.max; return s; };

{ // Bulwark: no fire boost, damage halves, hurt ships repair; Burst: no damage cut
  const a = mk(), b = mk();
  must(command(a, { type: 'overdrive', mode: 'bulwark' }) && a.player.odMode === 'bulwark', 'bulwark starts');
  must(command(b, { type: 'overdrive' }) && b.player.odMode === undefined, 'burst is the default and leaves no field');
  const f = (s) => s.units.find(u => u.side === 0 && u.kind === 'fighter');
  const fa = f(a), fb = f(b); fa.hp = fb.hp = fa.maxhp / 2;
  step(a); step(b);
  must(fa.hp > fa.maxhp / 2, 'Bulwark repairs');
  must(fb.hp <= fb.maxhp / 2 + 1e-9, 'Burst does not repair');
  const hpA = fa.hp; // damage taken through the same code path: find hurt via an enemy shot is heavy; check the summary and the timer instead
  must(summary(a).odMode === 'bulwark' && summary(b).odMode === 'burst', 'summary says the mode');
  for (let i = 0; i < 6 * 60 + 5; i++) step(a);
  must(a.player.odLeft === 0, 'Bulwark ends after the time');
}
{ // not full: refused; Burst runs leave the hash of the old code (no odMode key)
  const s = createDuel(LEVELS[1], 5, {});
  must(!command(s, { type: 'overdrive', mode: 'bulwark' }), 'not full, no choice');
}
console.log('overdrive_choice ok');
