"""Smoke-test the built game on a runner with matching Chrome and ChromeDriver."""
import base64
from functools import partial
import hashlib
import http.server
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess
import threading
import time
import urllib.request
import urllib.error

BUILD=Path("build")
DRIVER="http://127.0.0.1:9515"
session=""


def request(path, payload=None, method=None):
    body=None if payload is None else json.dumps(payload).encode()
    req=urllib.request.Request(DRIVER+session+path, data=body, method=method,
                               headers={"Content-Type":"application/json"})
    try:
        with urllib.request.urlopen(req,timeout=60) as response:
            return json.load(response)["value"]
    except urllib.error.HTTPError as e:
        raise RuntimeError(e.read().decode()) from e


def js(script):
    return request("/execute/sync",{"script":script,"args":[]})


def wait_for(condition):
    deadline=time.monotonic()+45
    while time.monotonic()<deadline:
        if js("return "+condition):
            return
        time.sleep(.2)
    raise RuntimeError("Timed out waiting for "+condition+" "+js("return document.body.innerText"))


def capture(name):
    data=base64.b64decode(request("/screenshot"))
    (BUILD/(name+".png")).write_bytes(data)
    return hashlib.sha256(data).hexdigest()


def chamber(url):
    request("/url",{"url":url+"chamber.html?selftest=1"})
    wait_for("document.getElementById('test-report')?.textContent")
    report=json.loads(js("return document.getElementById('test-report').textContent"))
    assert report["status"]=="PASS" and report["browserWebGL2"],report.get("error")
    snapshots=bytes.fromhex(report["snapshotsHex"])
    assert snapshots==(BUILD/"native.states").read_bytes()
    print("Training chamber browser replay",report["count"],hashlib.sha256(snapshots).hexdigest())
    request("/url",{"url":url+"chamber.html"})
    wait_for("document.getElementById('status')?.textContent.startsWith('READY')")
    assert js("return document.querySelector('nav a').href")==url+"index.html"


def test(url):
    receipt={"browser":js("return navigator.userAgent")}
    request("/url",{"url":url+"?station&selftest"})
    wait_for("document.querySelector('#test-report')?.textContent")
    report=json.loads(js("return document.querySelector('#test-report').textContent"))
    print("Browser replay",report,flush=True)
    assert report["status"]=="PASS" and report["frames"]==4
    assert report["sha256"]==hashlib.sha256((BUILD/"bw-native.states").read_bytes()).hexdigest()
    receipt["replay"]=report
    request("/url",{"url":url})
    wait_for("document.querySelector('#start')?.disabled === false")
    assert js("return Array.from(document.querySelectorAll('nav a'),a=>a.href)")==[
        url+"chamber.html",url+"foundry.html",url+"relay.html",url+"rainline.html"]
    receipt["menu"]=capture("menu")
    # A trusted WebDriver click exercises the normal entry gesture.
    start=request("/element",{"using":"css selector","value":"#start"})
    request("/element/"+next(iter(start.values()))+"/click",{})
    wait_for("document.querySelector('#hud').hidden===false")
    wait_for("document.querySelector('#objective').textContent==='Wake the tide engine'")
    locked=js("return document.pointerLockElement===document.querySelector('#view')")
    receipt["pointer_lock"]="granted" if locked else "fallback"
    if locked:
        receipt["locked_frame"]=capture("locked")
        request("/actions",{"actions":[{"type":"pointer","id":"mouse",
                "parameters":{"pointerType":"mouse"},"actions":[
                {"type":"pointerDown","button":2},
                {"type":"pause","duration":180},
                {"type":"pointerDown","button":0},
                {"type":"pointerUp","button":0},
                {"type":"pointerUp","button":2}]}]})
        wait_for("document.querySelector('#objective').textContent==='Link both side relays'")
        receipt["focused_pulse"]="PASS"
        js("document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyR'}))")
        wait_for("document.querySelector('#objective').textContent==='Wake the tide engine'")
        js("document.exitPointerLock()")
    else:
        js("document.querySelector('#pause').click()")
    wait_for("document.querySelector('#menu').hidden===false")
    # Exercise the unlocked input route in a regular browser session.
    js("document.querySelector('#view').requestPointerLock=undefined; document.querySelector('#start').click()")
    wait_for("document.querySelector('#hud').hidden===false")
    wait_for("document.querySelector('#objective').textContent==='Wake the tide engine'")
    wait_for("document.querySelector('#time').textContent!=='0.00 s'")
    receipt["deck"]=capture("deck")
    js("document.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}))")
    wait_for("document.querySelector('#objective').textContent==='Link both side relays'")
    # Walk to the north rail and verify the player marker actually moved.
    js("document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}))")
    wait_for("document.querySelector('#scope').dataset.z==='-6250'")
    js("document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyR'}))")
    wait_for("document.querySelector('#objective').textContent==='Wake the tide engine'")
    js("document.querySelector('#pause').click()")
    assert js("return !document.querySelector('#menu').hidden")
    assert js("return document.querySelector('#scope').dataset.z")== '4500'
    receipt["fallback"]="enter without firing, pulse, move to north limit, reset and pause"
    receipt["network"]=js("return performance.getEntriesByType('resource').map(x=>x.name)")
    assert all(r.startswith(url) for r in receipt["network"])
    standalone=BUILD/"PhaseOne-The-Breakwater.html"
    request("/url",{"url":standalone.resolve().as_uri()+"?station&selftest"})
    wait_for("document.querySelector('#test-report')?.textContent")
    offline=json.loads(js("return document.querySelector('#test-report').textContent"))
    assert offline==report,offline
    receipt["standalone_sha256"]=hashlib.sha256(standalone.read_bytes()).hexdigest()
    print(json.dumps(receipt,indent=2))
    (BUILD/"browser.json").write_text(json.dumps(receipt,indent=2)+"\n")


