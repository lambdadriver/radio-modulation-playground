#!/usr/bin/env python3
"""Offline browser tests. Run: python3 tests/ui_test.py [--screenshots]"""
import pathlib, sys, math
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
URL = (ROOT / 'Radio-Modulation-Playground.html').as_uri()
SHOTS = ROOT / 'screenshots'
results = []

def check(name, condition, detail=''):
    results.append((name, bool(condition)))
    print(('PASS ' if condition else 'FAIL ') + name + (f' — {detail}' if detail != '' else ''), flush=True)

def snap(pg):
    return pg.evaluate('RadioPlayground.snapshot()')

def wave(pg):
    return pg.evaluate('(()=>{RadioPlayground.refresh();return RadioPlayground.waveform()})()')

def crossings(a):
    return sum(1 for x, y in zip(a, a[1:]) if (x < 0 <= y) or (x >= 0 > y))

def difference(a, b):
    return sum(abs(x-y) for x, y in zip(a, b)) / len(a)

def set_slider(pg, ident, value):
    pg.locator('#'+ident).evaluate("""(el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}""", value)

def mode(pg, m):
    pg.click(f'[data-mode="{m}"]')

def preset(pg, f):
    pg.click(f'#presets [data-freq="{f}"]')

def position(pg):
    pg.locator('#wave').evaluate("(e)=>e.scrollIntoView({block:'center'})")
    b = pg.locator('#wave').bounding_box()
    return b['x'] + b['width'] * .45, b['y'] + b['height'] * .65

def key(pg, symbols='-.-./--.-', method='mouse', cdp=None):
    x, y = position(pg)
    if method == 'mouse':
        pg.mouse.move(x, y)
    elif method == 'keyboard':
        pg.locator('#wave').focus()
    dits=[80,130,105,150,95]
    dahs=[235,390,470,285,540]
    gaps=[180,320,240,420,150,360]
    n=0
    for i,c in enumerate(symbols):
        if c=='/':
            pg.wait_for_timeout(680 if method!='mouse' else 1100)
            continue
        xx=x+(n%3-1)*12
        yy=y+(n%2)*8
        if method=='mouse':
            pg.mouse.move(xx,yy);pg.mouse.down()
        elif method=='touch':
            cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':xx,'y':yy,'id':1}]})
        else:
            pg.keyboard.down('Space')
        pg.wait_for_timeout(dahs[n%len(dahs)] if c=='-' else dits[n%len(dits)])
        if method=='touch' and n%2==0:
            cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':xx+2,'y':yy+3,'id':1}]})
        if method=='keyboard' and c=='-':
            pg.keyboard.down('Space')  # auto-repeat must not add another symbol
        if method=='mouse':
            pg.mouse.up()
        elif method=='touch':
            cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        else:
            pg.keyboard.up('Space')
        n+=1
        if i<len(symbols)-1 and symbols[i+1]!='/':
            pg.wait_for_timeout(gaps[(n-1)%len(gaps)])

def reset_hidden(pg):
    # Use the existing Advanced control rather than changing internal state.
    was_open=pg.locator('#advCard').evaluate('(e)=>e.open')
    if not was_open: pg.locator('#advCard summary').click()
    pg.click('#btnResetHidden')
    if not was_open: pg.locator('#advCard summary').click()

def topmost(pg):
    position(pg)
    return pg.evaluate("""()=>{
      const w=document.getElementById('wave'),r=w.getBoundingClientRect();
      const pts=[[.5,.5],[.08,.08],[.92,.08],[.08,.92],[.92,.92]];
      return pts.every(([x,y])=>document.elementFromPoint(r.left+r.width*x,r.top+r.height*y)===w);
    }""")

