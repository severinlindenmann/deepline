"""PER-410: Overdrive choice (Burst or Bulwark), module finds in the hangar, the first merge asks for the branch."""


def ships(g, kind):
    return g.js(f"window.__dl.units().filter(u => u.side === 0 && u.kind === '{kind}').length")


def test_overdrive_button_asks_and_bulwark_runs(g):
    g.open('dev=1&at=s1&fleet=none&hold=1&seed=4')
    g.key('u')  # dev: Overdrive full
    g.step(0.2)
    g.page.click('#b-od')
    g.page.wait_for_selector('#od-ask [data-od="bulwark"]', state='visible')
    assert g.page.is_visible('#od-ask [data-od="burst"]')
    g.shot('overdrive-pick')
    g.page.click('#od-ask [data-od="bulwark"]')
    g.step(0.3)
    assert g.js('window.__dl.od().mode') == 'bulwark'
    assert g.js('window.__dl.od().left') > 0
    assert not g.page.is_visible('#od-ask')
    assert 'Bulwark' in g.page.text_content('#od-sub')
    assert not g.errors, g.errors


def test_keys_burst_and_bulwark(g):
    g.open('dev=1&at=s1&fleet=none&hold=1&seed=4')
    g.key('u'); g.step(0.2); g.key(' '); g.step(0.2)
    assert g.js('window.__dl.od().mode') == 'burst'
    g.step(7)
    g.key('u'); g.step(0.2); g.key('e'); g.step(0.2)
    assert g.js('window.__dl.od().mode') == 'bulwark'
    assert not g.errors, g.errors


def test_first_merge_asks_the_branch_once(g):
    g.open('dev=1&at=s1&fleet=none&hold=1&seed=4')
    g.key('o')
    g.js("() => { for (let i = 0; i < 6; i++) window.__dl.cmd({ type: 'build', kind: 'fighter' }); }")
    g.step(12)
    g.key('m')
    g.page.wait_for_selector('#branch-ask [data-branch="lancer"]', state='visible')
    g.shot('branch-ask')
    assert ships(g, 'heavy') + ships(g, 'lancer') + ships(g, 'bulwark') + ships(g, 'swarmer') == 0
    g.page.click('#branch-ask [data-branch="lancer"]')
    assert ships(g, 'lancer') == 1
    assert not g.page.is_visible('#branch-ask')
    g.key('m')  # the second merge just uses the last pick
    assert ships(g, 'lancer') == 2 and not g.page.is_visible('#branch-ask')
    assert not g.errors, g.errors


def test_module_find_in_the_hangar_is_free(g):
    g.open('dev=1&at=hangar&fleet=none&seed=2&hold=1')
    g.js("(() => { const r = window.__dl.run(); r.ore = 0; r.moduleOffer = ['cloak', 'yard']; })()")
    g.js("window.__dl.hangarStep(3)")
    g.js("window.__dl.rewards()")
    g.page.wait_for_selector('[data-modfind="1"]', state='visible')
    g.page.wait_for_timeout(1200)
    g.shot('module-find')
    g.page.click('[data-modfind="1"]')
    assert g.js('window.__dl.run().modules') == ['yard'] and g.js('window.__dl.run().ore') == 0
    assert g.page.locator('[data-modfind]').count() == 0
    assert not g.errors, g.errors