def foundry(url):
    path=url+"foundry.html"
    standalone=BUILD/"PhaseOne-The-Foundry.html"
    receipt={"browser":js("return navigator.userAgent"),
             "standalone_sha256":hashlib.sha256(standalone.read_bytes()).hexdigest()}
    digest=hashlib.sha256((BUILD/"fd-native.states").read_bytes()).hexdigest()
    for target,name in [(path,"http"),(standalone.resolve().as_uri(),"file")]:
        request("/url",{"url":target+"?selftest"})
        wait_for("document.getElementById('test-report')?.textContent")
        report=json.loads(js("return document.getElementById('test-report').textContent"))
        print("Foundry",name,report,flush=True)
        assert report=={"status":"PASS","frames":6,"sha256":digest},report
        assert js("return performance.getEntriesByType('resource').every(e=>"+
                  ("e.name.startsWith('"+url+"')" if name=="http" else
                   "e.name.startsWith('data:')||e.name.startsWith('blob:')")+")")
        receipt[name]=report
    receipt["pour"]=capture("pour")
    # Inspect the stream connection at the lower-resolution setting too.
    request("/url",{"url":path+"?selftest&frame=1695&eco"})
    wait_for("document.getElementById('test-report')?.textContent")
    report=json.loads(js("return document.getElementById('test-report').textContent"))
    assert report=={"status":"PASS","frames":1,"sha256":digest},report
    w,h,width,height=js("const c=document.getElementById('view');"
                        "return [c.clientWidth,c.clientHeight,c.width,c.height]")
    assert (width,height)==(int(w*.65),int(h*.65))
    receipt["pour_eco"]={"size":[width,height],"sha256":capture("pour-eco")}
    for tick in [330,1306,1382]:
        request("/url",{"url":path+"?selftest&frame="+str(tick)})
        wait_for("document.getElementById('test-report')?.textContent")
        assert json.loads(js("return document.getElementById('test-report').textContent"))["status"]=="PASS"
        receipt[str(tick)]=capture("works-"+str(tick))
    request("/url",{"url":path})
    wait_for("document.getElementById('start')?.disabled===false")
    assert js("return Array.from(document.querySelectorAll('nav a'),a=>a.href)")==[
        url+"index.html",url+"chamber.html"]
    receipt["menu"]=capture("foundry-menu")
    start=request("/element",{"using":"css selector","value":"#start"})
    request("/element/"+next(iter(start.values()))+"/click",{})
    wait_for("document.getElementById('hud').hidden===false")
    assert js("return document.getElementById('hud').dataset.shots")== "0"
    receipt["locked"]=js("return document.pointerLockElement===document.getElementById('view')")
    receipt["hall"]=capture("hall")
    # Hold focus through a rendered frame. The hands camera and sightline
    # are separate from the simulation replay and need their own capture.
    previous=js("document.dispatchEvent(new KeyboardEvent('keydown',{code:'ShiftLeft'}));"
                "return parseFloat(document.getElementById('time').textContent)")
    wait_for("parseFloat(document.getElementById('time').textContent)>"+str(previous))
    receipt["focus"]=capture("driver-focus")
    js("document.dispatchEvent(new KeyboardEvent('keyup',{code:'ShiftLeft'}))")
    js("for(const code of ['KeyR','Space'])document.dispatchEvent(new KeyboardEvent('keydown',{code}))")
    wait_for("document.getElementById('objective').textContent==='Prime both pumps'")
    js("document.dispatchEvent(new KeyboardEvent('keyup',{code:'Space'}))")
    assert int(js("return document.getElementById('hud').dataset.shots"))>=3
    js("document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyR'}))")
    wait_for("document.getElementById('hud').dataset.shots==='0'")
    js("document.getElementById('pause').click()")
    assert js("return !document.getElementById('menu').hidden")
    receipt["controls"]="enter without firing, hold to kill, release, restart, pause"
    (BUILD/"foundry-browser.json").write_text(json.dumps(receipt,indent=2)+"\n")


