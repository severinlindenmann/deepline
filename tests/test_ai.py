"""AI chip (PER-294): level 1 mining and targeting, level 2 defence, Overdrive timing, merge hints, and the AI wishes in the hangar."""


def run_js(g, code):
    if not g.page.url.startswith('http'):
        g.open('play=1&hold=1')
    return g.js(f'(async () => {{ {code} }})()')


def test_chip_is_a_hangar_part_with_two_levels(g):
    g.open('play=1&hold=1&dev=1&at=hangar&fleet=none')
    assert g.page.locator('[data-part=ai]').count() == 1
    assert 'No AI chip' in g.page.inner_text('[data-part=ai]')
    g.js('window.__dl.run().ore = 400')
    assert g.js("window.__dl.upgrade('ai')") is True and g.js('window.__dl.run().ship.ai') == 1
    assert g.js('window.__dl.run().wish') == '', 'level 1 asks no wishes'
    assert g.js("window.__dl.upgrade('ai')") is True and g.js('window.__dl.run().ship.ai') == 2
    assert g.js('window.__dl.run().wish') != '', 'level 2 starts the wishes at once'


def test_level_1_miners_work_faster_and_flee_a_swarm(g):
    q = '''
    const m = await import('/src/sim/duel.js'); const d = await import('/src/sim/data.js');
    const ore = (ai) => { const s = m.createDuel(1, 5, { mods: { ai } }); for (let i = 0; i < 60 * 60; i++) m.step(s); return s.player.stats.ore; };
    const a = ore(0), b = ore(1);
    // a swarm drone next to a miner: with the chip the miner heads home on its own
    const s = m.createDuel(1, 5, { mods: { ai: 1 } }); const mi = s.units.find(u => u.kind === 'miner');
    const dr = { id: 999, kind: 'drone', side: 1, x: mi.x + 20, y: mi.y, vx: 0, vy: 0, hp: 12, maxhp: 12, wave: true, cd: 9, slot: 0, born: 0, face: 1, aimT: 0, lock: 0, elite: 0, fx: 0, fy: 0, flash: 0, target: 0, state: 'seek', cargo: 0, rockId: 0, mineT: 0, shield: 0, cargoKind: 'ore' };
    s.units.push(dr); const x0 = mi.x; for (let i = 0; i < 30; i++) m.step(s);
    return { a, b, fled: s.units.find(u => u.id === mi.id).x < x0 };'''
    r = run_js(g, q)
    assert r['b'] > r['a'] * 1.05, r
    assert r['fled'], r


def test_level_2_defends_and_hints_a_merge(g):
    q = '''
    const m = await import('/src/sim/duel.js');
    const s = m.createDuel(1, 5, { mods: { ai: 2 }, fleet: { fighter: 4 } });
    const mother = s.units.find(u => u.kind === 'mother'); s.t = 10;
    const dd = []; for (let i = 0; i < 4; i++) { const u = { ...s.units.find(x => x.kind === 'miner'), id: 900 + i, kind: 'drone', side: 1, x: mother.x + 60, y: mother.y + i * 6, wave: true, hp: 12, maxhp: 12 }; s.units.push(u); }
    s.player.formation = 'spear';
    for (let i = 0; i < 180; i++) m.step(s);
    const sm = m.summary(s);
    return { formation: s.player.formation, hint: sm.ai.hint, acts: sm.ai.acts, defending: sm.ai.defending };'''
    r = run_js(g, q)
    assert r['acts'] >= 1, r          # it pulled the fleet home, and gave the old formation back when the swarm was gone
    assert r['formation'] == 'spear' and 'Merge ready' in r['hint'], r


