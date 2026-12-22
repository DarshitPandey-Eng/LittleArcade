"""Local-only launcher. Requires Python 3.8+."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import webbrowser

class GameFiles(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.wasm':'application/wasm', '.mjs':'text/javascript', '.js':'text/javascript'}

if __name__ == '__main__':
    os.chdir(Path(__file__).resolve().parent)
    for port in (8792, 8793, 0):
        try:
            server = ThreadingHTTPServer(('127.0.0.1', port), GameFiles)
            break
        except OSError:
            if not port:
                raise
    with server:
        url = 'http://127.0.0.1:%d/' % server.server_port
        print('Sunshift V5.2  |  '+url+'  |  Close this window to stop.', flush=True)
        webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