def relay(url):
    def link(source):
        raw=json.dumps(source,ensure_ascii=False,separators=(',',':')).encode()
        return url+'relay.html#le='+base64.b64encode(raw).decode()

    request('/url',{'url':url+'relay.html'})
    wait_for("document.querySelector('#result').textContent.includes('76 steps')")
    capture('relay-cinder')
    file_id=next(iter(request('/element',{'using':'css selector','value':'#file'}).values()))
    request('/element/'+file_id+'/value',{'text':str(Path('tests/switchback.phaseone.json').resolve())})
    wait_for("document.querySelector('#result').textContent.includes('57 steps')")
    capture('relay-switchback')
    small=dict(format='phaseone/1',name='Lab Δ',rooms=[],rows=['#####','#S.E#','#####'],
               cellMM=2000,clearanceMM=250,spawn=[3000,3000,'E'],route='EE',edges='2a',events='.E')
    request('/url',{'url':link(small)})
    wait_for("document.querySelector('#name').textContent==='Lab Δ'")
    js("document.getElementById('run').click()")
    wait_for("document.querySelector('#notice').textContent.includes('ROUTE COMPLETE')")
    js("document.getElementById('reset').click(); window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}))")
    wait_for("document.querySelector('#notice').textContent.includes('EXIT REACHED')")
    js("window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}))")
    request('/url',{'url':link(dict(small,edges='00'))})
    wait_for("document.querySelector('#notice').textContent.includes('Corridor mismatch')")
    assert js("return document.querySelector('#name').textContent")=='Lab Δ'
    request('/url',{'url':(BUILD/'PhaseOne-Relay-Lab.html').resolve().as_uri()})
    wait_for("document.querySelector('#result').textContent.includes('76 steps')")
    assert js("return performance.getEntriesByType('resource').every(e=>!e.name.startsWith('http'))")
    capture('relay-offline')
    request('/url',{'url':(BUILD/'PhaseOne-Relay-Lab.html').resolve().as_uri()+'#'+link(small).split('#')[1]})
    wait_for("document.querySelector('#name').textContent==='Lab Δ'")
    js("document.getElementById('example').click()")
    wait_for("document.querySelector('#result').textContent.includes('76 steps')")
    print('Relay Lab verified Pages, file picker, fragment, manual exit, replay and standalone')


