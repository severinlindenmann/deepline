"""PER-298: the six DarkOrbit picks: formations, lock-on lines, Overdrive ring, repair drones, elite drones, pilot rank."""
import json

STRONG = 'dev=1&at=s2&fleet=strong&hold=1&seed=4'


def fighters(g):
    return [u for u in g.js('window.__dl.units()') if u['side'] == 0 and u['kind'] not in ('miner', 'mother')]  # every fleet ship (PER-322: branches too)


def mother(g):
    return next(u for u in g.js('window.__dl.units()') if u['kind'] == 'mother')


# ---------- formations ----------
def test_formation_buttons_and_keys_switch_the_formation(g):
    g.open('play=1&hold=1&seed=5')
    assert g.state()['formation'] == 'wall'
    g.page.click('[data-form=spear]')
    assert g.state()['formation'] == 'spear'
    g.step(0.2)
    assert 'on' in g.page.get_attribute('[data-form=spear]', 'class')
    g.key('3')
    assert g.state()['formation'] == 'ring'
    g.key('1')
    assert g.state()['formation'] == 'wall'
    assert not g.cmd(type='formation', key='wall'), 'the same formation again does nothing'
    assert not g.cmd(type='formation', key='circle'), 'an unknown formation does nothing'


def line_fighters(g):
    # PER-407: Bulwark (vanguard) and Swarmer (roam) ships leave the formation on purpose to fight; the shapes are read off the rest
    return [u for u in fighters(g) if not u['kind'].startswith(('bulwark', 'swarmer', 'warden', 'citadel', 'matron', 'hornet'))]


def test_formations_make_different_shapes(g):
    g.open(STRONG)
    g.key('1'); g.click_world(300, 180); g.step(14)
    f = line_fighters(g)
    xs, ys = [u['x'] for u in f], [u['y'] for u in f]
    assert max(ys) - min(ys) > 30 and max(xs) - min(xs) < 30, f'Wall is a line across the way: x {min(xs)}-{max(xs)} y {min(ys)}-{max(ys)}'
    g.key('2'); g.step(10)
    f = line_fighters(g)
    xs, ys = [u['x'] for u in f], [u['y'] for u in f]
    assert max(xs) - min(xs) > 20, 'Spear is an arrow head: it has depth'
    g.key('3'); g.step(10)
    m = mother(g)
    for u in line_fighters(g):
        assert ((u['x'] - m['x']) ** 2 + (u['y'] - m['y']) ** 2) ** 0.5 < 75, 'Ring stays around the mothership'
    g.shot('formation-ring')


def test_formation_numbers_are_a_trade_off(g):
    g.open('hold=1')
    f = g.js("import('/src/sim/data.js').then(d => d.FORMATIONS)")
    assert f['spear']['dmg'] > f['wall']['dmg'] and f['spear']['taken'] > f['wall']['taken'], 'Spear hits harder and takes more'
    assert f['ring']['taken'] < f['wall']['taken'] < f['spear']['taken'], 'Ring is the toughest'
    assert not f['ring'].get('leash') and not f['wall'].get('leash'), 'the leash is part of the stance now (STANCES)'


def test_ring_guards_and_ignores_far_orders(g):
    g.open(STRONG)
    g.key('3'); g.click_world(540, 180); g.step(12)
    m = mother(g)
    assert all(abs(u['x'] - m['x']) < 80 for u in fighters(g)), 'the ring does not leave for a far order'


def test_spear_hurts_more_and_costs_more(g):
    """Same fleet, same seed, same far order: Spear kills faster but loses more ships than Wall."""
    res = {}
    for key in ('1', '2'):
        g.open('dev=1&at=s2&fleet=strong&hold=1&seed=6')
        g.key(key); g.click_world(520, 180); s = g.step(40)
        res[key] = (s['stats']['kills'], s['stats']['lost'], s['coreHp'])
    assert res['2'][2] <= res['1'][2] or res['2'][0] >= res['1'][0], res
    assert res['2'][1] >= res['1'][1] or res['2'][2] == 0, f'Spear takes more damage (unless it already broke the core): {res}'


def test_autopilot_picks_ring_at_home_and_wall_on_the_way_out(g):
    g.open('play=1&hold=1&seed=5')
    g.key('a'); s = g.step(2)
    assert s['formation'] == 'ring'
    seen = set()
    for _ in range(90):
        s = g.step(1); seen.add(s['formation'])
    assert 'wall' in seen, 'the autopilot goes out in Wall'
    assert 'spear' not in seen, 'Spear is the player\'s call (PER-318)'


def test_player_formation_stays_until_the_situation_changes(g):
    g.open('play=1&hold=1&seed=5')
    g.key('a'); g.step(2); g.key('2')
    s = g.step(3)
    assert s['formation'] == 'spear', 'the autopilot does not undo your pick at once'


