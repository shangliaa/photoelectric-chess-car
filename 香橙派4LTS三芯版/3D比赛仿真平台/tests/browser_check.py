"""Test both launch modes with an isolated temporary localhost server."""
import subprocess as sp
import sys
from pathlib import Path
folder=Path('验证记录/20261216')
server=sp.Popen([sys.executable,'-B','server.py','--quiet','--port','18762'],stdout=sp.PIPE)
try:
    assert b'18762' in server.stdout.readline()
    for case in ('view','import','replay'):
        with (folder/(case+'.txt')).open('wb') as log:
            rc=sp.call(['node','tests/'+case+'.cjs'],stdout=log,stderr=sp.STDOUT)
        print(case,rc,flush=True)
        if rc:sys.exit(rc)
finally:
    server.terminate()
    server.wait()
