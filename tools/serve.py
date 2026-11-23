"""Serve the local frontend on a stable origin so saved outfits survive a restart."""
import argparse
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import urlopen

root=Path(__file__).resolve().parents[1]

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=4177)
    parser.add_argument('--open',action='store_true')
    args=parser.parse_args()
    handler=partial(SimpleHTTPRequestHandler,directory=str(root))
    for port in range(args.port,args.port+10):
        url=f'http://127.0.0.1:{port}'
        try:server=ThreadingHTTPServer(('127.0.0.1',port),handler)
        except OSError:
            try:
                with urlopen(url+'/theme/main.js',timeout=.6) as res:
                    ours=res.read()==(root/'theme/main.js').read_bytes()
            except OSError:ours=False
            if not ours:continue
            if args.open:webbrowser.open(url)
            print(url,flush=True);return
        print(url,flush=True)
        if args.open:webbrowser.open(url)
        with server:
            try:server.serve_forever()
            except KeyboardInterrupt:pass
        return
    raise SystemExit('本地前端端口已被占用，请通过 --port 选择其他端口。')
if __name__=='__main__':main()