def test_formation_runs_are_deterministic(g):
    h = []
    for _ in range(2):
        g.open('play=1&hold=1&seed=9&bot=smart')
        g.cmd(type='formation', key='spear'); g.step(30); g.cmd(type='formation', key='ring'); g.step(30)
        h.append(g.js('window.__dl.hash()'))
    assert h[0] == h[1]


# ---------- lock-on ----------
def test_ships_lock_on_to_what_they_shoot(g):
    g.open(STRONG)
    g.click_world(500, 180)
    seen = False
    for _ in range(30):
        g.step(1)
        u = g.js('window.__dl.units()')
        ids = {x['id'] for x in u if x['side'] == 1}
        if any(x['lock'] in ids and x['lock'] for x in u if x['side'] == 0):
            seen = True; break
    assert seen, 'a fighter locked on an enemy'
    g.shot('lock-on')


# ---------- Overdrive ring ----------
def test_overdrive_ring_fills_then_runs(g):
    g.open('play=1&hold=1&seed=5')
    g.step(5)
    assert not g.page.inner_text('#od-sub').startswith('ready')
    p0 = int(g.js("getComputedStyle(document.getElementById('od-ring')).getPropertyValue('--p')"))
    g.step(20)
    p1 = int(g.js("getComputedStyle(document.getElementById('od-ring')).getPropertyValue('--p')"))
    assert p1 > p0, 'the ring fills while Overdrive charges'
    g.js('window.__dl.cmd({type: "auto", key: "all", on: false})')
    g.key('`'); g.key('u'); g.step(0.2)
    assert g.page.inner_text('#od-sub').startswith('ready') and 'ready' in g.page.get_attribute('#b-od', 'class')
    g.key(' '); g.step(1)
    assert 'run' in g.page.get_attribute('#b-od', 'class') and 's left' in g.page.inner_text('#od-sub')
    g.shot('overdrive-ring')


# ---------- repair drones ----------
def test_repair_drones_come_with_field_level_3_and_mend_far_ships(g):
    g.open(STRONG)
    g.step(0.1)
    assert g.state()['rdrones'] == 2
    g.click_world(215, 180); g.step(10)                       # the fleet stands outside the repair field, inside the drones' reach
    g.js("window.__dl.damage('lancer', 0.5)")  # PER-322: the strong preset's Mk II are Lancers
    hp0 = sum(u['hp'] for u in fighters(g) if u['kind'] == 'lancer')
    healing = False
    for _ in range(40):
        g.step(0.25)
        if any(d['healing'] and d['target'] for d in g.js('window.__dl.rdrones()')): healing = True; break
    assert healing, 'a repair drone flew out and is mending a ship'
    g.step(6)
    assert sum(u['hp'] for u in fighters(g) if u['kind'] == 'lancer') > hp0
    g.shot('repair-drones')


def test_no_repair_drones_below_field_level_3(g):
    g.open('dev=1&at=s2&fleet=auto&hold=1&seed=4')
    g.step(1)
    assert g.state()['rdrones'] == 0


def test_hangar_fits_the_repair_drones_module(g):
    g.open('dev=1&at=hangar3&fleet=strong&hold=1&seed=2')
    g.js("(() => { const r = window.__dl.run(); r.modules = []; r.ore = 500; })()")
    assert g.js('window.__dl.upgrade("field")') and g.js('window.__dl.run()')['ship']['field'] == 3
    assert 'two drones' in g.page.inner_text('[data-part=field]')


# ---------- elite drones ----------
def test_elites_come_later_and_more_in_the_boss(g):
    g.open('hold=1')
    lv = g.js("import('/src/sim/data.js').then(d => [1, 2, 3, 4].map(j => d.sectorLevel({ id: 'x', name: 'x', trait: 'rich', seed: 1, boss: j === 4 }, j).hive.elite))")
    assert lv[0] == {'amber': 0, 'violet': 0}, 'no elites in the first sector'
    assert lv[1]['amber'] > 0 and lv[1]['violet'] == 0, 'amber from sector 2'
    assert lv[2]['violet'] > 0, 'violet from sector 3'
    assert lv[3]['amber'] > lv[2]['amber'], 'the boss brings the most'


def test_elite_drones_are_tougher_and_pay_a_bounty(g):
    g.open('dev=1&at=boss&fleet=strong&hold=1&seed=3&bot=smart')
    seen = 0; s = {}
    for _ in range(60):
        s = g.step(2)
        seen = max(seen, s['eliteAlive'])
        if s['phase'] != 'play': break
    assert seen > 0, 'elite drones appeared in the boss duel'
    el = [u for u in g.js('window.__dl.units()') if u['elite']]
    assert not el or all(u['maxhp'] > 12 * 1.5 for u in el)
    assert s['stats'].get('elites', 0) > 0, 'killing an elite is counted and pays ore'
    g.shot('elites')