def test_level_2_fires_overdrive_into_a_crowd(g):
    q = '''
    const m = await import('/src/sim/duel.js');
    const s = m.createDuel(1, 5, { mods: { ai: 2 }, fleet: { fighter: 4 } });
    const mother = s.units.find(u => u.kind === 'mother'); s.player.overdrive = 100;
    for (let i = 0; i < 6; i++) { const u = { ...s.units.find(x => x.kind === 'miner'), id: 900 + i, kind: 'drone', side: 1, x: mother.x + 50, y: mother.y + i * 8 - 20, wave: true, hp: 99, maxhp: 99 }; s.units.push(u); }
    for (let i = 0; i < 120; i++) m.step(s);
    return { od: s.player.odLeft > 0 || s.player.overdrive < 100 };'''
    assert run_js(g, q)['od']


def test_wishes_yes_no_deal_and_six_in_one_run(g):
    q = '''
    const r = await import('/src/sim/run.js'); const d = await import('/src/sim/data.js');
    const out = { n: d.AI_WISHES.length };
    const run = r.newRun(3); run.phase = 'hangar'; run.ship.ai = 2; run.ore = 500; run.crystal = 5; run.wishGiven = false; r.grantWishes(run);
    out.first = run.wish; const ore0 = run.ore, cr0 = run.crystal;
    out.yes = r.answerWish(run, 'yes'); out.paid = (ore0 - run.ore) + (cr0 - run.crystal) > 0; out.mods1 = run.wishMods.length;
    out.deal = r.answerWish(run, 'deal'); out.mods2 = run.wishMods.length;
    out.no = r.answerWish(run, 'no'); out.sulk = run.ai.sulk; out.after = run.wish;
    out.cannotLeaveWithWish = true;
    // a whole run: two hangars with level 2 = 6 different wishes
    const run2 = r.newRun(9); run2.ship.ai = 2; const asked = [];
    for (let h = 0; h < 2; h++) { run2.phase = 'hangar'; run2.wishGiven = false; run2.jump = h + 2; run2.ore = 900; run2.crystal = 9; r.grantWishes(run2); while (run2.wish) { asked.push(run2.wish); r.answerWish(run2, 'yes'); } }
    out.asked = asked; out.mods = r.mergeMods([], run2.ship, run2.wishMods);
    return out;'''
    o = run_js(g, q)
    assert o['n'] >= 6 and o['yes'] and o['paid'] and o['mods1'] == 1 and o['deal'] and o['mods2'] == 2, o
    assert o['no'] and o['sulk'] == 2, o
    assert len(set(o['asked'])) == len(o['asked']) >= 6, o
    assert o['mods']['ai'] == 2


def test_wish_screen_in_hangar_blocks_leaving_until_answered(g):
    g.open('play=1&hold=1&dev=1&at=hangar&fleet=strong')
    assert g.page.is_visible('[data-screen=hangar]')
    g.key('3'); g.key('1')                       # open the card step, pick a card
    g.page.click('[data-hgstep="3"]'); g.page.wait_for_timeout(700)
    assert g.page.is_visible('#hg-wish') and 'ai chip' in g.page.inner_text('#wish-title').lower()
    g.shot('ai-wish')
    assert g.page.is_disabled('#hg-go'), 'cannot leave with an unanswered wish'
    answered = 0
    while g.js('window.__dl.run().wish') != '' and answered < 5:
        g.page.click('#wish-yes' if answered % 2 == 0 else '#wish-no'); answered += 1
    assert answered == 3, answered
    assert g.page.is_enabled('#hg-go')
    assert g.js('window.__dl.run().wishMods.length') >= 1
    assert g.js('JSON.parse(JSON.stringify(window.__dl.run())).ai.granted') >= 1   # wishes are plain data, saved with the run


def test_old_save_without_ai_is_migrated(g):
    q = '''const r = await import('/src/sim/run.js'); const o = r.newRun(1); delete o.ai; delete o.wishMods; delete o.wish; delete o.wishLeft; o.v = 3;
    const m = r.migrateRun(o); return { v: m.v, ai: !!m.ai, mods: Array.isArray(m.wishMods) };'''
    assert run_js(g, q) == {'v': 6, 'ai': True, 'mods': True}
