"""PER-321: events with a picture and 2 to 3 choices with a price, and optional sector bounties.
Unit checks of the run rules run in the page (pure sim modules); screens with real clicks and keys."""
FULL = 'play=1&map=1&seed=12&hold=1&mode=full&bot=smart'
RUN = "import('/src/sim/run.js')"
DATA = "import('/src/sim/data.js')"


def test_at_least_12_events_each_with_2_or_3_choices_and_a_picture(g):
    g.open(FULL)
    info = g.js(f"""async () => {{ const D = await {DATA}, A = await import('/src/ui/eventart.js');
      return D.EVENTS.map(e => ({{ id: e.id, n: e.choices.length, art: A.EVENT_ART_IDS.includes(e.id), url: A.eventArt(e.id).length,
        texts: e.choices.every(c => c.label && c.text), free: e.choices.some(c => !Object.keys(c.fx).length || Object.values(c.fx).every(v => v >= 0)) }})); }}""")
    assert len(info) >= 12, len(info)
    assert len({e['id'] for e in info}) == len(info), 'ids are unique'
    for e in info:
        assert 2 <= e['n'] <= 3, e
        assert e['art'] and e['url'] > 500, f'{e["id"]} has no picture'
        assert e['texts'], e


def test_every_choice_changes_the_run_as_its_text_says(g):
    # each choice of each event, taken on a fresh run with plenty to pay: the run changes, and in the way the fx says
    g.open(FULL)
    rows = g.js(f"""async () => {{ const R = await {RUN}, D = await {DATA}, out = [];
      const B = await import('/src/sim/branch.js'), mk = (f, n) => Object.entries(f).reduce((s, [k, v]) => s + (B.mkOf(k) === n ? v : 0), 0); // PER-322: a Mk II / Mk III of any branch
      for (const e of D.EVENTS) e.choices.forEach((c, i) => {{
        const r = R.newRun(5, 3, 0, '', 'full'); r.ore = 300; r.crystal = 3; r.fleet.fighter = 6; r.fleet.heavy = 2; r.fleet.elite = 1; r.cards = ['twin', 'hull'];
        r.phase = 'event'; r.event = e.id; r.jump = 2;
        const before = JSON.stringify({{ ore: r.ore, crystal: r.crystal, fleet: r.fleet, cards: r.cards, ship: r.ship, next: r.next }});
        const ok = R.eventChoose(r, i), fx = c.fx;
        const after = {{ ore: r.ore, crystal: r.crystal, fleet: r.fleet, cards: r.cards, ship: r.ship, next: r.next }};
        out.push({{ id: e.id, i, ok, empty: !Object.keys(fx).length, changed: JSON.stringify(after) !== before, phase: r.phase, note: r.hangarNote,
          ore: after.ore - 300 === (fx.ore || 0), crystal: after.crystal - 3 === (fx.crystal || 0),
          ships: after.fleet.fighter - 6 === (fx.fighter || 0) && mk(after.fleet, 2) - 2 === (fx.heavy || 0) && mk(after.fleet, 3) - 1 === (fx.elite || 0),
          cards: after.cards.length - 2 === (fx.card ? 1 : 0) - (fx.cardLose || 0),
          part: !fx.part || after.ship[fx.part] === 1,
          next: !fx.next || ((after.next.hiveHp || 0) === (fx.next.hiveHp || 0) && (after.next.k || 0) === (fx.next.k || 0) && after.next.mods.length === (fx.next.mods ? 1 : 0)) }});
      }});
      return out; }}""")
    assert len(rows) >= 30
    for r in rows:
        assert r['ok'] and r['phase'] == 'hangar' and r['note'], r
        assert r['changed'] != r['empty'], f'{r["id"]} choice {r["i"]}: a choice with an effect must change the run, an empty one must not'
        for k in ('ore', 'crystal', 'ships', 'cards', 'part', 'next'):
            assert r[k], (k, r)


def test_next_sector_effects_reach_the_duel(g):
    g.open(FULL)
    d = g.js(f"""async () => {{ const R = await {RUN};
      const r = R.newRun(5, 3, 0, '', 'full'); r.nodeId = r.map[1][0].id; r.jump = 1; r.phase = 'duel';
      const base = R.duelSetup(r);
      r.next = {{ hiveHp: 0.2, k: 0.5, mods: [{{ dmg: 1.25, motherHp: 0.75 }}, {{ ore: 100 }}] }};
      const ev = R.duelSetup(r);
      return {{ hp0: base.level.hiveHp, hp1: ev.level.hiveHp, w0: base.level.hive.waveStart, w1: ev.level.hive.waveStart, core0: base.level.coreHp, core1: ev.level.coreHp,
        dmg: ev.opts.mods.dmg, mhp: ev.opts.mods.motherHp, ore: ev.opts.mods.ore || 0, ore0: base.opts.mods.ore || 0 }}; }}""")
    assert d['hp1'] > d['hp0'] * 1.15, d
    assert d['core1'] > d['core0'], 'one step ahead: a harder tier'
    assert d['dmg'] == 1.25 and d['mhp'] == 0.75 and d['ore'] - d['ore0'] == 100, d


