"""Pilot file (PER-325): the title opens it, a lab item is bought with cores and joins the pool, the codex fills during a run, an old pilot save migrates."""


def test_pilot_file_opens_and_shows_ranks_lab_and_codex(g):
    g.open('hold=1')
    g.js('window.__dl.setPilot(0)')
    g.page.click('#pf-open')
    txt = g.page.inner_text('#pf-body')
    assert 'Legend' in txt and '10. ' in txt and 'Lab' in txt and 'Codex' in txt, txt[:300]
    assert g.page.locator('.rank-x, .ranks li').count() == 10
    assert g.page.locator('.lab-it').count() >= 11
    assert g.page.locator('.cx-it.empty').count() > 20        # nothing seen yet: empty slots
    g.page.click('#pf-back')
    assert g.page.is_visible('#start')


def test_buying_in_the_lab_spends_cores_and_opens_the_card(g):
    g.open('hold=1')
    g.js("localStorage.setItem('deepline.pilot', JSON.stringify({ v: 2, xp: 0, runs: 3, wins: 0, heatMax: 0, cores: 4, lab: [], codex: {}, paint: '' }))")
    g.open('hold=1')   # reload: the pilot is read from the save
    g.page.click('#pf-open')
    assert 'Pilot file: 4 data cores' in g.page.evaluate("document.getElementById('pf-open').textContent")
    g.page.locator('[data-buy="card:lance"]').click()
    assert g.page.locator('.lab-it.got').count() == 1 and 'Unlocked' in g.page.inner_text('.lab-it.got')
    assert g.page.inner_text('#cores-n') == '1'
    assert g.page.locator('[data-buy]:enabled').count() == 0, 'one core left buys nothing (cheapest item is 3)'


def test_old_pilot_save_migrates_and_run_uses_the_lab(g):
    q = '''
    const P = await import('/src/sim/pilot.js'), R = await import('/src/sim/run.js'), D = await import('/src/sim/data.js');
    const old = P.migratePilot({ v: 1, xp: 130, runs: 4, wins: 1, heatMax: 2 });
    const run = R.newRun(3, 1, 0, '', 'full', 'prospector', old.lab);
    return { v: old.v, xp: old.xp, cores: old.cores, lance: R.canTake(run, D.CARDS.find(c => c.id === 'lance')), chain: R.canTake(run, D.CARDS.find(c => c.id === 'chain')) };'''
    if not g.page.url.startswith('http'):
        g.open('play=1&hold=1')
    x = g.js(f'(async () => {{ {q} }})()')
    assert x == {'v': 2, 'xp': 130, 'cores': 0, 'lance': False, 'chain': True}, x


def test_a_won_sector_pays_a_data_core_and_fills_the_codex(g):
    g.open('play=1&seed=13&bot=smart&hold=1')
    g.js('window.__dl.setPilot(0)')
    s = g.step(420)
    assert s['phase'] == 'won'
    g.js('window.__dl.finish()')
    p = g.js('window.__dl.pilot()')
    assert p['cores'] == 1, p['cores']
    assert p['codex'].get('ship:fighter') and p['codex'].get('enemy:drone') and p['codex'].get('mother:prospector'), list(p['codex'])
    g.js('window.__dl.setPilot(0)')
    g.js("localStorage.removeItem('deepline.pilot')")
