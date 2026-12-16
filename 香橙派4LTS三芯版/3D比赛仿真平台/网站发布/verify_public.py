"""Verify anonymous HTTPS downloads against the local web release."""
import hashlib
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import urlopen

def main(base):
    parsed = urlsplit(base)
    if parsed.scheme != "https" or parsed.query or parsed.fragment or parsed.username:
        raise SystemExit("Use a public HTTPS directory without credentials or query")
    hashes = json.loads(Path(__file__).with_name("release.json").read_text("utf-8"))
    def check(name):
        try:
            with urlopen(urljoin(base.rstrip("/") + "/", name), timeout=45) as r:
                actual = hashlib.sha256(r.read(32 * 1024 * 1024)).hexdigest()
                mime = r.headers.get_content_type()
                ok = r.status == 200 and actual == hashes[name or "index.html"]
                print(name or "/", r.status, mime, "OK" if ok else "MISMATCH", flush=True)
                return ok
        except OSError as e:
            print(name or "/", str(e), flush=True)
            return False
    with ThreadPoolExecutor(4) as pool:
        return int(not all(list(pool.map(check, ["", *hashes]))))

if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1]))
