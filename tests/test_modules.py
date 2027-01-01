"""Mothership modules (PER-324): 3 slots in the hangar, swap when full, take out, save and resume, old saves, the module changes the duel."""

SET_ORE = "(() => { window.__dl.run().ore = 999; })()"


def test_three_slots_then_swap_then_take_out(g):
    g.open('dev=1&at=hangar&fleet=none&seed=2&hold=1')
    g.js(SET_ORE)
    g.js("() => { const d = document.getElementById('dev'); if (d) d.style.display = 'none'; }")  # PER-405: the dev panel sat over the modules in the new hangar layout
    assert g.page.locator('.mslot').count() == 3 and g.page.locator('.mslot.empty').count() == 3
    for m in ('hull', 'flak', 'yard'):
        g.page.click(f'[data-part={m}]')
    assert g.js('window.__dl.run().modules') == ['hull', 'flak', 'yard']
    assert g.page.locator('.mslot.empty').count() == 0
    # slots full: a click on another module picks it, the slots then offer "Replace"
    g.page.click('[data-part=cloak]')
    assert g.js('window.__dl.run().modules') == ['hull', 'flak', 'yard'], 'picking only arms it'
    assert g.page.locator('[data-part=cloak].armed').count() == 1 and g.page.locator('[data-replace]').count() == 3
    g.shot('modules-swap')
    g.page.click('[data-replace=yard]')
    assert g.js('window.__dl.run().modules') == ['hull', 'flak', 'cloak']
    assert g.page.locator('[data-replace]').count() == 0 and g.page.locator('[data-take]').count() == 3
    ore = g.js('window.__dl.run().ore')
    g.page.click('[data-take=flak]')
    assert g.js('window.__dl.run().modules') == ['hull', 'cloak'] and g.js('window.__dl.run().ore') == ore, 'taking out refunds nothing and costs nothing'
    assert g.page.locator('.mslot.empty').count() == 1
    g.page.click('[data-part=cloak]')     # already fitted: nothing happens
    assert g.js('window.__dl.run().modules') == ['hull', 'cloak']


def test_modules_survive_a_save_and_the_inventory_lists_them(g):
    g.open('dev=1&at=hangar&fleet=none&seed=2&hold=1')
    g.js(SET_ORE)
    g.page.click('[data-part=laser]'); g.page.click('[data-part=tractor]')
    again = g.js("(async () => { const R = await import('/src/sim/run.js'); return R.migrateRun(JSON.parse(JSON.stringify(window.__dl.run()))).modules; })()")
    assert again == ['laser', 'tractor'], 'a saved run keeps its modules'
    names = g.js("(async () => { const o = await import('/src/ui/modules.js'); return o.moduleSlots(window.__dl.run()).map(s => s.name); })()")
    assert names == ['Heavy laser', 'Tractor beam', 'Empty slot'], names


def test_an_old_save_gets_its_parts_as_modules(g):
    g.open('hold=1')
    out = g.js("""(async () => { const R = await import('/src/sim/run.js'); const r = R.newRun(5); delete r.modules; r.v = 8; r.ship = { laser: 2, hull: 1, ai: 0, field: 3 };
      const m = R.migrateRun(JSON.parse(JSON.stringify(r))); return { v: m.v, modules: m.modules, ship: m.ship }; })()""")
    assert out['v'] == 9 and sorted(out['modules']) == ['field', 'hull', 'laser'] and out['ship']['field'] == 3 and out['ship']['laser'] == 2, out


def test_the_cloak_module_reaches_the_duel(g):
    g.open('dev=1&at=hangar&fleet=none&seed=2&hold=1')
    g.js(SET_ORE)
    g.page.click('[data-part=cloak]'); g.page.click('[data-part=hull]')
    g.key('3'); g.key('1'); g.page.click('#hg-go')
    g.page.click('.mcol.now .node:not([disabled]) >> nth=0')
    assert g.js('window.__dl.mode()') == 'play'
    assert g.js('window.__dl.run().modules') == ['cloak', 'hull']
    hp = next(u['hp'] for u in g.js('window.__dl.units()') if u['kind'] == 'mother')
    assert hp >= 420 * 1.5 - 1, f'the hull module reaches the duel: {hp}'


def test_fleet_and_modules_stay_after_the_card_pick(g):
    """PER-359: a first-time playtest picked the card first; then the fleet, merge and module column vanished and the ore could not be spent."""
    g.open('dev=1&at=hangar&fleet=none&seed=2&hold=1')
    g.js(SET_ORE)
    g.page.click('[data-r="0"]')
    assert g.js('window.__dl.run().offerPicked')
    assert g.page.locator('.mslot').first.is_visible(), 'module slots still shown after the card pick'
    g.page.click('[data-part=hull]')
    assert g.js('window.__dl.run().modules') == ['hull'], 'a module can still be fitted after the card pick'
