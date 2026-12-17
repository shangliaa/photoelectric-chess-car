"""python -m pip install ziglang==0.14.1
python build.py main.c
python build.py main.cpp pid.cpp
"""
import subprocess, sys
from pathlib import Path
files=[Path(x).resolve(strict=True) for x in sys.argv[1:] or ['main.c']]
if any(f.suffix not in ('.c','.cpp','.cc') for f in files):
    raise SystemExit('Expected .c .cpp .cc files')
cpp=any(f.suffix!='.c' for f in files)
cmd=[sys.executable,'-m','ziglang','c++' if cpp else 'cc','-target','wasm32-freestanding','-nostdlib','-O2','-Wl,--no-entry','-Wl,--max-memory=4194304','-Wl,--strip-all']
if cpp:cmd+=['-fno-exceptions','-fno-rtti']
subprocess.run(cmd+['-I',str(Path(__file__).parent.resolve()),*map(str,files),'-o','drive.wasm'],check=True)
print('OK: drive.wasm')
