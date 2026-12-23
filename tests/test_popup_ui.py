"""Test popup controls in a real browser with a mocked extension API."""
from pathlib import Path
from playwright.sync_api import sync_playwright

POPUP = Path(__file__).resolve().parents[1] / 'GPT-HotKeys Extension/Resources/popup.html'
MOCK = """
const sol = {id:'6.2',name:'GPT-6.2 Sol',available:true,levels:[
  {slug:'sol-fast',thinkingEffort:null,effort:'none',label:'Szybki'},
  {slug:'sol',thinkingEffort:'standard',effort:'medium',label:'Średni'},
  {slug:'sol',thinkingEffort:'extended',effort:'high',label:'Wysoki',available:false},
  {slug:'sol',thinkingEffort:'xhigh',effort:'xhigh',label:'Bardzo wysoki'}
]};
const astra = {id:'6.3',name:'GPT-6.3 Astra',available:true,levels:[
  {slug:'astra',thinkingEffort:'standard',effort:'medium',label:'Średni'},
  {slug:'astra',thinkingEffort:'extended',effort:'high',label:'Wysoki'}
]};
const latest = {id:'latest',name:'Domyślny',available:true,levels:[sol.levels[1],astra.levels[0]]};
for (const m of [sol,astra,latest]) {
  m.levels=m.levels.map((l,i)=>({...l,value:i,min:0,max:m.levels.length-1,display:m.name+' '+l.label}));
}
const catalog={source:'react',scannedAt:1000,models:[latest,sol,astra]};
const live={catalog,updatedAt:1000,scanStatus:'Scan complete.',persisted:true};
window.db={catalog,bindings:[{key:'C:S:::Digit1',model:'Domyślny',modelId:'latest',
  modelSlug:'astra',thinkingEffort:'standard',effort:'medium'}]};
window.browser={storage:{local:{get:async()=>structuredClone(db),set:async value=>Object.assign(db,structuredClone(value))},
  onChanged:{addListener(){}}},tabs:{query:async()=>[{id:1}],sendMessage:async()=>live}};
"""

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={'width': 420, 'height': 650}, locale='pl-PL', color_scheme='dark')
    page.add_init_script(MOCK)
    page.goto(POPUP.as_uri())
    page.wait_for_function("document.querySelectorAll('.entry').length===1")
    # Safari may begin measuring a popover with a very narrow viewport.
    # A fixed-width document must still report its intended intrinsic size.
    page.set_viewport_size({'width': 110, 'height': 650})
    for selector in ('html', 'body'):
        assert page.locator(selector).evaluate('(el) => el.getBoundingClientRect().width') == 420
    assert page.evaluate('document.documentElement.scrollWidth') == 420
    page.set_viewport_size({'width': 420, 'height': 650})
    page.wait_for_function("document.querySelector('#status').textContent.startsWith('Scan completed. Last scan:')")
    assert page.get_by_role('status').inner_text().startswith('Status: Scan completed. Last scan:')
    assert page.get_by_role('button', name='Rescan', exact=True).is_enabled()
    assert page.locator('#catalog-info').count() == 0
    assert page.locator('.slider-box').first.evaluate("(el) => getComputedStyle(el).boxShadow") == 'none'
    assert page.locator('.slider-box').first.evaluate("(el) => getComputedStyle(el).borderTopWidth") == '0px'
    binding = page.locator('.entry').first
    assert binding.get_by_role('combobox').input_value() == 'latest'
    assert binding.locator('option[value="latest"]').text_content() == 'Default'
    assert binding.get_by_role('slider').input_value() == '1'
    assert 'Astra' in binding.locator('output').text_content()
    assert 'Medium' in binding.locator('output').text_content()
    binding.get_by_role('slider').press('ArrowLeft')
    page.wait_for_function("db.bindings[0].modelSlug==='sol'")
    assert page.evaluate('db.bindings[0].levelDuplicate') is True
    assert page.evaluate('db.bindings[0].levelLabel') == 'Średni'

    page.get_by_role('button', name='Add shortcut').click()
    row = page.locator('.entry').last
    assert row.get_by_role('combobox').input_value() == ''
    assert row.get_by_role('slider').is_disabled()
    row.get_by_role('textbox', name='Record shortcut').press('Control+Shift+2')
    page.wait_for_function("db.bindings[1].key==='C:S:::Digit2'")
    row.get_by_role('combobox').select_option('6.2')
    slider = row.get_by_role('slider')
    assert slider.is_enabled()
    assert slider.get_attribute('max') == '2'
    assert row.locator('.slider-ticks span').count() == 3
    assert row.locator('output').text_content() == 'Instant'
    slider.press('End')
    page.wait_for_function("db.bindings[1].thinkingEffort==='xhigh'")
    assert page.evaluate('db.bindings[1].levelValue') == 3
    assert row.locator('output').text_content() == 'Very high'
    assert row.get_by_role('slider').evaluate("(el)=>document.activeElement===el")
    row.get_by_role('combobox').select_option('6.3')
    assert slider.get_attribute('max') == '1'
    assert row.locator('output').text_content() == 'Medium'
    slider.press('End')
    page.wait_for_function("db.bindings[1].thinkingEffort==='extended'")
    assert row.locator('output').text_content() == 'High'

    # Same-column layout and a 70%-width shortcut field.
    model = row.get_by_role('combobox').bounding_box()
    rail = slider.bounding_box()
    shortcut = row.get_by_role('textbox', name='Record shortcut').bounding_box()
    card = row.bounding_box()
    assert model['x'] + model['width'] < rail['x']
    assert abs(model['y'] - rail['y']) < 10
    assert .63 < shortcut['width'] / card['width'] < .71
    assert row.get_by_role('button', name='Remove shortcut').locator('svg').count() == 1

    row.get_by_role('combobox').select_option('')
    assert slider.is_disabled()
    page.wait_for_function("db.bindings[1].model==='' && !db.bindings[1].modelSlug")
    row.get_by_role('button', name='Remove shortcut').click()
    page.wait_for_function('db.bindings.length===1')
    assert page.locator('.entry').count() == 1
    browser.close()
    print('PASS: English labels, dynamic slider, unavailable options, duplicate identities, recording, layout, removal.')
