"""Rebuild the portable bundle for UI/CAD changes and report contract drift."""
from pathlib import Path
from subprocess import run
import sys
from bridge import ROOT, fingerprint

here = Path(__file__).resolve().parent
html = here/'index.html'
stamp = here/'verified-source.txt'
inputs = [here/'build.cjs',here/'package-lock.json',*list((here/'src').glob('*')),
          ROOT/'小车建模推板/差速推板/浅V推板.STL',
          ROOT/'小车建模推板/差速推板-288mm加宽版/浅V推板-288.STL']
if not html.exists() or any(p.stat().st_mtime_ns > html.stat().st_mtime_ns for p in inputs):
    print('正在重新打包场景和便携控制器')
    run(['node','build.cjs'],cwd=here,check=True)
current = fingerprint()
if '--verify' in sys.argv:
    run([sys.executable,'-B','check.py'],cwd=here,check=True)
    for case in ('edge','wall'):
        run([sys.executable,'-B','tests/'+case+'.py'],cwd=here,check=True)
    run(['node','tests/match.cjs'],cwd=here,check=True)
    run(['node','tests/match.cjs','--online'],cwd=here,check=True)
    if fingerprint()!=current:
        raise RuntimeError('测试期间工程源文件已更新，请重测')
    stamp.write_text(current,encoding='ascii')
elif not stamp.exists() or stamp.read_text(encoding='ascii').strip()!=current:
    print('活动工程已更新，复位会加载新源码。需核对便携实现并运行同步检查。')