def campaign(url):
    path=url+'relay.html?campaign'
    request('/url',{'url':path})
    wait_for("document.querySelector('#name').textContent==='Switchyard'")
    capture('campaign-start')
    js("document.querySelector('#skip').click()")
    wait_for("document.querySelector('#dispatch').open")
    assert js("return document.querySelector('[data-to=beacon]').disabled")
    capture('campaign-travel')
    js("document.querySelector('[data-to=pump]').click()")
    wait_for("document.querySelector('#name').textContent==='Saltwater pumps'")
    js("document.querySelector('#skip').click();document.querySelector('[data-to=hub]').click()")
    wait_for("document.querySelector('#result').textContent.startsWith('16 to exit')")
    request('/refresh',{})
    wait_for("document.querySelector('#progress').textContent.includes('41 steps')")
    wait_for("document.querySelector('#stats').textContent.includes('A ✓')")
    capture('campaign-return')

    # Import an editor checkpoint through the same local slot as Pages. Leave
    # one step before the last transfer, then let the player finish in C.
    world=json.loads(Path('src/web/tide.world.json').read_text())
    journey=json.loads(Path('tests/tide.journey.json').read_text())
    journey['legs'].pop()
    journey['legs'][-1]['walk']=journey['legs'][-1]['walk'][:-1]
    pair=json.dumps(dict(world=world,journey=journey))
    js("localStorage.setItem('level-edit:world:1:/Level-Edit/',"+json.dumps(pair)+")")
    request('/refresh',{})
    wait_for("!document.querySelector('#editor').hidden")
    js("document.querySelector('#editor').click()")
    wait_for("document.querySelector('#progress').textContent.includes('102 steps')")
    js("document.querySelector('#run').click()")
    wait_for("document.querySelector('#phase').textContent==='CAMPAIGN COMPLETE'")
    assert js("return document.querySelector('#summary').textContent.startsWith('125 steps')")
    capture('campaign-complete')
    js("document.querySelector('#closeBoard').click()")
    file_id=next(iter(request('/element',{'using':'css selector','value':'#file'}).values()))
    for source in ['src/web/tide.world.json','tests/tide.journey.json']:
        request('/element/'+file_id+'/value',{'text':str(Path(source).resolve())})
        if source.startswith('src/'):
            wait_for("document.querySelector('#name').textContent==='Switchyard'")
    wait_for("document.querySelector('#dispatch').open")
    assert js("return document.querySelector('#name').textContent==='Signal tower'")
    js("document.querySelector('#closeBoard').click();localStorage.removeItem('level-edit:world:1:/Level-Edit/')")
    journey['base']='0'*64
    fragment=base64.b64encode(json.dumps(journey).encode()).decode()
    request('/url',{'url':path+'#le='+fragment})
    wait_for("document.querySelector('#notice').textContent.includes('revision')")
    assert js("return document.querySelector('#name').textContent==='Signal tower'")

    request('/url',{'url':(BUILD/'PhaseOne-Relay-Lab.html').resolve().as_uri()})
    wait_for("document.querySelector('#name').textContent==='Cinder Exchange'")
    js("document.querySelector('#tidal').click()")
    wait_for("document.querySelector('#name').textContent==='Switchyard'")
    js("document.querySelector('#skip').click();document.querySelector('[data-to=turbine]').click()")
    wait_for("document.querySelector('#name').textContent==='Turbine hall'")
    assert js("return performance.getEntriesByType('resource').every(e=>!e.name.startsWith('http'))")
    capture('campaign-offline')
    print('LE-016 verified travel, return, local resume, editor import, automatic finish, file pair and offline')


