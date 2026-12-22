"""Single-source R2 daily overlay applier for GitHub Pages artifact builds (Issue #7).

- Derives bundle_url host directly from --overlay-base (no duplicate hardcoded host).
- Enforces stale-data guard: refuses to apply an overlay whose `through` date is
  older than main's `guncel/coverage.json` `through` date.
- Verifies CNAME, SHA-256 of bundle & every file, strict allowlist (never touches
  `veri/daily-catalog.json` or any non-owned paths), and applies `unify_navigation`.
"""
import argparse
import hashlib
import io
import json
import re
import tarfile
from pathlib import Path, PurePosixPath
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

HOSTS = {"iklimanaliz.com.tr", "atlas.iklimanaliz.com.tr"}
OVERLAY_SCHEMA = "iklimanaliz.daily.overlay.v1"
YTD_OWNED = re.compile(r"^(meta_cur\.json|[A-Za-z0-9_]+_cur(_normal)?\.bin)$")
NABIZ_OWNED = re.compile(r"^nabiz_(\d{4}(-\d{4})?\.csv|clim\.json|meta\.json)$")


def require(ok, msg):
    if not ok:
        raise RuntimeError(msg)


def is_allowed_path(rel: str) -> bool:
    p = PurePosixPath(rel)
    if p.is_absolute() or ".." in p.parts:
        return False
    s = p.as_posix()
    if s.startswith("guncel/"):
        return len(p.parts) == 2 and bool(p.name)
    if s.startswith("veri/indisler/guncel/"):
        return len(p.parts) == 4 and bool(YTD_OWNED.match(p.name))
    if s.startswith("veri/nabiz/"):
        return len(p.parts) == 3 and bool(NABIZ_OWNED.match(p.name))
    return False


def derive_bundle_url(overlay_base: str, bundle_key: str) -> str:
    parts = urlsplit(overlay_base.rstrip("/"))
    require(parts.scheme in ("https", "http") and bool(parts.netloc), f"Invalid overlay base: {overlay_base}")
    clean_key = bundle_key.lstrip("/")
    return f"{parts.scheme}://{parts.netloc}/{clean_key}"


def is_stale(site_dir: Path, manifest_through: str) -> tuple:
    cov_path = site_dir / "guncel" / "coverage.json"
    if not cov_path.exists() or not manifest_through:
        return False, None
    try:
        main_through = json.loads(cov_path.read_text(encoding="utf-8")).get("through")
    except ValueError:
        return False, None
    if main_through and manifest_through < main_through:
        return True, main_through
    return False, main_through


def unify_navigation(site_dir: Path):
    """Preserve unified site header on overlaid guncel/ pages (mirrors publish_atlas.py)."""
    index_path = site_dir / "index.html"
    if not index_path.exists():
        return
    root = index_path.read_text(encoding="utf-8")
    header = re.search(r'<header id="ia-menu">.*?</header>', root, re.S)
    if not header or not all((site_dir / f).exists() for f in ("menu.css", "menu.js")):
        return
    assets = '<link rel="stylesheet" href="/menu.css">\n<script defer src="/menu.js"></script>\n'
    for name, url in [("index.html", "/guncel/"), ("gelecek.html", "/guncel/gelecek.html")]:
        path = site_dir / "guncel" / name
        if not path.exists():
            continue
        data = path.read_text(encoding="utf-8")
        if '<header id="ia-menu">' in data:
            continue
        old = re.search(r"<header\b.*?</header>", data, re.S)
        csv = re.search(r'<a\b[^>]*id="download"[^>]*>.*?</a>', old[0], re.S) if old else None
        if not csv or "</head>" not in data:
            continue
        active = '<a href="' + url + '"'
        nav = header[0].replace(' aria-current="page"', "").replace(active, active + ' aria-current="page"', 1)
        actions = '<div class="ia-tools"><a href="#method">Yöntem</a>' + csv[0] + "</div>"
        data = data.replace(old[0], actions, 1).replace("</head>", assets + "</head>", 1)
        data = data.replace("<body>", "<body>\n" + nav + "\n", 1)
        if nav in data:
            path.write_text(data, encoding="utf-8")


