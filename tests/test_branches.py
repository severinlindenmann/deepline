"""Merge branches and evolutions (PER-322): the branch picker beside Merge, the hangar branch cards and codex, an evolution in a duel."""


def ships(g, kind):
    return g.js(f"window.__dl.units().filter(u => u.side === 0 && u.kind === '{kind}').length")


def test_branch_picker_merges_into_the_clicked_branch(g):
    g.open('dev=1&at=s1&fleet=none&hold=1&seed=4')
    g.key('o')  # dev: +200 ore
    g.js("() => { for (let i = 0; i < 4; i++) window.__dl.cmd({ type: 'build', kind: 'fighter' }); }")
    g.step(10)
    assert ships(g, 'fighter') >= 4
    g.page.wait_for_selector('#b-branch [data-branch="bulwark"]', state='visible')
    assert g.page.is_visible('#b-branch [data-branch="lancer"]') and g.page.is_visible('#b-branch [data-branch="swarmer"]')
    g.page.click('#b-branch [data-branch="bulwark"]')
    assert ships(g, 'bulwark') == 1
    assert g.js('window.__dl.branch().branch') == 'bulwark'
    g.step(0.2)
    assert 'Bulwark' in g.page.text_content('#merge-what')
    g.key('m')  # the Merge key now merges into the chosen branch
    assert ships(g, 'bulwark') == 2
    # nothing to merge: a click only changes the choice (and says so)
    g.page.click('#b-branch [data-branch="lancer"]')
    assert g.js('window.__dl.branch().branch') == 'lancer' and ships(g, 'lancer') == 0
    g.shot('picker')
    assert not g.errors, g.errors


def test_evolution_in_a_duel_shows_its_name(g):
    g.open('dev=1&at=s2&fleet=strong&hold=1&seed=3')
    s = g.js('window.__dl.branch()')
    # the strong preset holds the parts and cards of three recipes: its Mk III start evolved
    kinds = g.js("[...new Set(window.__dl.units().filter(u => u.side === 0).map(u => u.kind))]")
    assert 'raillancer' in kinds and 'warden' in kinds and 'brood' in kinds, kinds
    assert s['evo']['lancer3'] == 'raillancer'
    # two more Lancers and a crystal: the merge makes a Rail Lancer at once, with a toast
    before = ships(g, 'raillancer')
    assert ships(g, 'lancer') == 2 and g.state()['crystal'] >= 1
    g.cmd(type='merge')  # the highest merge: 2 Lancer and a crystal into a Lancer III, which evolves at once
    assert ships(g, 'raillancer') == before + 1
    g.js('window.__dl.hold(false)')  # the next real frame turns the evolve event into a toast
    g.page.wait_for_function("document.querySelector('#toast').textContent.includes('Rail Lancer')", timeout=3000)
    assert not g.errors, g.errors


def test_hangar_branch_cards_and_codex(g):
    g.open('dev=1&at=hangar3&hold=1&seed=3')
    assert g.js('window.__dl.mode()') == 'hangar'
    assert g.page.locator('#hg-branch [data-hgbranch]').count() == 3
    assert g.page.locator('#hg-codex .cx').count() >= 6
    run = g.js('window.__dl.run()')
    assert run['fleet']['brood'] == 2, run['fleet']  # the preset's Swarmer III evolved by its Twin hangar card
    found = g.page.locator('#hg-codex .cx.got').count()
    assert found >= 1
    # click Lancer: two Mk I merge into a Lancer right there
    fi = run['fleet']['fighter']
    g.page.click('#hg-branch [data-hgbranch="lancer"]')
    run = g.js('window.__dl.run()')
    assert run['fleet']['lancer'] == 1 and run['fleet']['fighter'] == fi - 2 and run['branch'] == 'lancer'
    assert 'Lancer' in g.page.text_content('#hg-branch .hb.on')
    g.shot('hangar')
    assert not g.errors, g.errors


def test_codex_is_kept_with_the_pilot(g):
    g.open('play=1&map=1&seed=8&bot=smart&hold=1')
    g.js("() => { localStorage.removeItem('deepline.pilot'); }")
    g.page.click('.mcol.now .node:not([disabled]) >> nth=1')
    s = g.step(420)
    assert s['phase'] == 'won', s
    assert g.js('window.__dl.finish()') == 'hangar'
    # an evolution found in this run: the next save copies it into the pilot's codex, shown in the hangar
    g.js("() => { window.__dl.run().found = ['warden']; }")
    g.page.click('#hg-branch [data-hgbranch="bulwark"]')
    assert g.js('window.__dl.pilot().codex')['ship:warden'] == 1  # PER-325's codex, one id per ship seen
    assert g.js("JSON.parse(localStorage.getItem('deepline.pilot')).codex")['ship:warden'] == 1
    assert g.page.locator('#hg-codex .cx.got[data-cx="warden"]').count() == 1
    assert not g.errors, g.errors