def frontline(url):
    path=url+'relay.html?combat'
    request('/url',{'url':path})
    wait_for("document.querySelector('#name').textContent==='Flood dock'")
    wait_for("document.querySelector('#lock').textContent.includes('runner')")
    assert js("return document.querySelector('#skip').hidden&&document.querySelector('#run').hidden")
    capture('combat-dock')
    js("document.querySelector('#salvo').click()")
    wait_for("document.querySelector('#rounds').textContent.includes('5 / 12')")
    js("for(const code of ['KeyF','KeyR','Digit2'])window.dispatchEvent(new KeyboardEvent('keydown',{code}))")
    wait_for("document.querySelector('#rounds').textContent.includes('Tern')")
    key='phaseone:relay:1:/PhaseOne/relay.html'
    def saved():
        return json.loads(js("return localStorage.getItem('"+key+"')"))
    assert saved()['journey']['legs'][0]['actions']=='s0s0r2'
    request('/url',{'url':url+'relay.html?campaign'})
    wait_for("document.querySelector('#rounds').textContent.includes('Tern')")
    js("window.dispatchEvent(new KeyboardEvent('keydown',{code:'Digit1'}))")
    assert js("return document.querySelector('#rounds').textContent.includes('6 / 10')")
    # Editor handoff one tile from the return transfer. Walk the last step
    # in C, travel manually and check HP and both weapons at the new spawn.
    pair=saved()
    pair['journey']=json.loads(Path('tests/current.journey.json').read_text())
    pair['journey']['legs']=pair['journey']['legs'][:4]
    pair['journey']['legs'][-1]['actions']=pair['journey']['legs'][-1]['actions'][:-1]
    js("localStorage.setItem('level-edit:world:1:/Level-Edit/',"+json.dumps(json.dumps(pair))+");"
       "window.dispatchEvent(new Event('storage'));document.querySelector('#editor').click()")
    wait_for("document.querySelector('#name').textContent==='Intake ducts'")
    js("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}))")
    wait_for("document.querySelector('#dispatch').open")
    js("window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));document.querySelector('[data-to=dock]').click()")
    wait_for("document.querySelector('#name').textContent==='Flood dock'")
    assert js("return document.querySelector('#vitals').textContent")=='56 HP'
    assert js("return document.querySelector('#rounds').textContent.includes('1 / 16')")
    js("window.dispatchEvent(new KeyboardEvent('keydown',{code:'Digit1'}))")
    assert js("return document.querySelector('#rounds').textContent.includes('1 / 36')")
    capture('combat-return')
    request('/url',{'url':(BUILD/'PhaseOne-Relay-Lab.html').resolve().as_uri()})
    wait_for("document.querySelector('#name').textContent==='Cinder Exchange'")
    js("document.querySelector('#current').click()")
    wait_for("document.querySelector('#name').textContent==='Flood dock'")
    file_id=next(iter(request('/element',{'using':'css selector','value':'#file'}).values()))
    request('/element/'+file_id+'/value',{'text':str(Path('tests/current.journey.json').resolve())})
    wait_for("document.querySelector('#phase').textContent==='CAMPAIGN COMPLETE'")
    assert js("return document.querySelector('#summary').textContent.includes('40 HP')")
    assert js("return performance.getEntriesByType('resource').every(e=>!e.name.startsWith('http'))")
    capture('combat-finish')
    print('LE-017 verified combat, reload, weapon selection, return inventory and offline win')


