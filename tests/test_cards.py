"""PER-323: card families, level 2, set bonuses, relics, reroll and lock in the hangar, with real clicks."""
SETUP = """() => { const r = __dl.run(); r.cards = ['chain', 'lens']; r.offer = ['plate', 'chain', 'mass']; r.offerPicked = false;
  r.locked = ''; r.rerolls = 0; r.relicOffer = ['fury', 'scope']; r.ore = 120; __dl.hangarRedraw(); __dl.hangarStep(3); }"""


def open_hangar(g):
    g.open('dev=1&at=hangar3&hold=1')
    g.js(SETUP)


def test_cards_show_family_level_2_and_the_set_they_finish(g):
    open_hangar(g)
    cards = g.js("[...document.querySelectorAll('#rewards .card')].map(c => c.textContent)")
    assert 'Laser' in cards[0] and '3 Laser:' in cards[0], cards[0]  # Heavy rounds would be the 3rd Laser card
    assert 'Level 2' in cards[1] and 'Upgrade' in cards[1], cards[1]  # Chain lasers is held: offered as level 2
    assert 'Swarm' in cards[2], cards[2]
    assert 'Laser set 2' in g.js("document.getElementById('map-cards2').textContent")
    assert not g.errors, g.errors


def test_reroll_costs_ore_and_shows_new_cards(g):
    open_hangar(g)
    before = g.js('__dl.run().offer')
    assert '25 ore' in g.js("document.getElementById('hg-reroll').textContent")
    g.page.click('#hg-reroll')
    r = g.js('__dl.run()')
    assert r['ore'] == 95 and r['rerolls'] == 1, r['ore']
    assert not set(r['offer']) & set(before), (before, r['offer'])
    assert '40 ore' in g.js("document.getElementById('hg-reroll').textContent")
    assert not g.errors, g.errors


def test_lock_keeps_a_card_for_the_next_hangar_and_does_not_pick_it(g):
    open_hangar(g)
    g.page.click('#rewards .card[data-r="2"] .lock')
    r = g.js('__dl.run()')
    assert r['locked'] == 'mass' and not r['offerPicked'], r['locked']
    assert g.js("document.querySelector('#rewards .card[data-r=\"2\"]').classList.contains('locked')")
    g.page.click('#rewards .card[data-r="0"]')
    r = g.js('__dl.run()')
    assert r['offerPicked'] and r['cards'][-1] == 'plate' and r['locked'] == 'mass'
    assert 'Mass production' in g.js("document.getElementById('hg-cardbar').textContent")
    # the next card offer starts with the locked card
    first = g.js("import('/src/sim/run.js').then(R => { const r = __dl.run(); r.jump++; return R.pickOffer(r, 3)[0]; })")
    assert first == 'mass', first
    assert not g.errors, g.errors


def test_relic_take_one_or_leave_both(g):
    open_hangar(g)
    assert g.js("document.querySelectorAll('#hg-relics .relic').length") == 2
    g.page.click('#hg-relics .relic[data-relic="0"]')
    r = g.js('__dl.run()')
    assert r['relics'] == ['fury'] and not r['relicOffer']
    assert g.js("document.querySelectorAll('#hg-relics .relic').length") == 0
    assert 'Fury core' in g.js("document.getElementById('map-cards2').textContent")
    g.js(SETUP)
    g.page.click('#hg-relics .relic-skip')
    assert g.js('__dl.run().relics') == ['fury'] and not g.js('__dl.run().relicOffer')
    assert not g.errors, g.errors
