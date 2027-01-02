// Ghost League bots (PER-417): they shop a dock like a player (smart builder, random buyer, one per build style) and build
// the bot ghosts the player meets. Pure: every choice comes from a seeded rng; same run + same bot = same shopping.
import { LEAGUE, LSHIPS, LSYSTEMS, LMOTHER_KEYS, GHOST } from './data/league.js';
import { leagueCmd, newRun, openRound, mix, canBuy, autoSlot, fleetOf, pickGhost, finishRound, runOver } from './league.js';
import { cardStats, runFight, whyLine } from './leaguefight.js';
import { makeRng } from './rng.js';

// Build styles: the ships and systems each one wants, and its mothership. 'smart' wants nothing special and plays the numbers.
export const STYLES = {
  smart: { want: [], sys: ['gunnery', 'plating', 'refinery', 'ram', 'bastion', 'rearguard', 'capacitor'], mother: 'prospector' },
  wall: { want: ['bulwark', 'warden', 'mender', 'longbow', 'anvil', 'minelayer'], sys: ['bulwarks', 'medbay', 'spotter', 'bastion', 'plating', 'rearguard'], mother: 'bulwark' },
  swarm: { want: ['swarmer', 'matron', 'dart', 'fighter'], sys: ['brood', 'hive', 'afterburn', 'gunnery', 'echo', 'salvage'], mother: 'carrier' },
  lance: { want: ['lancer', 'raillancer', 'flare', 'fighter'], sys: ['chainlink', 'ram', 'spotter', 'afterburn', 'capacitor', 'bastion'], mother: 'prospector' },
  eco: { want: ['miner', 'anvil', 'raillancer', 'minelayer', 'warden'], sys: ['refinery', 'deepcore', 'bounty', 'broker', 'forge', 'plating'], mother: 'prospector' },
};
export const STYLE_KEYS = Object.keys(STYLES);
export const BUILD_STYLES = ['wall', 'swarm', 'lance', 'eco'];

// How much a ship is worth to a style: damage per second times hull, plus merge level and a bonus for wanted kinds.
export function shipValue(ship, style, systems = []) {
  const c = cardStats(ship, systems), d = LSHIPS[ship.k];
  let v = Math.sqrt((c.atk / c.rate) * (c.hull + c.armour * 4)) * 2 + d.tier;
  v += SP_VALUE[d.sp] || 0;
  if (style.want.includes(ship.k)) v += 4 + (style.want.length - style.want.indexOf(ship.k)) * 0.5;
  return v;
}
const SP_VALUE = { ore: 2, repair: 5, rally: 3, mines: 3, spawn: 3, taunt: 2, splits: 2, pierce: 2, chain: 2 };
const ROLE = { front: 0, mid: 1, back: 2 };
// Put the line in order: tanks in front (taunt, armour, big hull), guns in the middle, snipers and menders behind.
export function orderLine(run) {
  const ships = run.line.filter(Boolean);
  ships.sort((a, b) => (ROLE[LSHIPS[a.k].role] - ROLE[LSHIPS[b.k].role]) || (cardStats(b, run.systems).hull - cardStats(a, run.systems).hull) || (a.k < b.k ? -1 : 1));
  const want = run.line.length;
  run.line = [...ships, ...Array(want - ships.length).fill(null)];
}
const sysValue = (k, style, run) => { const i = style.sys.indexOf(k), kinds = LSYSTEMS[k].kind; if (i >= 0) return 10 - i; if (kinds && run && run.line.some(s => s && kinds.includes(s.k))) return 7; return kinds ? 1 : 3; };