def test_choice_you_cannot_pay_stays_closed(g):
    g.open(FULL)
    r = g.js(f"""async () => {{ const R = await {RUN}, D = await {DATA};
      const r = R.newRun(5, 1, 0, '', 'full'); r.ore = 0; r.cards = []; r.fleet.fighter = 0; r.fleet.heavy = 0;
      const ch = (id, i) => D.EVENTS.find(e => e.id === id).choices[i];
      return {{ beacon: R.eventCanPay(r, ch('beacon', 0)), oracle: R.eventCanPay(r, ch('oracle', 0)), nursery: R.eventCanPay(r, ch('nursery', 0)), free: R.eventCanPay(r, ch('beacon', 2)) }}; }}""")
    assert r == {'beacon': False, 'oracle': False, 'nursery': False, 'free': True}, r


def test_event_screen_shows_picture_choices_and_the_effect_on_the_map(g):
    g.open(FULL)
    first = g.js('window.__dl.run().map[0][0].id')
    g.page.click(f'[data-node="{first}"]')
    s = g.step(420); assert s['phase'] == 'won', s
    g.js('window.__dl.finish()'); g.key('3'); g.key('1'); g.page.click('#hg-go')
    nxt = g.js('Array.from(document.querySelectorAll(".mcol.now .node:not([disabled])")).map(n => n.dataset.node)')[0]
    g.js('([id]) => { const r = window.__dl.run(), n = r.map.flat().find(x => x.id === id); n.type = "event"; n.alt = null; r.seenEvents = []; r.ore = 200; r.crystal = 1; }', [nxt])
    ids = g.js(f"async () => (await {DATA}).EVENTS.map(e => e.id)")
    g.js('([ids]) => { window.__dl.run().seenEvents = ids.filter(i => i !== "rift"); }', [ids])
    g.page.click(f'[data-node="{nxt}"]')
    assert g.js('window.__dl.mode()') == 'event'
    assert g.js('window.__dl.run().event') == 'rift'
    art = g.page.locator('#ev-art')
    assert art.is_visible() and art.evaluate('i => i.naturalWidth') == 160
    assert g.page.locator('[data-ev]').count() == 2
    g.page.wait_for_timeout(600)
    g.shot('event-rift')
    g.key('1')                                  # fly through: fighters +25 %, mothership -25 % hull in the next sector
    assert g.js('window.__dl.mode()') == 'hangar'
    assert 'Ion rift' in g.page.inner_text('#hg-sub')
    g.page.click('#hg-go')
    assert g.js('window.__dl.mode()') == 'map'
    line = g.page.inner_text('#map-next')
    assert 'fighters hit 25 % harder' in line and 'mothership 25 % less hull' in line, line
    g.page.wait_for_timeout(600)
    g.shot('map-next')


def test_bounty_rules(g):
    g.open(FULL)
    r = g.js(f"""async () => {{ const R = await {RUN}, D = await {DATA}, Du = await import('/src/sim/duel.js');
      const run = R.newRun(7, 3, 0, '', 'full'), out = {{}};
      out.first = run.map[0].map(n => R.bountyFor(run, n));
      const n = run.map[1].find(x => x.type === 'fight'); out.same = R.bountyFor(run, n).id === R.bountyFor(run, n).id;
      out.all = run.map.slice(1, -1).flat().filter(x => x.type === 'fight' || x.type === 'elite').every(x => !!R.bountyFor(run, x));
      out.boss = R.bountyFor(run, run.map[run.map.length - 1][0]);
      // a duel: not taken = no change; taken in time = new hive ships are tougher; too late = refused
      run.nodeId = n.id; run.jump = 1; run.phase = 'duel';
      const d = R.duelSetup(run), a = Du.createDuel(d.level, d.seed, d.opts), b = Du.createDuel(d.level, d.seed, d.opts);
      out.offer = R.bountyState(a, R.bountyFor(run, n)).state;
      out.take = Du.command(b, {{ type: 'bounty' }}); out.again = Du.command(b, {{ type: 'bounty' }});
      out.open = R.bountyState(b, R.bountyFor(run, n)).state;
      for (let i = 0; i < 60 * 40; i++) {{ Du.step(a); Du.step(b); }}
      const hp = (s) => Math.max(0, ...s.units.filter(u => u.side === 1 && u.kind === 'drone' && !u.elite && !u.v).map(u => u.maxhp));
      out.hpA = hp(a); out.hpB = hp(b);
      out.late = Du.command(a, {{ type: 'bounty' }}); out.none = R.bountyState(a, R.bountyFor(run, n)).state;
      return out; }}""")
    assert all(b is None for b in r['first']), 'no bounty in the first (tutorial) column'
    assert r['same'] and r['all'] and r['boss'] is None, r
    assert r['offer'] == 'offer' and r['take'] and not r['again'] and r['open'] == 'open', r
    assert r['hpB'] > r['hpA'] > 0, ('taken bounty: tougher drones', r)
    assert not r['late'] and r['none'] == 'none', r


