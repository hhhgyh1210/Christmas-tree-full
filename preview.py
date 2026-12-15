"""Keep the original browser origin so the editor can find local drafts."""
from http.client import HTTPConnection, HTTPException
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from pathlib import Path
import sys
import webbrowser

ROOT = Path(__file__).resolve().parent
ADDRESS = ("127.0.0.1", 12251)
URL = "http://127.0.0.1:12251/"


class PreviewServer(ThreadingHTTPServer):
    allow_reuse_address = False


def serving_this_editor():
    conn = HTTPConnection(*ADDRESS, timeout=2)
    try:
        conn.request("GET", "/")
        response = conn.getresponse()
        index = (ROOT / "index.html").read_bytes()
        return response.status == 200 and response.read(len(index) + 1) == index
    except (OSError, HTTPException):
        return False
    finally:
        conn.close()


def main():
    handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT))
    try:
        server = PreviewServer(ADDRESS, handler)
    except OSError:
        if not serving_this_editor():
            sys.exit("无法启动本地预览。也可以双击同目录的 index.html 打开独立工作台。")
        server = None

    print("圣诞树工作台", URL, flush=True)
    if "--no-browser" not in sys.argv:
        webbrowser.open(URL)
    if server:
        print("使用时请保留此窗口，可以最小化。关闭窗口即可停止预览。")
        with server:
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass


if __name__ == "__main__":
    main()
