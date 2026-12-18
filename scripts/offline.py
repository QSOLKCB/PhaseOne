"""Pack just the Breakwater mission into one self-contained, file-openable HTML."""
from base64 import b64encode
import hashlib
import json
from pathlib import Path
import posixpath
import re

ROOT=Path(__file__).resolve().parents[1]
DIST=ROOT/'dist'
OUT=ROOT/'build'/'PhaseOne-The-Breakwater.html'


def data(mime, raw):
    return 'data:'+mime+';base64,'+b64encode(raw).decode('ascii')


def pack():
    modules={'three':data('text/javascript',(DIST/'vendor/three.module.min.js').read_bytes())}
    resources={name:data(mime,(DIST/name).read_bytes()) for name,mime in [
        ('phaseone.wasm','application/wasm'),('breakwater.bin','application/octet-stream'),
        ('tide.glb','model/gltf-binary')]}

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

    main=module('station.js').replace("location.replace('./chamber.html?selftest=1')",
                                     "location.search='?station&selftest'")
    page=(DIST/'index.html').read_text()
    page=page.replace('<link rel="stylesheet" href="./station.css">',
                      '<style>'+(DIST/'station.css').read_text()+'</style>')
    page=page.replace('{"imports":{"three":"./vendor/three.module.min.js"}}',
                      json.dumps({"imports":modules},sort_keys=True))
    page=page.replace('<script type="module" src="./station.js"></script>',
                      '<script type="module">'+main+'</script>')
    page=page.replace('<a href="./chamber.html">TRAINING CHAMBER ↗</a>', '<span>OFFLINE EDITION</span>')
    for leftover in ['src="./','href="./',"fetch('./","loadAsync('./","from './"]:
        if leftover in page:
            raise ValueError('Unpacked dependency '+leftover)
    notices='Three.js r169 • inlined loader imports\n'+(DIST/'vendor/LICENSE').read_text()
    notices+='\nQSOL-IMC • PhaseOne • Apache-2.0\n'+(DIST/'LICENSE').read_text()
    OUT.write_bytes((page+'\n<!-- '+notices.replace('--','- -')+' -->\n').encode())
    print(hashlib.sha256(OUT.read_bytes()).hexdigest(),OUT.name)


if __name__=='__main__':
    pack()