def test_kept_bounty_pays_and_failed_one_does_not(g):
    g.open(FULL)
    r = g.js(f"""async () => {{ const R = await {RUN}, D = await {DATA}, Du = await import('/src/sim/duel.js');
      const res = {{}};
      for (const goal of ['cold', 'steady']) {{
        const run = R.newRun(7, 3, 0, '', 'full'), n = run.map[1].find(x => x.type === 'fight');
        // force the bounty of this node to the goal by trying seeds
        let seed = 1; while (R.bountyFor(run, n).id !== goal && seed < 400) {{ n.seed = 1000 + seed++; }}
        run.nodeId = n.id; run.jump = 1; run.phase = 'duel';
        const d = R.duelSetup(run), s = Du.createDuel(d.level, d.seed, d.opts);
        Du.command(s, {{ type: 'bounty' }});
        if (goal === 'steady') s.player.stats.lost = 5;  // lost too many: failed
        s.phase = 'won';
        const ore = s.player.ore, crystal = s.player.crystal, cards = run.cards.length;
        R.finishDuel(run, s);
        const h = run.history[run.history.length - 1];
        res[goal] = {{ id: R.bountyFor(run, n).id, kept: h.kept, note: run.bountyNote, cards: run.cards.length - cards, crystal: run.crystal - crystal }};
      }}
      return res; }}""")
    assert r['cold']['id'] == 'cold' and r['cold']['kept'] and r['cold']['note']['kept'], r
    assert r['cold']['cards'] == 1, 'the rare card reward is added'
    assert 'Bounty kept' in r['cold']['note']['text']
    assert r['steady']['id'] == 'steady' and not r['steady']['kept'] and not r['steady']['note']['kept'], r
    assert r['steady']['crystal'] == 0 and 'Bounty failed' in r['steady']['note']['text']


def test_bounty_on_the_map_card_in_the_duel_and_in_the_hangar(g):
    g.open(FULL)
    first = g.js('window.__dl.run().map[0][0].id')
    g.page.click(f'[data-node="{first}"]')
    s = g.step(420); assert s['phase'] == 'won', s
    g.js('window.__dl.finish()'); g.key('3'); g.key('1'); g.page.click('#hg-go')
    nxt = g.js('Array.from(document.querySelectorAll(".mcol.now .node:not([disabled])")).map(n => n.dataset.node)')
    fight = g.js('([ids]) => { const r = window.__dl.run(); const n = r.map.flat().find(x => ids.includes(x.id) && x.type === "fight"); return n && n.id; }', [nxt])
    if not fight:
        fight = nxt[0]; g.js('([id]) => { const n = window.__dl.run().map.flat().find(x => x.id === id); n.type = "fight"; n.alt = null; }', [fight]); g.js('window.__dl.redraw()')
    card = g.page.locator(f'[data-node="{fight}"] small.ncard').inner_html()
    assert 'Bounty' in card and 'Pays' in card, card
    g.page.hover(f'[data-node="{fight}"]')
    g.page.wait_for_timeout(600)
    g.shot('map-bounty-card')
    g.page.click(f'[data-node="{fight}"]')
    assert g.js('window.__dl.mode()') == 'play'
    g.step(1)
    assert g.page.locator('#bty .bty.offer').is_visible()
    assert g.page.locator('#bty .bty-take').is_visible()
    g.shot('duel-bounty-offer')
    g.key('t')
    g.step(0.5)
    assert g.page.locator('#bty .bty.open').is_visible(), g.page.inner_html('#bty')
    g.shot('duel-bounty-taken')
    s = g.step(420); assert s['phase'] in ('won', 'lost'), s
    g.js('window.__dl.finish()')
    if g.js('window.__dl.mode()') == 'hangar':
        el = g.page.locator('#hg-bounty')
        assert el.is_visible() and ('Bounty kept' in el.inner_text() or 'Bounty failed' in el.inner_text())
        g.page.wait_for_timeout(600)
        g.shot('hangar-bounty')


def test_bounty_button_takes_it_on_touch_too(g):
    g.open(FULL)
    first = g.js('window.__dl.run().map[0][0].id')
    g.page.click(f'[data-node="{first}"]')
    s = g.step(420); assert s['phase'] == 'won', s
    g.js('window.__dl.finish()'); g.key('3'); g.key('1'); g.page.click('#hg-go')
    nxt = g.js('Array.from(document.querySelectorAll(".mcol.now .node:not([disabled])")).map(n => n.dataset.node)')[0]
    g.js('([id]) => { const n = window.__dl.run().map.flat().find(x => x.id === id); n.type = "fight"; n.alt = null; }', [nxt]); g.js('window.__dl.redraw()')
    g.page.click(f'[data-node="{nxt}"]')
    g.step(1)
    g.page.click('#bty .bty-take')
    g.step(0.2)
    assert g.page.locator('#bty .bty.open').count() == 1
