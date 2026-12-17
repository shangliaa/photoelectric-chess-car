from pathlib import Path
import zipfile, json, hashlib
here = Path(__file__).resolve().parent
files = sorted((here/'dist').iterdir())
assert all(p.is_file() and p.suffix in {'.pdf','.js','.html','.bin','.txt','.whl','.mjs','.json','.wasm','.zip'} for p in files)
manifest = {p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in files}
out = here/'OPTOMECH-web.zip'
with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED) as pack:
    for p in files:
        pack.write(p, p.name)
with zipfile.ZipFile(out) as pack:
    assert pack.testzip() is None
    assert all(hashlib.sha256(pack.read(n)).hexdigest()==h for n,h in manifest.items())
(here/'release.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
print(len(manifest),out.stat().st_size)