def screenshot(pg, name, full=False):
    if '--screenshots' in sys.argv:
        SHOTS.mkdir(exist_ok=True)
        pg.evaluate("()=>{window.scrollTo(0,0);document.getElementById('toast').classList.remove('show')}")
        pg.mouse.move(0, 0)
        pg.wait_for_timeout(100)
        pg.screenshot(path=str(SHOTS/name), full_page=full)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = browser.new_context(viewport={'width':1280,'height':1000}, device_scale_factor=2)
    pg = ctx.new_page()
    errors, requests = [], []
    def monitor(page):
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('request', lambda r: requests.append(r.url) if not r.url.startswith(('file:', 'data:', 'blob:')) else None)
    monitor(pg)
    ctx.set_offline(True)
    pg.goto(URL)
    pg.wait_for_timeout(250)

    check('default dark theme', pg.locator('html').get_attribute('data-theme') == 'dark')
    initial = snap(pg)
    pg.wait_for_timeout(250)
    check('animation advances', snap(pg)['scroll'] > initial['scroll'])
    pg.click('#btnPlay')
    paused = snap(pg)
    pg.wait_for_timeout(200)
    check('pause freezes animation', not paused['playing'] and snap(pg)['scroll'] == paused['scroll'])

    expected = {
        146.52:'2 m ham (amateur radio)',
        154.010:'VHF high band public safety and business',
        154.265:'VHF high band public safety and business',
        155.400:'VHF high band public safety and business',
        155.7525:'VHF high band public safety and business',
        162.550:'NOAA Weather Radio',
        453.2125:'UHF business and public safety',
        769.24375:'700 MHz public safety narrowband',
        851.0125:'800 MHz public safety and SMR',
        851.450:'800 MHz public safety and SMR'
    }
    check('all preset chips covered', pg.locator('#presets button').count() == len(expected))
    for f, name in expected.items():
        keystr = format(f, '.10g')
        preset(pg, keystr)
        ok = snap(pg)['state']['freq'] == f and pg.inner_text('#bandName') == name and pg.inner_text('#freqDisplay') == keystr and '—' in pg.inner_text('#bandDetail')
        check(f'preset {keystr} MHz → {name}', ok, '' if ok else pg.inner_text('#bandName'))

    bands = [
        (30,'VHF low band public safety and business'),(50,'6 m ham (amateur radio)'),
        (87.9,'Other / mixed allocations'),(88,'FM broadcast'),(108,'Aviation'),
        (137,'Other / mixed allocations'),(144,'2 m ham (amateur radio)'),
        (150,'VHF high band public safety and business'),(162.41,'VHF high band public safety and business'),
        (162.425,'NOAA Weather Radio'),(174,'Other / mixed allocations'),
        (222,'1.25 m ham (amateur radio)'),(420,'70 cm ham (amateur radio)'),
        (450,'UHF business and public safety'),(470,'UHF TV / T-band'),
        (512,'Other / mixed allocations'),(758,'FirstNet Band 14'),
        (768,'Other / mixed allocations'),(769,'700 MHz public safety narrowband'),
        (788,'FirstNet Band 14'),(799,'700 MHz public safety narrowband'),
        (806,'800 MHz public safety and SMR'),(851,'800 MHz public safety and SMR'),
        (869,'Other / mixed allocations'),(902,'33 cm ham (amateur radio)'),
        (928,'Other / mixed allocations'),(1000,'Other / mixed allocations')
    ]
    actual = pg.evaluate('(fs)=>fs.map(f=>RadioPlayground.lookup(f).name)', [f for f,_ in bands])
    check('band boundaries and fallback', actual == [n for _,n in bands], [(f,a,n) for (f,n),a in zip(bands,actual) if a != n])

    for m in ['FM','AM','C4FM','P2']:
        mode(pg,m)
        check(f'{m} button selects mode', snap(pg)['state']['mode']==m and pg.locator(f'[data-mode="{m}"]').get_attribute('aria-pressed')=='true')
        counts=[]
        for v in [0,25000,50000,75000,100000]:
            set_slider(pg,'freq',v)
            counts.append(crossings(wave(pg)))
        check(f'{m} frequency increases visible zero crossings', all(a<b for a,b in zip(counts,counts[1:])), counts)
        check(f'{m} slider reaches 30–1000 MHz', snap(pg)['state']['freq']==1000)
        spec=pg.evaluate('RadioPlayground.spectrum()')
        check(f'{m} spectrum is finite and has signal', all(math.isfinite(v) for v in spec) and max(spec)>-20)

    pg.locator('#freq').focus()
    before=snap(pg)['state']['freq']
    pg.keyboard.press('ArrowLeft')
    check('frequency slider keyboard control', snap(pg)['state']['freq']<before)

    preset(pg,'155.7525')
    for m in ['FM','AM']:
        mode(pg,m)
        set_slider(pg,'depth',0)
        a=wave(pg); sa=pg.evaluate('RadioPlayground.spectrum()')
        set_slider(pg,'depth',100)
        b=wave(pg); sb=pg.evaluate('RadioPlayground.spectrum()')
        check(f'{m} depth/deviation slider changes waveform and spectrum', difference(a,b)>.05 and max(abs(x-y) for x,y in zip(sa,sb))>10)
        set_slider(pg,'tone',300)
        c=wave(pg)
        set_slider(pg,'tone',2500)
        d=wave(pg)
        check(f'{m} audio tone slider changes waveform', difference(c,d)>.05 and pg.inner_text('#toneOut')=='2500 Hz')

    mode(pg,'C4FM')
    a=wave(pg); seed=snap(pg)['state']['seed']
    pg.click('#btnNewData')
    check('new random dibits', snap(pg)['state']['seed']==seed+1 and difference(a,wave(pg))>.01)
    mode(pg,'P2')
    pg.click('#btnIn')
    inbound=wave(pg)
    check('Phase 2 inbound H-CPM has silent slot', snap(pg)['state']['dir']=='in' and sum(abs(v)<1e-9 for v in inbound)>300 and 'H-CPM' in pg.inner_text('#infoNote'))
    pg.click('#btnOut')
    check('Phase 2 outbound H-DQPSK', snap(pg)['state']['dir']=='out' and difference(inbound,wave(pg))>.1 and 'H-DQPSK' in pg.inner_text('#infoNote'))

    pg.click('#btnReset')
    check('reset controls', snap(pg)['state']['mode']=='FM' and snap(pg)['state']['freq']==155.7525)

    # Measure animation at low and high frequencies.
    rates=[]
    for v in [0,100000]:
        set_slider(pg,'freq',v)
        a=snap(pg)['scroll'];pg.click('#btnPlay');pg.wait_for_timeout(500);pg.click('#btnPlay')
        rates.append(snap(pg)['scroll']-a)
    check('higher frequency animates faster', rates[1]>rates[0]*2, [round(r,4) for r in rates])

    # Advanced settings.
    pg.locator('#advCard summary').click()
    check('advanced panel opens', pg.locator('#advCard').get_attribute('open') is not None)
    mode(pg,'AM')
    pg.click('#btnResetAdvanced')
    check('advanced reset controls',snap(pg)['state']['mode']=='FM')
    check('removed controls and modes are absent',pg.locator('#optField,[data-mode="CQPSK"],html.field').count()==0 and not any(t in pg.content().lower() for t in ['cqpsk','simulcast','fieldmode','big-button']))
    mode(pg,'AM')
    before=pg.locator('#wave').evaluate('(c)=>c.toDataURL()')
    pg.uncheck('#optEnvelope')
    check('envelope toggle changes drawing', before != pg.locator('#wave').evaluate('(c)=>c.toDataURL()'))
    pg.check('#optEnvelope')
    set_slider(pg,'speed',1.5)
    check('animation speed slider', snap(pg)['state']['speed']==1.5 and pg.inner_text('#speedOut')=='1.5×')
    pg.click('[data-night-color="green"]')
    check('green night selection', pg.locator('html').get_attribute('data-night')=='green')

    cycle=[]
    for expected_theme in ['night','dark','light','dark']:
        pg.click('#btnTheme')
        cycle.append(pg.locator('html').get_attribute('data-theme'))
        if expected_theme=='night':
            check('green night-vision rendering', pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--text').trim()")=='#1bb81b')
            mode(pg,'P2');preset(pg,'851.0125')
            screenshot(pg,'05-night-green.png')
    check('theme cycle',cycle==['night','dark','light','dark'],cycle)
    pg.click('#btnTheme')
    pg.click('[data-night-color="red"]')
    check('red night-vision rendering',pg.locator('html').get_attribute('data-night')=='red' and pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--text').trim()")=='#e01b1b')
    pg.click('#btnTheme');pg.click('#btnTheme')
    screenshot(pg,'04-bright.png')
    pg.click('#btnTheme')

    for ident in ['btnAboutHeader','btnAbout','btnHelpAbout']:
        if ident=='btnHelpAbout':
            pg.click('[data-view="help"]')
            check('Help tab and band table',pg.locator('#viewHelp').is_visible() and pg.locator('#bandTable tr').count()>15)
        pg.click('#'+ident)
        check(f'About via {ident}',pg.locator('#dlg').is_visible() and 'Some operators still call CQ the old way, right on the scope.' in pg.inner_text('#dlg') and 'Sources: RadioReference, NIFOG' in pg.inner_text('#dlg'))
        pg.click('#dlgBtns button')
    pg.click('#btnHome')
    check('home returns to playground',pg.locator('#viewPlay').is_visible())
    pg.click('[data-view="play"]')
    pg.locator('#advCard summary').click()
    pg.click('#btnReset')

    # Hidden CW mode.
    pg.click('#btnAboutHeader')
    for _ in range(7): pg.click('#aboutVer')
    pg.click('#dlgBtns button')
    check('CW starts hidden; version taps do not unlock it',not pg.locator('#btnCW').is_visible())

    key(pg,'....')
    check('incorrect Morse does not unlock',not snap(pg)['unlocked'])
    pg.wait_for_timeout(4200)
    check('Morse feedback resets after inactivity',snap(pg)['morse']=='' and not pg.locator('#morseStrip').is_visible())

    key(pg,'-.-.--.-'[:-2])
    check('incomplete CQ does not unlock',not snap(pg)['unlocked'])
    pg.wait_for_timeout(4200)

    key(pg,'-.-./')
    check('partial CQ does not unlock',not snap(pg)['unlocked'])
    pg.wait_for_timeout(4200)
    key(pg,'--.-')
    check('expired partial attempt is discarded',not snap(pg)['unlocked'])
    pg.wait_for_timeout(4200)

    x,y=position(pg)
    check('desktop canvas center is topmost',topmost(pg))
    pg.mouse.move(x,y)
    css=pg.locator('#wave').evaluate("""e=>{const s=getComputedStyle(e);return {cursor:s.cursor,touch:s.touchAction,select:s.userSelect}}""")
    check('canvas cursor and touch/selection styles',css=={'cursor':'pointer','touch':'none','select':'none'},css)
    pg.mouse.down()
    flash=pg.evaluate("""()=>{const f=document.getElementById('keyFlash'),s=document.getElementById('morseStrip');const e=document.elementFromPoint(...(()=>{const r=document.getElementById('wave').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})());return {flash:getComputedStyle(f).opacity,strip:s.classList.contains('show'),live:s.querySelectorAll('.live').length,top:e.id}}""")
    check('first tap immediately shows feedback',float(flash['flash'])>.8 and flash['strip'] and flash['live']==1 and flash['top']=='wave',flash)
    pg.wait_for_timeout(300)
    check('held press feedback changes to dah',pg.locator('#morseStrip .live.dah').count()==1)
    prevented=pg.locator('#wave').evaluate("""e=>['contextmenu','selectstart','dragstart'].map(t=>!e.dispatchEvent(new Event(t,{bubbles:true,cancelable:true})))""")
    check('context menu, selection and dragging prevented',all(prevented),prevented)
    pg.mouse.up()
    check('release records one dah',snap(pg)['morse']=='-',snap(pg)['morse'])

    # Release outside the canvas, then continue the same attempt.
    pg.wait_for_timeout(180)
    box=pg.locator('#wave').bounding_box()
    pg.mouse.down()
    pg.mouse.move(box['x']+box['width']+8,y)
    pg.wait_for_timeout(90)
    pg.mouse.up()
    check('release outside canvas records the press',snap(pg)['morse']=='-.',snap(pg)['morse'])
    reset_hidden(pg)

    key(pg,'-.-.')
    check('tap feedback shows dots and dashes',pg.locator('#morseStrip').is_visible() and pg.locator('#morseStrip .dah').count()==2 and pg.locator('#morseStrip .dit').count()==2,snap(pg)['morse'])
    if '--screenshots' in sys.argv:
        pg.evaluate("document.getElementById('toast').classList.remove('show')")
        pg.locator('#waveCard').screenshot(path=str(SHOTS/'08-keying-feedback.png'))
    pg.wait_for_timeout(3400)
    check('attempt remains after 3.4 seconds',snap(pg)['morse']=='-.-.',snap(pg)['morse'])
    reset_hidden(pg)

    key(pg,'-.-.--.-')
    check('CQ accepted despite missing letter pause',snap(pg)['unlocked'])
    reset_hidden(pg)

    before_play=snap(pg)['playing']
    key(pg,method='keyboard')
    check('keyboard Space on focused canvas unlocks CW',snap(pg)['unlocked'])
    check('keyboard keying does not toggle playback',snap(pg)['playing']==before_play)
    reset_hidden(pg)

    key(pg)
    check('Morse CQ unlocks CW',snap(pg)['unlocked'] and pg.locator('#btnCW').is_visible() and snap(pg)['state']['mode']=='CW')
    check('CW toast and tower',pg.inner_text('#toast')=='73 — you found the CW mode.' and pg.locator('#tower').is_visible())
    check('CW unlock saved',pg.evaluate("JSON.parse(localStorage.getItem('radioModulation.settings.v1')).cwUnlocked") is True)

    pg.click('#btnPlay')
    seen={}
    for _ in range(100):
        data=pg.evaluate("""()=>{RadioPlayground.refresh();const s=RadioPlayground.snapshot();return {key:s.cwKey,peak:Math.max(...RadioPlayground.spectrum())}}""")
        if data['key']==1 and 'on' not in seen:
            seen['on']=data['peak']
        if data['key']==0 and 'off' not in seen:
            seen['off']=data['peak']
        if len(seen)==2: break
        pg.wait_for_timeout(60)
    pg.click('#btnPlay')
    check('CW spectrum switches with keyed carrier',seen.get('on',-80)>-3 and seen.get('off',0)<-70,seen)
    cw=wave(pg)
    check('CW waveform contains on and off carrier',any(abs(v)>.9 for v in cw) and sum(v==0 for v in cw)>300)
    screenshot(pg,'03-cw.png')
    mode(pg,'FM')
    check('tower only shown in CW mode',not pg.locator('#tower').is_visible())
    mode(pg,'CW')
    pg.reload();pg.wait_for_timeout(150)
    check('CW unlock persists after reload',pg.locator('#btnCW').is_visible())
    mode(pg,'CW')
    pg.locator('#advCard summary').click()
    pg.click('#btnResetHidden')
    check('Advanced resets hidden mode',not pg.locator('#btnCW').is_visible() and snap(pg)['state']['mode']=='FM' and not snap(pg)['unlocked'])
    pg.reload();pg.wait_for_timeout(150)
    check('hidden-mode reset persists',not pg.locator('#btnCW').is_visible())

    def canvas_sizes():
        return pg.evaluate("""()=>['wave','spectrum'].map(id=>{let c=document.getElementById(id),r=c.getBoundingClientRect();return [c.width,c.height,Math.round(r.width*devicePixelRatio),Math.round(r.height*devicePixelRatio)]})""")
    sizes=canvas_sizes()
    check('canvas uses device pixel ratio',all(a==c and b==d for a,b,c,d in sizes),sizes)
    pg.set_viewport_size({'width':1000,'height':800});pg.wait_for_timeout(150)
    sizes=canvas_sizes()
    check('canvas resizes',all(a==c and b==d for a,b,c,d in sizes),sizes)
    pg.set_viewport_size({'width':1280,'height':1000});pg.wait_for_timeout(150)
    pg.click('#btnReset');pg.click('#btnPlay')
    screenshot(pg,'01-desktop-fm.png',True)
    mode(pg,'C4FM');preset(pg,'769.24375')
    screenshot(pg,'02-desktop-c4fm.png')

    mobile=browser.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
    mobile.set_offline(True)
    mp=mobile.new_page();monitor(mp);mp.goto(URL);mp.wait_for_timeout(200)
    mp.locator('[data-mode="AM"]').tap()
    check('mobile tap selects modulation',snap(mp)['state']['mode']=='AM')
    mp.locator('[data-freq="453.2125"]').tap()
    check('mobile preset tap',snap(mp)['state']['freq']==453.2125)
    check('mobile has no horizontal overflow',mp.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    mp.click('#btnPlay')
    screenshot(mp,'06-mobile.png',True)

    # Touch input through Chromium's native touch event dispatch.
    mp.wait_for_timeout(300)
    x,y=position(mp)
    cdp=mobile.new_cdp_session(mp)
    check('mobile canvas center is topmost',topmost(mp))
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':1}]})
    check('first mobile touch immediately shows feedback',mp.locator('#morseStrip').is_visible() and mp.locator('#keyFlash.active').count()==1)
    mp.wait_for_timeout(100)
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    check('first short mobile touch remains visible',snap(mp)['morse']=='.' and mp.locator('#morseStrip .dit').count()==1)
    reset_hidden(mp)

    x,y=position(mp)
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':1}]})
    mp.wait_for_timeout(300)
    cdp.send('Input.dispatchTouchEvent',{'type':'touchCancel','touchPoints':[]})
    check('interrupted long touch retains a dah',snap(mp)['morse']=='-',snap(mp)['morse'])
    reset_hidden(mp)

    key(mp,method='touch',cdp=cdp)
    check('touchscreen Morse CQ unlocks CW',snap(mp)['unlocked'],snap(mp)['morse'])
    if '--screenshots' in sys.argv:
        mp.locator('#wave').evaluate("(e)=>e.scrollIntoView({block:'center'})")
        mp.wait_for_timeout(3100)
        mp.screenshot(path=str(SHOTS/'07-mobile-cw.png'))
    mp.set_viewport_size({'width':320,'height':700});mp.wait_for_timeout(150)
    check('320px layout has no horizontal overflow',mp.evaluate('document.documentElement.scrollWidth<=innerWidth'))

    reduced=browser.new_context(viewport={'width':1100,'height':850},reduced_motion='reduce')
    rp=reduced.new_page();monitor(rp);rp.goto(URL)
    normal=browser.new_context(viewport={'width':1100,'height':850},reduced_motion='no-preference')
    np=normal.new_page();monitor(np);np.goto(URL)
    rp.wait_for_timeout(800)
    a=snap(rp)['scroll'];b=snap(np)['scroll']
    rp.wait_for_timeout(800)
    dr=snap(rp)['scroll']-a;dn=snap(np)['scroll']-b
    check('reduced motion slows animation',0<dr<dn*.6,[round(dr,4),round(dn,4)])

    legacy=browser.new_context(viewport={'width':1100,'height':850})
    lp=legacy.new_page();monitor(lp)
    lp.add_init_script("localStorage.setItem('radioModulation.settings.v1',JSON.stringify({theme:'light',fieldMode:true,cwUnlocked:true}))")
    lp.goto(URL);lp.wait_for_timeout(150)
    check('version 1.1.0 in page and ticker',lp.locator('.appver').all_text_contents()==['1.1.0','1.1.0'])
    lp.click('#btnAboutHeader')
    check('version 1.1.0 in About','Version 1.1.0' in lp.inner_text('#dlg'))
    lp.click('#dlgBtns button')
    lp.click('#btnTheme')
    check('old saved settings preserve unlock and remove obsolete mode',snap(lp)['unlocked'] and not lp.evaluate("document.documentElement.classList.contains('field') || 'fieldMode' in JSON.parse(localStorage.getItem('radioModulation.settings.v1'))"))

    check('no external network requests',not requests,requests)
    check('no console or page errors',not errors,errors)
    browser.close()

failed=sum(not ok for _,ok in results)
print(f'\n{len(results)-failed} passed, {failed} failed')
sys.exit(1 if failed else 0)