// One round of shopping for a bot. rng decides ties and the random buyer.
export function botShop(run, styleKey = 'smart', rng = makeRng(mix(run.seed, run.round, 99))) {
  const style = STYLES[styleKey] || STYLES.smart, random = styleKey === 'random';
  for (let guard = 0; guard < 60 && run.phase === 'dock'; guard++) {
    if (run.pick) {
      const i = random ? rng.int(0, run.pick.length - 1) : (sysValue(run.pick[0], style, run) >= sysValue(run.pick[1] || run.pick[0], style, run) ? 0 : 1);
      if (run.systems.length < LEAGUE.sysSlots) { leagueCmd(run, { t: 'pick', i }); continue; }
      // full: swap out the weakest system if the pick is clearly better, else no thanks
      const vals = run.systems.map(k => random ? rng.next() : sysValue(k, style, run)), drop = vals.indexOf(Math.min(...vals));
      if (!random && sysValue(run.pick[i], style, run) > vals[drop] + 1) leagueCmd(run, { t: 'pick', i, drop }); else leagueCmd(run, { t: 'pick', i: -1 });
      continue;
    }
    if (random) {
      const can = run.dock.map((o, i) => i).filter(i => canBuy(run, i, null));
      if (can.length && rng.next() < 0.9) { leagueCmd(run, { t: 'buy', i: rng.pick(can) }); continue; }
      if (run.sysOffer && run.ore >= LEAGUE.sysCost && rng.next() < 0.3 && leagueCmd(run, { t: 'sys' })) continue;
      break;
    }
    // best offer: merge copies first, then the best new ship into an empty slot, then replace the weakest ship
    let best = null;
    run.dock.forEach((o, i) => {
      if (!o || run.ore < LEAGUE.shipCost) return;
      const slot = autoSlot(run, o.k), val = shipValue({ k: o.k, mk: 1, n: 0 }, style, run.systems);
      if (slot >= 0 && run.line[slot]) { const s = run.line[slot]; const sc = 30 + val + (s.n + 1 >= LEAGUE.need[s.mk] ? 15 : 0); if (!best || sc > best.sc) best = { i, slot, sc }; }
      else if (slot >= 0) { if (!best || val > best.sc) best = { i, slot, sc: val }; }
      else {
        const weak = run.line.reduce((w, s, j) => (s && (w < 0 || shipValue(s, style, run.systems) < shipValue(run.line[w], style, run.systems)) ? j : w), -1);
        const wv = weak >= 0 ? shipValue(run.line[weak], style, run.systems) : 99;
        if (wv + 1.5 < val && (!best || val - wv > best.sc)) best = { i, slot: weak, sc: val - wv, replace: true };
      }
    });
    const sysWorth = run.sysOffer && run.systems.length < LEAGUE.sysSlots && run.ore >= LEAGUE.sysCost && sysValue(run.sysOffer, style, run) >= 6;
    if (sysWorth && (!best || best.sc < 30) && run.round >= 4) { leagueCmd(run, { t: 'sys' }); continue; }
    if (best) { if (best.replace) leagueCmd(run, { t: 'sell', slot: best.slot }); if (leagueCmd(run, { t: 'buy', i: best.i, slot: best.slot })) continue; }
    // nothing good: reroll while ore is left and a ship could still be bought after it
    const full = run.line.every(Boolean);
    if (run.ore >= LEAGUE.reroll + (full ? LEAGUE.reroll : LEAGUE.shipCost) && run.stats.rerolls < run.round * 4 && leagueCmd(run, { t: 'reroll' })) continue;
    if (run.ore >= LEAGUE.reroll && (run.freeRolls > 0) && leagueCmd(run, { t: 'reroll' })) continue;
    break;
  }
  if (!random) orderLine(run);
  else { for (let i = run.line.length - 1; i > 0; i--) { const j = rng.int(0, i); [run.line[i], run.line[j]] = [run.line[j], run.line[i]]; } }
}

// A bot ghost for this round and these wins: a bot of a style shops the rounds up to now (no fights), a little more ore per win.
export function botGhost(round, wins, seed) {
  const rng = makeRng(mix(seed, round, wins, 77)), style = rng.pick(['smart', ...BUILD_STYLES]), mother = STYLES[style].mother || rng.pick(LMOTHER_KEYS);
  const g = newRun(mix(seed, round, wins, 78), mother);
  let extra = 0;
  for (let r = 1; r <= round; r++) {
    extra += GHOST.oreBase + GHOST.early.reduce((v, [from, x]) => r >= from ? x : v, 0) + GHOST.orePerWin * wins * (r / Math.max(1, round)); // rookie fleets in the first rounds
    const add = Math.floor(extra); extra -= add; g.ore += add;
    botShop(g, style, makeRng(mix(seed, round, wins, r)));
    if (r < round) { g.wins = Math.min(wins, Math.round(wins * r / round)); openRound(g); }
  }
  const name = GHOST.names[rng.int(0, GHOST.names.length - 1)];
  return { id: `bot-${round}-${wins}-${seed % 1000}`, round, wins, who: 'bot', style, name: name + ' (bot)', fleet: fleetOf(g, name + ' (bot)') };
}

// A whole run by a bot against bot ghosts (balance, tests): returns the run and every fight's length.
export function playLeague(seed, styleKey = 'smart', mother, pool = []) {
  const st = STYLES[styleKey] || STYLES.smart, run = newRun(seed, mother || st.mother || 'prospector'), fights = [];
  while (!runOver(run) && run.round < 40) {
    botShop(run, styleKey, makeRng(mix(seed, run.round, 5)));
    const g = pickGhost(run, pool) || botGhost(run.round, run.wins, mix(seed, run.round, 11));
    const f = runFight(fleetOf(run), g.fleet, mix(seed, run.round, 13), styleKey === 'random' ? -1 : 'auto');
    fights.push({ t: f.t, phase: f.phase });
    finishRound(run, { phase: f.phase, lost: f.sides[0].lost, ghost: g.name, who: g.who, ghostId: g.id, why: whyLine(f), t: f.t });
  }
  return { run, fights };
}
