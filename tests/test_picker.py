"""Local integration test of the DOM adapter and content script, using Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1] / 'GPT-HotKeys Extension' / 'Resources'
MOCK="""<div data-composer-model-picker><button data-composer-navigation-target="reasoning" aria-expanded="false" aria-controls="menu" data-selected-reasoning-effort="medium">6.2 Sol Średni</button></div><textarea id="draft">Draft message</textarea><div id="menu" role="menu" hidden></div>
<script>
const db={bindings:[{key:'C:S:::Digit1',model:'GPT-6.2 Sol',effort:'medium'},{key:'C:S:::Digit2',model:'GPT-6.3 Astra',effort:'high'}]};
const listeners=[];
window.browser={storage:{local:{get:async()=>({...db}),set:async obj=>{let changes={};for(const k in obj){changes[k]={newValue:obj[k]};db[k]=obj[k];}listeners.forEach(f=>f(changes,'local'));}},onChanged:{addListener:f=>listeners.push(f)}},runtime:{onMessage:{addListener:f=>window.getScan=f},sendMessage:async msg=>{if(msg.type==='model-switcher-switch-react')return {ok:false,stage:'unsupported',changed:false,error:'React switching unavailable'};if(msg.type==='model-switcher-read-react')return {ok:true,models:db.catalog.models,selected:{versionId:model,slug:model,thinkingEffort:models[model][value]}};Object.assign(db,msg.data);return {ok:true,catalogSaved:true,statusSaved:true,diagnosticSaved:true};}}};
const models={'GPT-6.2 Sol':['instant','medium','high','max'],'GPT-6.3 Astra':['light','medium','high','extra_high','max'],'GPT-6.1 Terra':['medium','high']};
const names={instant:'Natychmiast',light:'Lekki',medium:'Średni',high:'Wysoki',extra_high:'Bardzo wysoki',max:'Maks.'};
let model='GPT-6.2 Sol',value=1;
const b=document.querySelector('button'),menu=document.getElementById('menu');
function render(){
 b.dataset.selectedReasoningEffort=models[model][value];
 b.textContent=menu.hidden?model+' '+names[models[model][value]]:'Wybierz wysiłek';
 menu.replaceChildren();
 const status=document.createElement('span');status.setAttribute('role','status');status.textContent=names[models[model][value]]+', '+(value+1)+' z '+models[model].length;menu.append(status);
 const slider=document.createElement('span');slider.tabIndex=0;slider.setAttribute('role','slider');slider.setAttribute('aria-valuemin','0');slider.setAttribute('aria-valuemax',models[model].length-1);slider.setAttribute('aria-valuenow',value);slider.textContent='slider';menu.append(slider);
 slider.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){value=Math.max(0,Math.min(models[model].length-1,value+(e.key==='ArrowRight'?1:-1)));render();}};
 for(const name in models){const r=document.createElement('div');r.setAttribute('role','menuitemradio');r.setAttribute('aria-checked',name===model);r.textContent=name;r.onclick=()=>{model=name;value=Math.min(1,models[model].length-1);menu.hidden=true;b.setAttribute('aria-expanded','false');render();};menu.append(r);}
}
b.onkeydown=e=>{if(e.key==='ArrowDown'){menu.hidden=false;b.setAttribute('aria-expanded','true');render();}};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){menu.hidden=true;b.setAttribute('aria-expanded','false');render();}});
render();
</script>"""
with sync_playwright() as p:
    browser=p.chromium.launch()
    page=browser.new_page()
    page.route('https://chatgpt.com/**',lambda r:r.fulfill(body=MOCK,content_type='text/html'))
    page.goto('https://chatgpt.com/')
    page.add_script_tag(path=str(ROOT/'adapter.js'))
    page.add_script_tag(path=str(ROOT/'levels.js'))
    page.add_script_tag(path=str(ROOT/'banner-assets.js'))
    page.add_script_tag(content=(ROOT/'content.js').read_text().replace('scanMemory.catalog=catalog;queueReactScan();','scanMemory.catalog=catalog;queueDOMScan();'))
    page.wait_for_function("db.catalog && db.catalog.models.length===3",timeout=30000)
    assert page.evaluate("model")=='GPT-6.2 Sol'
    assert page.evaluate("value")==1
    assert page.evaluate("db.catalog.models.map(m=>m.levels.length)")==[4,5,2]
    assert page.locator('#draft').input_value()=='Draft message'
    page.evaluate("""async () => {
        for (const m of db.catalog.models) {
            m.id=m.name;
            for (const l of m.levels) {
                l.slug=m.name;
                l.thinkingEffort=l.effort;
                l.available=true;
            }
        }
        await browser.storage.local.set({catalog:db.catalog});
    }""")
    page.locator('#draft').focus()
    page.keyboard.press('Control+Shift+2')
    page.wait_for_function("model==='GPT-6.3 Astra' && value===2 && menu.hidden")
    page.wait_for_function("async () => (await getScan({type:'model-switcher-current-scan'})).lastShortcut?.running===false")
    assert page.evaluate("async () => (await getScan({type:'model-switcher-current-scan'})).lastShortcut.fallback.verification")=='committed React'
    assert page.evaluate("document.activeElement.id")=='draft'
    page.keyboard.press('Control+Shift+1')
    page.wait_for_function("model==='GPT-6.2 Sol' && value===1 && menu.hidden")
    page.wait_for_function("async () => (await getScan({type:'model-switcher-current-scan'})).lastShortcut?.running===false")
    assert page.locator('#draft').input_value()=='Draft message'
    print('PASS: scan, all levels, restoration, both shortcuts, draft and focus.')
    browser.close()
