// Events with a choice and a price, rewards, run end screens and Retry.
// Part of the game shell, split out of main.js (PER-347): shared state is S, functions other parts call are in A (src/shell/state.js).
import { hangarModulesHtml } from '../ui/modules.js';
import { S, A } from './state.js';
import { MODULES, MODULE_SLOTS, CARDS, AI_WISHES, MARK, OUTPOST, HEAT, MUTATORS, COMBAT_KINDS, SMELTER, CRAFT, MARKET } from '../sim/data.js';
import { RANKS, rankOf, heatAvailable } from '../sim/pilot.js';
import { runBranch, setBranch } from '../sim/run.js';
import { foundIn } from '../sim/branch.js';
import { takeModule, pickCard, hangarMerge, hangarBuild, hangarMergeOptions, leaveHangar, totalJumps, migrateRun, hangarUpgrade, hangarRemove, moduleBlocked, slotsFree, partCost, hangarAuto, suggestCard, buyCard, cardPrice, rerollCards, lockCard, takeRelic, relicOf, currentEvent, eventChoose, eventCanPay, answerWish, wishCost, wishAffordable, outpostNet, outpostFlow, setOutpost, motherOf, hangarBuildCost, hangarSmelt, hangarCraft, hangarCraftBlocked, marketPrice, hangarSell, hangarHire, hangarBuyShip, squadCost, shipCredits } from '../sim/run.js';
import { kv } from '../kv.js';
import { spriteDataUrl } from '../render/sprites.js';
import { eventArt } from '../ui/eventart.js';
import { hangarShip, fleetPicture } from '../ui/look.js';
import { hangarBranchHtml, codexHtml } from '../ui/branches.js';
import { evoMap, mkOf } from '../sim/branch.js';
import { $, put, sfx, save, setMode } from './core.js';
import { capNote } from '../ui/keys.js';
import { countUp } from '../ui/countup.js';
// events: a short story with a choice and a price
function renderEvent() {
  const e = currentEvent(S.run);
  $('ev-sub').textContent = `Event · jump ${S.run.jump} of ${totalJumps(S.run)}`; $('ev-title').textContent = e.name; $('ev-text').textContent = e.text; $('ev-art').src = eventArt(e.id); $('ev-art').alt = e.name;
  $('ev-choices').innerHTML = e.choices.map((c, i) => `<button class="act ev-choice ${eventCanPay(S.run, c) ? '' : 'off'}" data-ev="${i}"><b>${c.label}</b><small>${c.text}</small><kbd>${i + 1}</kbd></button>`).join('');
  $('ev-have').textContent = `You have ${S.run.ore} ore, ${S.run.crystal} crystal, ${S.run.fleet.fighter} Mk I, ${Object.entries(S.run.fleet).reduce((n, [k, v]) => n + (mkOf(k) === 2 ? v : 0), 0)} Mk II and ${Object.entries(S.run.fleet).reduce((n, [k, v]) => n + (mkOf(k) === 3 ? v : 0), 0)} Mk III.`;
  for (const b of document.querySelectorAll('[data-ev]')) b.onclick = () => eventPick(+b.dataset.ev);
}
function eventPick(i) {
  if (eventChoose(S.run, i)) { sfx.play('upgrade'); save(); A.enter(); } else { sfx.play('nope'); A.nudge(null, document.querySelector(`[data-ev="${i}"]`)); }
}
for (const b of document.querySelectorAll('[data-hgstep]')) b.onclick = () => A.hangarStep(+b.dataset.hgstep);
$('hg-next').onclick = () => A.hangarStep(+document.querySelector('.hangar').dataset.step + 1);
function hangarRefresh() {
  const f = S.run.fleet, mo = hangarMergeOptions(S.run);
  $('hg-fleet').innerHTML = COMBAT_KINDS.filter(k => k === 'fighter' || f[k] > 0 || motherOf(S.run).ships.includes(k)).map(k => `<div class="mk ${k}" title="${MARK[k] || A.NAMES[k]}"><img src="${spriteDataUrl(k, 3)}" alt=""><b>${f[k] || 0}</b><span>${MARK[k] || A.NAMES[k]}</span></div>`).join('');
  $('hg-res').innerHTML = `<div><b style="color:var(--ore)">${S.run.ore} ore</b><span>pays for ships and upgrades</span></div><div><b style="color:var(--gold)">${S.run.crystal} crystal</b><span>${motherOf(S.run).alloy ? 'for Hooks and other specials' : 'needed to merge into Mk III'}</span></div>`
    + (motherOf(S.run).alloy ? `<div><b style="color:#9fd3ff">${S.run.alloy || 0} alloy</b><span>Mk III costs ${motherOf(S.run).mk3 || SMELTER.mk3}, parts are paid in alloy</span></div><button class="smelt" id="hg-smelt" title="The Smelter: ${SMELTER.ore} ore make 1 alloy">Smelter: ${SMELTER.batch * SMELTER.ore} ore to ${SMELTER.batch} alloy</button>` : '');
  if ($('hg-smelt')) { $('hg-smelt').classList.toggle('off', S.run.ore < SMELTER.batch * SMELTER.ore); $('hg-smelt').onclick = () => { if (hangarSmelt(S.run)) { sfx.play('upgrade'); hangarRefresh(); save(); } else { sfx.play('nope'); A.nudge('hg-smelt'); } }; }
  if (!$('hg-ship').firstChild) $('hg-ship').innerHTML = hangarShip();
  $('hg-parts').innerHTML = hangarModulesHtml(S.run, S.swap || '');
  if (S.run.scrap !== undefined) { // Scrapper (PER-341): the crafting bench sits with the parts, so it shows on every screen size
    const why = { scrap: 'not enough scrap', ore: 'not enough ore', alloy: 'not enough alloy', made: 'made for this run' };
    $('hg-parts').insertAdjacentHTML('beforeend', `<div class="craft-head"><b>${S.run.scrap} scrap</b> · ${S.run.alloy || 0} alloy · crafting bench</div>` + ['press', 'plating', 'overclock'].map(id => { const R = CRAFT[id], b = hangarCraftBlocked(S.run, id);
      const cost = [R.scrap && R.scrap + ' scrap', R.ore && R.ore + ' ore', R.alloy && id !== 'press' && R.alloy + ' alloy'].filter(Boolean).join(' + ');
      return `<button class="part craft ${b === 'made' ? 'max' : b ? 'off' : ''}" data-craft="${id}" title="${R.text}"><small>${R.name}</small><b>${R.text}</b><em>${b === 'made' ? why.made : cost + (b ? ' · ' + why[b] : '')}</em></button>`; }).join(''));
    for (const b of document.querySelectorAll('[data-craft]')) b.onclick = () => { if (hangarCraft(S.run, b.dataset.craft)) { sfx.play('upgrade'); hangarRefresh(); save(); } else { sfx.play('nope'); A.nudge(null, b); } };
  }
  { // Guild and Market sectors (PER-342): sell ore for credits, buy ships, hire an escort squad for the next duel
    const px = marketPrice(S.run), guild = !!motherOf(S.run).market, cr = S.run.credits || 0;
    if (px || guild || cr || S.run.hired) {
      const sell = Math.min(MARKET.sell, Math.floor(S.run.ore)), btn = (id, name, text, cost, off) => `<button class="part craft ${off ? 'off' : ''}" data-mk="${id}" title="${text}"><small>${name}</small><b>${text}</b><em>${cost}</em></button>`;
      $('hg-parts').insertAdjacentHTML('beforeend', `<div class="craft-head"><b>${cr} credits</b> · ${px ? `ore sells here at x${px.toFixed(2)}` : 'no market in this sector'}${S.run.hired ? ` · ${S.run.hired} hired ships wait` : ''} · market</div>`
        + btn('sell', 'Sell ore', px ? `${sell} ore for ${Math.round(sell * px * MARKET.rate)} credits` : 'Nobody buys ore here', `${MARKET.sell} ore a click`, !px || sell < 1)
        + btn('hire', 'Hire a squad', `${MARKET.squad.n} mercenaries fight for you in the next duel only`, `${squadCost(S.run)} credits`, cr < squadCost(S.run) || S.run.hired >= 2 * MARKET.squad.n)
        + (guild ? motherOf(S.run).ships.filter(k => COMBAT_KINDS.includes(k)).map(k => btn('buy:' + k, 'Buy ' + A.NAMES[k], `A ${A.NAMES[k]} joins your fleet`, `${shipCredits(k)} credits`, cr < shipCredits(k))).join('') : ''));
      for (const b of document.querySelectorAll('[data-mk]')) b.onclick = () => { const id = b.dataset.mk, ok = id === 'sell' ? hangarSell(S.run) : id === 'hire' ? hangarHire(S.run) : hangarBuyShip(S.run, id.slice(4)); if (ok) { sfx.play('upgrade'); hangarRefresh(); save(); } else { sfx.play('nope'); A.nudge(null, b); } };
    }
  }
  for (const b of document.querySelectorAll('[data-part]')) b.onclick = () => { // PER-324: a free slot takes the module at once; with all slots full the click picks it and the slots offer "Replace"
    const id = b.dataset.part;
    if (moduleBlocked(S.run, id) || (partCost(S.run, id) ?? 1e9) > S.run.ore) { sfx.play('nope'); A.nudge(null, b); return; }
    if (slotsFree(S.run) < 1) { S.swap = S.swap === id ? '' : id; hangarRefresh(); return; }
    if (hangarUpgrade(S.run, id)) { sfx.play('upgrade'); S.swap = ''; hangarRefresh(); save(); }
  };
  for (const b of document.querySelectorAll('[data-replace]')) b.onclick = () => { if (S.swap && hangarUpgrade(S.run, S.swap, b.dataset.replace)) { sfx.play('upgrade'); S.swap = ''; hangarRefresh(); save(); } else { sfx.play('nope'); A.nudge(null, b); } };
  for (const b of document.querySelectorAll('[data-take]')) b.onclick = () => { if (hangarRemove(S.run, b.dataset.take)) { sfx.play('formation'); hangarRefresh(); save(); } };
  const net = outpostNet(S.run);
  $('hg-net-flow').textContent = `${outpostFlow(S.run).toFixed(1)} ore per second in every duel`;
  $('hg-net').innerHTML = net.map(o => `<div class="ob"><span>${o.name}<small> ${o.links} link${o.links === 1 ? '' : 's'} · ${o.flow.toFixed(1)}/s</small></span>` + ['drill', 'relay'].map(t => `<button class="${o.type === t ? 'on' : ''}" data-ob="${o.id}:${t}" title="${OUTPOST[t].text}">${OUTPOST[t].name}</button>`).join('') + '</div>').join('');
  for (const b of document.querySelectorAll('[data-ob]')) b.onclick = () => { const [id, t] = b.dataset.ob.split(':'); if (setOutpost(S.run, id, t)) { sfx.play('upgrade'); hangarRefresh(); save(); } };
  $('hg-merge').classList.toggle('off', !mo.length);
  { // PER-322: what Merge makes now (the chosen Mk II branch, a Mk III or its evolution), the three branch cards and the codex
    const last = mo[mo.length - 1], evo = evoMap(S.run.cards, S.run.ship), to = last ? evo[last.to] || last.to : '';
    const cost = last && last.crystal ? (motherOf(S.run).alloy ? ` and ${motherOf(S.run).mk3 || SMELTER.mk3} alloy` : ' and 1 crystal') : '';
    $('hg-merge-what').textContent = last ? (last.to === 'fighter' ? '3 Swarmlings into a Mk I' : `${last.n || 2} ${MARK[last.from] || last.from}${cost} into a ${MARK[to] || to}`) : 'need 2 of a kind';
    const br = runBranch(S.run), codex = [...new Set([...foundIn(S.pilot.codex), ...(S.run.found || [])])];
    $('hg-branch').innerHTML = hangarBranchHtml(br, hangarMergeOptions(S.run, br).some(m => m.branch), codex);
    $('hg-codex').innerHTML = codexHtml(codex, evo);
    for (const b of document.querySelectorAll('[data-hgbranch]')) b.onclick = () => {
      const k = b.dataset.hgbranch, now = hangarMergeOptions(S.run, k).some(m => m.branch === k);
      if (now ? hangarMerge(S.run, k) : setBranch(S.run, k)) { S.run.branchAsked = true; sfx.play(now ? 'merge' : 'upgrade'); hangarRefresh(); save(); } else { sfx.play('nope'); A.nudge(null, b); }
    };
  }
  const bc = hangarBuildCost(S.run); put('hg-build-name', A.NAMES[motherOf(S.run).main], 'textContent');
  $('hg-ore').textContent = `${bc} ore`;
  $('hg-build').classList.toggle('off', S.run.ore < bc);
}
const costText = (c) => [c.ore && c.ore + ' ore', c.crystal && c.crystal + ' crystal'].filter(Boolean).join(' + ');
function renderWish() {
  const w = S.run.wish && AI_WISHES.find(x => x.id === S.run.wish), box = $('hg-wish');
  if (box.parentElement !== document.body) document.body.appendChild(box); // PER-317: a dialog over the hangar, outside its clipped panel
  box.hidden = !w;
  if (!w) return;
  $('wish-title').textContent = `Message from your AI chip · ${w.name}`;
  $('wish-say').textContent = `“${w.say}”`;
  const y = wishCost(S.run, w.id), d = wishCost(S.run, w.id, true);
  $('wish-yes').innerHTML = `<b>Give ${costText(y)}</b><small>${w.yesText}</small>`; $('wish-yes').classList.toggle('off', !wishAffordable(S.run));
  $('wish-deal').innerHTML = `<b>Offer ${costText(d)}</b><small>${w.dealText}</small>`; $('wish-deal').classList.toggle('off', !wishAffordable(S.run, true));
}
function wishAnswer(c) {
  const text = { yes: 'Your AI is pleased and works for you.', deal: '“Fine.” It takes the smaller deal.', no: 'The AI sulks and works 25 % slower for 2 sectors.' }[c];
  if (answerWish(S.run, c)) { sfx.play(c === 'no' ? 'nope' : 'upgrade'); A.toast(text); hangarRefresh(); renderWish(); syncReward(); save(); } else { sfx.play('nope'); A.nudge(c === 'yes' ? 'wish-yes' : 'wish-deal'); }
}
$('wish-yes').onclick = () => wishAnswer('yes'); $('wish-deal').onclick = () => wishAnswer('deal'); $('wish-no').onclick = () => wishAnswer('no');
function syncReward() {
  renderWish();
  $('hg-go').disabled = !S.run.offerPicked || !!S.run.wish;
  { const lab = !S.run.offerPicked ? 'Pick a card' : S.run.wish ? 'Answer your AI first' : 'Next sector', b = $('hg-go');
    if (b.dataset.lab !== lab) { b.dataset.lab = lab; b.innerHTML = lab === 'Next sector' ? lab + ' <kbd data-kbd="next"></kbd>' : lab; A.fillCaps(); } }
  $('hg-pick').textContent = S.run.shop ? 'Trade post: buy cards for ore (as many as you can pay)' : !S.run.offer.length ? 'Your fleet is ready' : S.run.offerPicked ? (S.run.wish ? 'Card chosen. Your AI is waiting for an answer.' : 'Card chosen. Your fleet is ready.') : 'Choose one card for the rest of the run';
  $('map-cards2').innerHTML = A.chips(S.run.cards, S.run.relics);
  $('rewards').closest('.sec').classList.toggle('done', !!S.run.offerPicked);
  if (!S.run.shop) for (const b of document.querySelectorAll('[data-r]')) { b.disabled = S.run.offerPicked; b.style.pointerEvents = S.run.offerPicked ? 'none' : ''; if (S.run.offerPicked) b.style.opacity = b.classList.contains('picked') ? 1 : 0.35; }
  else for (const b of document.querySelectorAll('[data-r]')) { const id = S.run.offer[+b.dataset.r], sold = S.run.sold.includes(id); b.classList.toggle('off', !sold && S.run.ore < cardPrice(id)); b.style.opacity = sold ? 0.4 : ''; }
}
function chooseReward(i) {
  if (S.run.shop) { const b = document.querySelector(`[data-r="${i}"]`); if (buyCard(S.run, i)) { sfx.play('card'); hangarRefresh(); A.renderRewards(); save(); } else { sfx.play('nope'); A.nudge(null, b); } return; }
  if (!pickCard(S.run, i)) return;
  sfx.play('card');
  for (const b of document.querySelectorAll('[data-r]')) b.classList.toggle('picked', +b.dataset.r === i);
  syncReward(); A.renderCardBar(); A.hangarStep(3); save();
  try { const a = JSON.parse(kv.get('deepline.runs') || '[]'); if (a.length) { a[a.length - 1].reward = CARDS.find(c => c.id === S.run.cards[S.run.cards.length - 1]).name; kv.set('deepline.runs', JSON.stringify(a)); } } catch (e) { /* ignore */ }
}
// PER-323: reroll the offer for ore, lock a card for the next hangar, take a relic (-1 leaves both)
function cardReroll() {
  if (rerollCards(S.run)) { sfx.play('card'); hangarRefresh(); A.renderRewards(); save(); } else { sfx.play('nope'); A.nudge('hg-reroll'); }
}
function cardLock(i) {
  if (lockCard(S.run, i)) { sfx.play('upgrade'); A.renderRewards(); save(); }
}
function relicPick(i) {
  if (i < 0) { if (!takeRelic(S.run, -1)) return; A.toast('You leave the relics behind.'); }
  else { const id = S.run.relicOffer[i]; if (!takeRelic(S.run, i)) return; sfx.play('upgrade'); A.toast(`Relic taken: ${relicOf(id).name}.`); }
  A.renderCardBar(); syncReward(); save();
}
function modulePick(i) {
  const run = S.run, id = (run.moduleOffer || [])[i], swap = (run.modules || []).length >= MODULE_SLOTS ? run.modules[run.modules.length - 1] : '';
  if (i < 0) { if (!takeModule(run, -1)) return; A.toast('You leave the modules behind.'); }
  else { if (!takeModule(run, i, swap)) return; sfx.play('upgrade'); A.toast(`Module fitted: ${MODULES[id].name}.`); }
  A.renderCardBar(); syncReward(); hangarRefresh(); save();
}
function hangarAct(what) {
  let ok = what === 'merge' ? hangarMerge(S.run) : what === 'build' ? hangarBuild(S.run) : false;
  if (what === 'auto') { ok = hangarAuto(S.run); if (ok && !S.run.offerPicked && !S.run.shop) chooseReward(suggestCard(S.run)); if (ok) { A.renderHangar(); sfx.play('upgrade'); save(); } return; }
  if (ok) { sfx.play(what === 'merge' ? 'merge' : 'launch'); hangarRefresh(); save(); } else { sfx.play('nope'); A.nudge(what === 'merge' ? 'hg-merge' : 'hg-build'); }
}
function leave() { if (leaveHangar(S.run)) { save(); A.enter(); } }
function runEnd(won) {
  A.hallSave(); A.sendGhost();
  const s = S.run.stats, box = won ? $('won-stats') : $('lost-stats');
  const last = S.run.history[S.run.history.length - 1];
  $(won ? 'won-fleet' : 'lost-fleet').innerHTML = fleetPicture(S.run.fleet, motherOf(S.run).look);
  box.innerHTML = [['Run time', A.fmt(s.time), s.time, 'time'], ['Sectors won', s.duels, s.duels, ''], ['Ships lost', s.lost, s.lost, '']].map(([k, v, n, f]) => `<div><span>${k}</span><b data-n="${+n || 0}" data-fmt="${f}">${v}</b></div>`).join('');
  countUp(box);
  const ru = S.run.rankUp ? RANKS.find(x => x.rank === S.run.rankUp) : null;
  $(won ? 'won-rank' : 'lost-rank').innerHTML = '<span class="saved">Run saved.</span> ' + (S.run.xpGained ? `Pilot xp +${S.run.xpGained}${S.run.heat ? ` (${HEAT[S.run.heat].name}${S.run.mutator ? ', ' + MUTATORS[S.run.mutator].name : ''})` : ''}. ` : '') + (S.run.coresGained ? `Data cores +${S.run.coresGained} (${S.pilot.cores} to spend in the Pilot file). ` : '') + (ru ? `<b>New rank: ${ru.name}.</b> ${ru.unlock}` : `Rank ${rankOf(S.pilot.xp).name}, ${S.pilot.xp} xp.`);
  if (!won) $('lost-tip').textContent = s.merged === 0 ? 'Merge early: one heavy fighter beats two small ones.' : s.lost > 8 ? `Recall the miners${capNote('recall')} when a swarm comes near them, and again to send them back.` : 'Kill the hive harvesters first: fewer drones later.';
  if (won) { const nx = Math.min(HEAT.length - 1, (S.run.heat || 0) + 1), can = nx > (S.run.heat || 0) && nx <= heatAvailable(S.pilot, HEAT.length); $('won-harder').hidden = !can; $('won-harder').textContent = can ? `Again, harder: ${HEAT[nx].name}` : ''; if (can) $('won-hard-text').textContent = HEAT[nx].text; $('won-hard-text').hidden = !can; }
  if (won) $('won-cards').innerHTML = A.chips(S.run.cards, S.run.relics); else $('lost-sub').textContent = `Lost in ${last ? last.name : 'the dark'} · jump ${S.run.jump + 1} of ${totalJumps(S.run)}`;
  if (!won) { const snap = S.retrySnap && JSON.parse(S.retrySnap); $('lost-retry').hidden = !(snap && snap.jump === 0) || !!(S.run.daily && S.run.daily.counts); } // the daily's first try has no retry
  A.shareShow(won ? 'won-share' : 'lost-share');
  // PER-358: one gold button per screen: New run is gold when it is the only way on (no Retry, no Harder)
  for (const b of document.querySelectorAll(`[data-screen=${won ? 'runwon' : 'runlost'}] [data-again]`)) b.classList.toggle('alt', !$(won ? 'won-harder' : 'lost-retry').hidden);
  setMode(won ? 'runwon' : 'runlost');
}
$('lost-retry').onclick = () => { if (!S.retrySnap) return; S.run = migrateRun(JSON.parse(S.retrySnap)); save(); A.enter(); };

Object.assign(A, { renderEvent, eventPick, hangarRefresh, syncReward, chooseReward, hangarAct, leave, runEnd, cardReroll, cardLock, relicPick, modulePick });
