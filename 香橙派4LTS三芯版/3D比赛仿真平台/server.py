import argparse
import json
import secrets
import traceback
import webbrowser
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from threading import Lock
from bridge import Car,Yolo,MODEL,ROOT,fingerprint,base64
from policy import Policy
from pathlib import Path

TOKEN = secrets.token_hex(24)
lock = Lock()
cars, policies, models = {},{},{}
sid = None

def route(url,d):
    global sid
    if url=='/status':
        return dict(hash=fingerprint(),onnx=MODEL.exists())
    if url=='/reset':
        sid = secrets.token_hex(8)
        cars.clear()
        policies.clear()
        for i,a in enumerate(d['teams']):
            if a['engine']=='project':
                cars[i] = Car(i,a)
                if a.get('model'):
                    data = a['model']
                    if models.get(i,(None,))[0]!=data:
                        models[i] = (data,Yolo(base64.b64decode(data)))
                    cars[i].model = models[i][1]
            if a.get('py'): policies[i] = Policy(a['py'])
        return dict(id=sid,hash=fingerprint())
    if url!='/tick' or sid!=d['id']: raise ValueError('会话已切换，请复位本页')
    return [cars[i].step(a) if i in cars else dict(pwm=policies[i](a)) if i in policies and a is not None else None
            for i,a in enumerate(d['data'])]

class Handler(BaseHTTPRequestHandler):
    disable_nagle_algorithm = True
    protocol_version = 'HTTP/1.1'
    def log_message(self,*args): pass
    def reply(self,data,kind='application/json',status=200):
        self.send_response(status)
        self.send_header('Content-Type',kind+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def valid(self):
        return self.headers.get('Host')==self.server.host
    def do_GET(self):
        if not self.valid() or self.path.split('?')[0] not in ('/','/index.html'):
            return self.reply(b'',status=404)
        doc = Path(__file__).with_name('index.html').read_bytes()
        self.reply(doc.replace(b'__LOCAL_TOKEN__',TOKEN.encode(),1),'text/html')
    def do_POST(self):
        size = int(self.headers.get('Content-Length',0))
        if not self.valid() or self.headers.get('X-Lab')!=TOKEN or not 0<size<=50_000_000:
            self.close_connection = True
            return self.reply(b'',status=403)
        try:
            d = json.loads(self.rfile.read(size))
            with lock:
                body = json.dumps(route(self.path,d),allow_nan=False,default=float).encode()
        except Exception as e:
            traceback.print_exc()
            return self.reply(json.dumps({'error':str(e)}).encode(),status=400)
        self.reply(body)

if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port',default=0,type=int)
    parser.add_argument('--quiet',action='store_true')
    flags = parser.parse_args()
    with ThreadingHTTPServer(('127.0.0.1',flags.port),Handler) as srv:
        srv.host = '127.0.0.1:'+str(srv.server_port)
        url = 'http://'+srv.host+'/'
        print('OPTOMECH',url,flush=True)
        if not flags.quiet: webbrowser.open(url)
        srv.serve_forever()
