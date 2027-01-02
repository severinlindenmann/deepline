"""Ghost League (PER-417): one button from the title to the first shop decision, tap a ship then a slot, a whole run to the
end screen, save and continue over a reload, the Overdrive fight replays to the same hash, and the dock fits a phone and a
desktop without scrolling (tap targets 44 px)."""

FITS = """() => { const lg = document.getElementById('lg'), vw = innerWidth, vh = innerHeight, bad = [];
  if (lg.scrollHeight > lg.clientHeight + 1) bad.push('lg scrolls ' + lg.scrollHeight + '>' + lg.clientHeight);
  for (const b of lg.querySelectorAll('button')) { const r = b.getBoundingClientRect(); if (!r.width) continue;
    if (r.right > vw + 1 || r.bottom > vh + 1 || r.left < -1 || r.top < -1) bad.push('cut: ' + (b.id || b.className) + ' ' + Math.round(r.right) + ',' + Math.round(r.bottom));
    if (r.height < 43.5 && !b.closest('.lg-tip')) bad.push('small: ' + (b.id || b.className) + ' ' + Math.round(r.height)); }
  return bad; }"""


def fresh(g):
    g.open('hold=1')
    g.js("() => { for (const k of ['deepline.league', 'deepline.league.meta', 'deepline.league.ghosts']) localStorage.removeItem(k); }")
    g.open('hold=1')


def wait_view(g, v, ms=8000):
    g.page.wait_for_function(f"window.__dlLeague.view() === '{v}'", timeout=ms)


def test_league_one_button_to_the_first_shop_decision(g):
    fresh(g)
    assert 'Ghost League' in g.page.inner_text('#league-go')
    g.page.click('#league-go')
    wait_view(g, 'dock')  # first run: no pick screen, straight into the dock with the Prospector and the guide
    r = g.js('window.__dlLeague.run()')
    assert r['round'] == 1 and r['mother'] == 'prospector' and r['ore'] == 11 and r['hearts'] == 4
    assert g.js('window.__dlLeague.tip()') == 'pick'
    g.page.click('[data-dock="0"]')
    assert g.page.locator('.lg-line .hint').count() >= 6, 'empty slots glow after picking a ship'
    g.page.click('[data-line="0"]')
    r = g.js('window.__dlLeague.run()')
    assert r['ore'] == 8 and r['line'][0] and r['stats']['bought'] == 1
    assert g.js('window.__dlLeague.tip()') == 'more'
    # a reload continues the same run from the title button
    g.open('hold=1')
    assert 'continue' in g.page.inner_text('#league-go')
    g.key('g'); wait_view(g, 'dock')
    r2 = g.js('window.__dlLeague.run()')
    assert r2['seed'] == r['seed'] and r2['line'][0] == r['line'][0] and r2['ore'] == 8


def test_league_whole_run_to_the_end_screen(g):
    fresh(g)
    g.page.click('#league-go'); wait_view(g, 'dock')
    seen_ghosts = set()
    for _ in range(14):
        g.js("window.__dlLeague.bot('smart')")
        gh = g.js('window.__dlLeague.ghost()'); seen_ghosts.add(gh['name'])
        assert gh['who'] == 'bot' and gh['name'].endswith('(bot)')
        g.page.click('#lg-fight'); wait_view(g, 'fight')
        g.js('window.__dlLeague.skip()'); wait_view(g, 'result')
        assert g.page.inner_text('.lg-why').split(' ')[0] in ('Won', 'Lost', 'Draw')
        assert g.page.locator('.lg-facts').count() == 1, 'ship counts and damage under the result line'
        g.key('Enter')
        if g.js('window.__dlLeague.view()') == 'end': break
        wait_view(g, 'dock')
    wait_view(g, 'end')
    run = g.js('window.__dlLeague.run()')
    assert run['phase'] in ('won', 'lost') and (run['wins'] == 10 or run['hearts'] == 0)
    txt = g.page.inner_text('.lg-end')
    assert ('crown' in txt.lower()) == (run['phase'] == 'won') and 'ghost' in txt
    m = g.js('window.__dlLeague.meta()')
    assert m['runs'] == 1 and set(m['opened']) == {'prospector', 'carrier', 'bulwark'}
    assert g.js("localStorage.getItem('deepline.league')") is None, 'a finished run leaves no save'
    assert len(g.js("JSON.parse(localStorage.getItem('deepline.league.ghosts'))")) >= run['round'] - 1, 'every round fleet is kept as a ghost'
    # the next run starts at the mothership pick, all three open
    g.page.click('#lg-again'); wait_view(g, 'start')
    assert g.page.locator('.lg-ms:not([disabled])').count() == 3
    g.key('2')
    assert g.js('window.__dlLeague.view()') == 'dock', (g.js('window.__dlLeague.view()'), g.js('window.__dl.mode()'), g.js('document.activeElement && document.activeElement.outerHTML.slice(0, 80)'))
    assert g.js('window.__dlLeague.run().mother') == 'carrier'
    g.key('Escape'); assert g.js('window.__dl.mode()') == 'title'


def test_league_overdrive_fight_replays_the_same(g):
    g.open('league=1&dev=1&lat=6&hold=1')
    wait_view(g, 'dock')
    g.page.click('#lg-fight'); wait_view(g, 'fight')
    g.js('window.__dlLeague.speed(4)')
    g.page.wait_for_function("window.__dlLeague.fightState().t > 2.5", timeout=8000)
    assert g.page.is_enabled('#lg-od')
    g.key(' ')
    st = g.js('window.__dlLeague.fightState()')
    assert st['od']['uses'] == 1 and st['od']['left'] > 0 and st['od']['focus'] in [e['id'] for e in st['enemies']], 'Overdrive aims at an enemy ship'
    g.js('window.__dlLeague.skip()')
    st = g.js('window.__dlLeague.fightState()')
    assert st['phase'] in ('won', 'lost', 'draw')
    assert g.js('window.__dlLeague.replay()') == st['hash'], 'the same fleets and Overdrive tick give the same fight'
    assert 5 < st['t'] < 41


def _fits(g, q):
    g.open(q); wait_view(g, 'dock')
    bad = g.js(FITS)
    g.shot('dock')
    assert bad == [], bad
    g.page.click('#lg-fight'); wait_view(g, 'fight'); g.page.wait_for_timeout(700)
    g.shot('fight')
    assert g.js(FITS) == []


def test_league_dock_fits_a_phone(g):
    _fits(g, 'league=1&dev=1&lat=10&hold=1')


test_league_dock_fits_a_phone.viewport = {'width': 390, 'height': 844}
test_league_dock_fits_a_phone.touch = True


def test_league_dock_fits_a_desktop(g):
    _fits(g, 'league=1&dev=1&lat=10&hold=1')
