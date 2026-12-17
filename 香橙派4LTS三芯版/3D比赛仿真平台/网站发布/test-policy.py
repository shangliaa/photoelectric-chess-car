"""Run via python -B test-policy.py from the web release directory."""
import sys
from pathlib import Path
from zipfile import ZipFile
sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
from project_policy import Policy

with ZipFile('Python-Team.zip') as z:
    source={Path(n).stem:z.read(n).decode() for n in z.namelist()}
p=Policy(source)
obs=dict(time=0,pose=[0,0,0],goal=[-1300,0],scan=[400]*360,pieces=[])
assert p(obs)==[-10,10]
obs['pieces']=[dict(x=100,y=0)]
assert p(obs)==[25,25]
obs['scan'][0]=120
assert p(obs)==[-15,-15]
assert p.state['frames']==3 and not Policy(source).state
assert Policy('def decide(obs): return [7,9]')(obs)==[7,9]
for text in ('import os','from os import system','from aux import missing','def decide(obs): return decide(obs)','def decide(obs): return obs.keys()'):
    try: Policy({'main':text})(obs)
    except (ValueError,KeyError): pass
    else: raise AssertionError(text)
print('OK: camera, lidar, motor, helper, state, legacy, denied imports, recursion')
