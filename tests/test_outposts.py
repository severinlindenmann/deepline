"""Outpost network (PER-308): won sectors become outposts, link up, and send ore into later duels."""


def run_js(g, code):
    if not g.page.url.startswith('http'):
        g.open('play=1&hold=1')
    return g.js(f'(async () => {{ {code} }})()')


def test_flow_follows_links_and_choice(g):
    q = '''
    const r = await import('/src/sim/run.js');
    const run = r.newRun(3); run.phase = 'hangar';
    const mk = (id, trait, type = 'drill') => ({ id, name: id, trait, col: 1, type });
    run.outposts = [mk('a', 'quiet')];
    const one = r.outpostFlow(run);
    run.outposts = [mk('a', 'quiet'), mk('b', 'rich'), mk('c', 'nest')];
    const drill = r.outpostFlow(run);
    const okSwitch = r.setOutpost(run, 'b', 'relay'), relay = r.outpostFlow(run);
    const links = r.outpostNet(run).map(o => o.links);
    run.phase = 'map'; const blocked = r.setOutpost(run, 'b', 'drill');
    return { one, drill, relay, okSwitch, links, blocked };'''
    x = run_js(g, q)
    assert x['links'] == [1, 2, 1], x
    assert x['drill'] > x['one'] * 3 and x['relay'] > x['drill'], x
    assert x['okSwitch'] is True and x['blocked'] is False, x


def test_won_duel_makes_an_outpost_and_ore_flows_in(g):
    q = '''
    const r = await import('/src/sim/run.js'); const m = await import('/src/sim/duel.js');
    const run = r.newRun(2); const first = r.availableNodes(run)[0]; r.chooseNode(run, first.id);
    const d = r.duelSetup(run); const s0 = m.createDuel(d.level, d.seed, d.opts);
    s0.phase = 'won'; r.finishDuel(run, s0);
    const made = run.outposts.map(o => o.id), flow = r.outpostFlow(run);
    // same seed with and without the flow: more ore is mined in
    const ore = (f) => { const s = m.createDuel(1, 5, { mods: { outFlow: f } }); for (let i = 0; i < 60 * 30; i++) m.step(s); return m.summary(s); };
    const a = ore(0), b = ore(1.5);
    return { made, first: first.id, flow, aOre: a.ore, bOre: b.ore, outOre: b.outOre, shown: b.outFlow };'''
    x = run_js(g, q)
    assert x['made'] == [x['first']] and x['flow'] > 0, x
    assert 40 <= x['outOre'] <= 46 and x['bOre'] >= x['aOre'] + 30, x


def test_old_save_gets_outposts_and_the_map_and_hangar_show_them(g):
    q = '''
    const r = await import('/src/sim/run.js'); const run = r.newRun(1); run.v = 4; delete run.outposts;
    return !!r.migrateRun(run) && run.outposts.length === 0;'''
    assert run_js(g, q) is True
    g.open('play=1&hold=1&dev=1&at=hangar3&fleet=none')
    g.page.locator('[data-hgstep="2"]').click()
    assert g.page.locator('[data-ob]').count() == 6
    before = g.page.inner_text('#hg-net-flow')
    g.page.locator('[data-ob$=":relay"] >> nth=1').click()
    assert g.page.inner_text('#hg-net-flow') != before
    assert g.js("window.__dl.run().outposts[1].type") == 'relay'