def expedition(url):
    for tag,path in [('served',url+'relay.html?ember'),
                     ('offline',(BUILD/'PhaseOne-Relay-Lab.html').resolve().as_uri())]:
        request('/url',{'url':path})
        if tag=='offline':
            wait_for("document.querySelector('#name').textContent==='Cinder Exchange'")
            file_id=next(iter(request('/element',{'using':'css selector','value':'#file'}).values()))
            request('/element/'+file_id+'/value',{'text':str(Path('src/web/ember.expedition.json').resolve())})
        wait_for("document.querySelector('#dispatch').open && !document.querySelector('#recording').hidden")
        assert js("return document.querySelector('#finish').textContent.includes('155 turns')")
        js("const s=document.querySelector('#stage');s.selectedIndex=1;s.dispatchEvent(new Event('change'))")
        assert js("return document.querySelector('#point').textContent.includes('59 HP')")
        js("const s=document.querySelector('#scrub');s.value=s.max;s.dispatchEvent(new Event('input'))")
        assert js("return document.querySelector('#takeOver').disabled")
        js("const s=document.querySelector('#scrub');s.value=1;s.dispatchEvent(new Event('input'))")
        assert js("return document.querySelector('#point').textContent.includes('Swift 3/24')")
        capture('ember-review-'+tag)
        js("document.querySelector('#takeOver').click()")
        wait_for("document.querySelector('#name').textContent==='Foundry 43' && !document.querySelector('#dispatch').open")
        assert js("return document.querySelector('#turns').textContent.includes('Turn 49 ')")
        assert js("return document.querySelector('#rounds').textContent.includes('3 / 24')")
        js("window.dispatchEvent(new KeyboardEvent('keydown',{code:'Digit2'}))")
        assert js("return document.querySelector('#rounds').textContent.includes('Tern')")
        if tag=='offline':
            assert js("return performance.getEntriesByType('resource').every(e=>!e.name.startsWith('http'))")
        else:
            pair=json.loads(js("return localStorage.getItem('phaseone:relay:1:/PhaseOne/relay.html')"))
            assert pair['journey']['legs'][1]['actions']=='1s02'
        capture('ember-takeover-'+tag)
    print('LE-018 verified a stage takeover and independent play on Pages path and offline')


def rainline_field(path):
    # Load test fixtures through the public checkpoint reader, without game hooks.
    js("""
        const key='phaseone:rainline:1', c=JSON.parse(localStorage[key]), s=c.values;
        s[1]=0;s[2]=-21100;s[8]=6;s[5]=0;s[15+s[4]]=0;
        for(let i=0;i<9;i++)s[35+7*i]=0;
        localStorage[key]=JSON.stringify(c);
    """)
    def load():
        request('/url',{'url':path})
        wait_for("document.querySelector('#start')?.disabled===false")
        js("""
            const original=AudioBufferSourceNode.prototype.start;
            window.plays=[];
            AudioBufferSourceNode.prototype.start=function(...args){
                if(!this.loop)window.plays.push([this.buffer.length,this.playbackRate.value]);
                return original.apply(this,args);
            };
            document.querySelector('#world').requestPointerLock=undefined;
            document.querySelector('#resume').click()
        """)
    load()
    wait_for("document.querySelector('#note').textContent.includes('1 relay left')")
    capture('rainline-locked')
    js("window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}))")
    wait_for("window.plays.length>0")
    js("window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',repeat:true}))")
    time.sleep(.45)
    assert js("return window.plays") == [[2040,1]]
    js("""
        window.dispatchEvent(new KeyboardEvent('keyup',{code:'Space'}));
        window.dispatchEvent(new KeyboardEvent('keydown',{code:'Digit1'}));
    """)
    wait_for("document.querySelector('#ammo').textContent.includes('SWIFT')")
    js("""
        const key='phaseone:rainline:1', c=JSON.parse(localStorage[key]), s=c.values;
        s[8]=7;s[2]=-21600;localStorage[key]=JSON.stringify(c)
    """)
    load()
    wait_for("document.querySelector('#heading').textContent==='SIGNAL RESTORED'")
    js("""
        const key='phaseone:rainline:1', c=JSON.parse(localStorage[key]), s=c.values;
        s[2]=21600;s[8]=0;
        for(const [i,x] of [[0,-190],[1,0],[8,200]]) {
            let k=33+7*i;s[k]=x;s[k+1]=20950;s[k+2]=2;s[k+3]=160;
        }
        localStorage[key]=JSON.stringify(c)
    """)
    load()
    wait_for("document.querySelector('#target').textContent.includes('3 station drones')")
    capture('rainline-patrol')
    # Look upstream and back across the ridge outside the former storm edge.
    for tag,x,z,yaw,pitch in [('river',11300,24700,-.23,-.08),('ridge',29600,11000,1.04,-.36)]:
        js(f'''
            const key='phaseone:rainline:1', c=JSON.parse(localStorage[key]);
            c.values[1]={x};c.values[2]={z};c.yaw={yaw};c.pitch={pitch};
            localStorage[key]=JSON.stringify(c);
        ''')
        load()
        wait_for("document.querySelector('#target').textContent.includes('3 station drones')")
        wait_for("document.querySelector('#explore').textContent.length>0")
        assert js("return !document.querySelector('#note').textContent.includes('Storm boundary')")
        capture('rainline-'+tag)