def test_elite_sprites_have_their_own_colours(g):
    g.open('hold=1')
    res = g.js("""Promise.all([import('/src/render/sprites.js'), import('/src/render/sheet.js')]).then(([m, sh]) => {
      const px = (f) => { const d = sh.pixels(f); const set = new Set(); for (let i = 0; i < d.length; i += 4) if (d[i + 3]) set.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); return [...set]; };
      return { base: px(m.sprite('drone', 'base')), amber: px(m.sprite('drone', 'amber')), violet: px(m.sprite('brute', 'base')), bw: m.sprite('brute', 'base').width, dw: m.sprite('drone', 'base').width };
    })""")
    assert res['amber'] != res['base'] and res['violet'] != res['base'] and res['amber'] != res['violet']
    assert res['bw'] > res['dw'], 'the violet drone is bigger'


# ---------- pilot rank ----------
def test_pilot_rank_shows_on_the_title_and_grows(g):
    g.open('hold=1')
    g.js('window.__dl.setPilot(0)')
    assert 'cadet' in g.page.inner_text('#pilot').lower()
    g.js('window.__dl.setPilot(45)')
    assert 'wingman' in g.page.inner_text('#pilot').lower() and 'lancer' in g.page.inner_text('#pilot-next').lower()
    g.js('window.__dl.setPilot(0)')
    g.js("localStorage.removeItem('deepline.pilot')")


def test_a_won_sector_pays_xp_and_xp_is_kept_between_runs(g):
    g.open('play=1&seed=13&bot=smart&hold=1')  # seed 13: the smart bot wins it now that a retreat is a real retreat (PER-346); seed 12 loses
    g.js('window.__dl.setPilot(0)')
    s = g.step(420)
    assert s['phase'] == 'won'
    g.js('window.__dl.finish()')
    assert g.js('window.__dl.pilot()')['xp'] == 15
    assert g.js("JSON.parse(localStorage.getItem('deepline.pilot')).xp") == 15, 'kept in its own key'
    g.js('window.__dl.setPilot(0)')


def test_rank_unlocks_options_never_power(g):
    g.open('hold=1')
    r = g.js("""Promise.all([import('/src/sim/run.js'), import('/src/sim/data.js')]).then(([R, D]) => {
      const locked = ['glass', 'iron', 'quick'], seen = { 1: new Set(), 2: new Set(), 3: new Set() };
      for (const rank of [1, 2, 3]) for (let seed = 1; seed <= 40; seed++) {
        const run = R.newRun(seed, rank); run.phase = 'hangar'; run.jump = 1;
        for (let j = 1; j <= 3; j++) { run.jump = j; for (const id of R.pickOffer(run, 3)) seen[rank].add(id); }
      }
      const mk = (rank) => { const r = R.newRun(5, rank); R.chooseNode(r, r.map[0][0].id); return R.duelSetup(r); }; const a = mk(1), b = mk(4);
      return { r1: [...seen[1]], r2: [...seen[2]], r3: [...seen[3]], same: JSON.stringify(a.opts) === JSON.stringify(b.opts) };
    })""")
    assert not {'glass', 'iron', 'quick'} & set(r['r1']), 'a cadet never sees ranked cards'
    assert {'glass', 'iron'} <= set(r['r2']) and 'quick' not in r['r2']
    assert 'quick' in r['r3']
    assert r['same'], 'rank 1 and rank 4 start with exactly the same ship and fleet'


def test_ranked_cards_are_side_grades(g):
    g.open('hold=1')
    cards = g.js("import('/src/sim/data.js').then(d => d.CARDS.filter(c => c.rank))")
    for c in cards:
        up = [k for k, v in c['mods'].items() if (v > 1 if k in ('dmg', 'fighterHp', 'odRate', 'motherHp', 'fRange', 'ore', 'shipSpeed') else False)]
        down = [k for k, v in c['mods'].items() if (v < 1 if k in ('fighterHp', 'odTime', 'shipSpeed') else (v > 1 if k == 'fastBuild' else False))]
        assert up and down, f"{c['id']} gives something and costs something"


def test_veteran_hive_needs_rank_4_and_doubles_xp(g):
    g.open('hold=1')
    g.js('window.__dl.setPilot(0)')
    assert g.page.is_hidden('#hard')
    g.js('window.__dl.setPilot(260)')
    assert g.page.is_visible('#hard')
    g.page.click('#hard')
    assert 'Heat 1' in g.page.inner_text('#hard')
    g.page.click('#start')
    g.page.click('[data-ms=prospector]')  # PER-339: a new run first asks for the mothership
    r = g.js('window.__dl.run()')
    assert r['hard'] is True and r['rank'] == 4
    g.js('window.__dl.setPilot(0)'); g.js('window.__dl.hard(false)')
    g.js("localStorage.removeItem('deepline.save')")


def test_cards_with_new_mods_change_the_duel(g):
    g.open('dev=1&at=s1&fleet=strong&hold=1&seed=4')
    g.js("window.__dl.run().cards.push('quick')")
    g.open('hold=1')
    d = g.js("import('/src/sim/run.js').then(R => R.mergeMods(['quick', 'glass']))")
    assert d['odTime'] == 0.6 and d['odRate'] == 2 and abs(d['dmg'] - 1.4) < 1e-9 and d['fighterHp'] == 0.75