def apply_bundle(site_dir: Path, bundle_bytes: bytes, manifest: dict) -> int:
    cname = (site_dir / "CNAME").read_text(encoding="utf-8").strip()
    require(cname in HOSTS, f"Unexpected CNAME: {cname}")
    require(manifest.get("schema") == OVERLAY_SCHEMA, "Bad overlay schema")

    stale, main_through = is_stale(site_dir, manifest.get("through", ""))
    if stale:
        print(f"SKIP stale overlay ({manifest.get('through')} < main {main_through}); keeping main files.", flush=True)
        return 0

    require(len(bundle_bytes) == manifest["bundle_bytes"], "Overlay size mismatch")
    require(hashlib.sha256(bundle_bytes).hexdigest() == manifest["bundle_sha256"], "Overlay sha256 mismatch")

    expected = {e["path"]: e for e in manifest["files"]}
    extracted = 0
    with tarfile.open(fileobj=io.BytesIO(bundle_bytes), mode="r:gz") as tf:
        for m in tf.getmembers():
            require(m.isfile() and is_allowed_path(m.name) and m.name in expected, f"Rejected member: {m.name}")
            f = tf.extractfile(m)
            require(f is not None, f"Unreadable member: {m.name}")
            data = f.read()
            desc = expected[m.name]
            require(
                len(data) == desc["bytes"] and hashlib.sha256(data).hexdigest() == desc["sha256"],
                f"Member mismatch: {m.name}",
            )
            dest = (site_dir / m.name).resolve()
            require(site_dir.resolve() in dest.parents, f"Escape rejected: {m.name}")
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
            extracted += 1
    require(extracted == len(expected), f"Extracted {extracted} != {len(expected)}")
    unify_navigation(site_dir)
    return extracted


def fetch_and_apply(
    site_dir: Path,
    overlay_base: str,
    require_overlay: bool = False,
    expected_sha256: str = "",
) -> int:
    base = overlay_base.rstrip("/")
    try:
        req = Request(f"{base}/latest.json", headers={"User-Agent": "iklimanaliz-pages-build/1"})
        with urlopen(req, timeout=30) as r:
            manifest = json.loads(r.read())
    except HTTPError as e:
        if e.code == 404 and not require_overlay:
            print("No R2 daily overlay published yet; deploying static main snapshot as-is.", flush=True)
            return 0
        if e.code == 404:
            raise RuntimeError(f"Required R2 daily overlay missing (HTTP 404): {base}/latest.json") from e
        raise

    if expected_sha256:
        require(
            manifest.get("bundle_sha256") == expected_sha256,
            f"Overlay sha256 mismatch vs dispatch payload: {manifest.get('bundle_sha256')} != {expected_sha256}",
        )

    stale, main_through = is_stale(site_dir, manifest.get("through", ""))
    if stale:
        print(f"SKIP stale overlay ({manifest.get('through')} < main {main_through}); keeping main files.", flush=True)
        return 0

    bundle_url = derive_bundle_url(base, manifest["bundle_key"])
    with urlopen(Request(bundle_url, headers={"User-Agent": "iklimanaliz-pages-build/1"}), timeout=60) as r:
        bundle = r.read()
    count = apply_bundle(site_dir, bundle, manifest)
    print(f"Applied verified R2 daily overlay through {manifest['through']} ({count} files).", flush=True)
    return count


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--site", required=True)
    parser.add_argument("--overlay-base", required=True)
    parser.add_argument("--require-overlay", action="store_true")
    parser.add_argument("--expected-sha256", default="")
    args = parser.parse_args()
    fetch_and_apply(
        Path(args.site),
        args.overlay_base,
        require_overlay=args.require_overlay,
        expected_sha256=args.expected_sha256,
    )


if __name__ == "__main__":
    main()