def rainline(url):
    for tag,path in [('site',url+'rainline.html'),('file',(BUILD/'PhaseOne-Rainline.html').resolve().as_uri())]:
        request('/url',{'url':path})
        wait_for("document.querySelector('#start')?.disabled===false")
        capture('rainline-title-'+tag)
        js("document.querySelector('#world').requestPointerLock=undefined;document.querySelector('#start').click()")
        wait_for("document.querySelector('#target').textContent.includes('drones')")
        capture('rainline-play-'+tag)
        js("window.dispatchEvent(new KeyboardEvent('keydown',{code:'Tab'}))")
        wait_for("document.querySelectorAll('#inks button').length===15")
        js("document.querySelectorAll('#models button')[2].click(); document.querySelector('#inks button:last-child').click()")
        wait_for("document.querySelector('#finish').textContent.includes('KINTSUGI')")
        capture('rainline-rack-'+tag)
        js("document.querySelector('#back').click()")
        wait_for("document.querySelector('#ammo').textContent.includes('KESTREL')")
        js("window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}))")
        wait_for("!document.querySelector('#ammo b').textContent.startsWith('12 /')")
        js("window.dispatchEvent(new KeyboardEvent('keyup',{code:'Space'})); document.querySelector('#pause').click()")
        js("document.querySelector('#save').click()")
        if tag=='site':
            request('/url',{'url':path})
            wait_for("document.querySelector('#start')?.disabled===false")
            js("document.querySelector('#world').requestPointerLock=undefined;document.querySelector('#resume').click()")
            wait_for("document.querySelector('#ammo').textContent.includes('KINTSUGI')")
            capture('rainline-resume')
            rainline_field(path)
        else:
            assert js("return performance.getEntriesByType('resource').every(e=>!e.name.startsWith('http'))")
        assert js("return document.getElementById('world').getContext('webgl2').getError()===0")
        print('Rainline browser passed',tag,flush=True)


if __name__=="__main__":
    # Only expose the built site, mounted under the project path used on Pages.
    site=TemporaryDirectory()
    (Path(site.name)/"PhaseOne").symlink_to(Path("dist").resolve(),target_is_directory=True)
    server=http.server.ThreadingHTTPServer(("127.0.0.1",0),
        partial(http.server.SimpleHTTPRequestHandler,directory=site.name))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    driver=subprocess.Popen(["chromedriver","--port=9515"])
    try:
        for attempt in range(60):
            if driver.poll() is not None:
                raise RuntimeError("ChromeDriver exited")
            try:
                request("/status")
                break
            except urllib.error.URLError:
                time.sleep(.15)
        value=request("/session",{"capabilities":{"alwaysMatch":{
            "browserName":"chrome","goog:chromeOptions":{"args":[
                "--headless=new","--enable-unsafe-swiftshader","--use-angle=swiftshader",
                "--window-size=1280,800","--disable-dev-shm-usage"
            ]},"goog:loggingPrefs":{"browser":"ALL"}}}})
        session="/session/"+value["sessionId"]
        url="http://127.0.0.1:%d/PhaseOne/"%server.server_port
        rainline(url)
        relay(url)
        campaign(url)
        frontline(url)
        expedition(url)
        chamber(url)
        test(url)
        foundry(url)
    finally:
        try:
            if session:
                for msg in request("/se/log",{"type":"browser"}):
                    if msg['level']=='SEVERE':
                        print(msg["message"][:2000])
                request("",method="DELETE")
        finally:
            driver.terminate()
            driver.wait(timeout=10)
            server.shutdown()
            server.server_close()
            site.cleanup()
