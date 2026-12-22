"""Pack each Three.js mission into a self-contained, file-openable HTML."""
from base64 import b64encode
import hashlib
import json
from pathlib import Path
import posixpath
import re

ROOT=Path(__file__).resolve().parents[1]
DIST=ROOT/'dist'



def data(mime, raw):
    return 'data:'+mime+';base64,'+b64encode(raw).decode('ascii')


def pack(name='Breakwater', entry='index.html', script='station.js', model='tide.glb'):
    output=ROOT/'build'/('PhaseOne-The-'+name+'.html')
    if name=='Rainline':
        output=ROOT/'build'/'PhaseOne-Rainline.html'
    if name=='Relay-Lab':
        output=ROOT/'build'/'PhaseOne-Relay-Lab.html'
    modules={'three':data('text/javascript',(DIST/'vendor/three.module.min.js').read_bytes())}
    resources={path:data(mime,(DIST/path).read_bytes()) for path,mime in (
        [('rainline.json','application/json'),('rainline.wasm','application/wasm')] if name=='Rainline' else
        [('relay.wasm','application/wasm'),('cinder.phaseone.json','application/json'),
         ('tide.world.json','application/json'),('current.world.json','application/json'),
         ('ember.expedition.json','application/json')]
        if name=='Relay-Lab' else [
        ('phaseone.wasm','application/wasm'),(name.lower()+'.bin','application/octet-stream'),
        (model,'model/gltf-binary')])}

    def module(path):
        # The static ES modules in this build only use named relative imports.
        def resolve(match):
            dep=posixpath.normpath(posixpath.join(posixpath.dirname(path),match[1]))
            if dep.startswith('../'):
                raise ValueError(dep)
            key='bw/'+dep
            if key not in modules:
                modules[key]=data('text/javascript',module(dep).encode())
            return "from '"+key+"'"
        source=(DIST/path).read_text()
        source=re.sub(r"from '(\.[^']+)'",resolve,source)
        for filename,url in resources.items():
            source=source.replace("'./"+filename+"'","'"+url+"'")
        return source

    main=module(script).replace("location.replace('./chamber.html?selftest=1')",
                                     "location.search='?station&selftest'")
    page=(DIST/entry).read_text()
    if name=='Rainline':
        page=page.replace('<link rel="stylesheet" href="./rainline.css">',
                          '<style>'+(DIST/'rainline.css').read_text()+'</style>')
    page=page.replace('<link rel="stylesheet" href="./station.css">',
                      '<style>'+(DIST/'station.css').read_text()+'</style>')
    page=page.replace('{"imports":{"three":"./vendor/three.module.min.js"}}',
                      json.dumps({"imports":modules},sort_keys=True))
    page=page.replace('<script type="module" src="./'+script+'"></script>',
                      '<script type="module">'+main+'</script>')
    if name=='Relay-Lab':
        # Relay navigation also contains local import controls.
        page=page.replace('<a href="./index.html">Station ↗</a>', '')
    else:
        page=re.sub(r'<nav>.*?</nav>', '<span>OFFLINE EDITION</span>', page)
    for leftover in ['src="./','href="./',"fetch('./","loadAsync('./","from './"]:
        if leftover in page:
            raise ValueError('Unpacked dependency '+leftover)
    notices='Three.js r169 • inlined loader imports\n'+(DIST/'vendor/LICENSE').read_text()
    notices+='\nQSOL-IMC • PhaseOne • Apache-2.0\n'+(DIST/'LICENSE').read_text()
    if name in ('Relay-Lab','Rainline'):
        notices+='\n'+(DIST/'NOTICE.txt').read_text()
    output.write_bytes((page+'\n<!-- '+notices.replace('--','- -')+' -->\n').encode())
    print(hashlib.sha256(output.read_bytes()).hexdigest(),output.name)


if __name__=='__main__':
    pack()
    pack("Foundry","foundry.html","forge.js","foundry.glb")
    pack("Relay-Lab","relay.html","lab.js",None)
    pack("Rainline","rainline.html","rainline.js",None)
