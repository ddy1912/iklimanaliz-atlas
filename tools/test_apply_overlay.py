import gzip
import hashlib
import io
import json
import tarfile
import tempfile
import unittest
from pathlib import Path

import apply_overlay as ao


def make_bundle(files: dict, through="2026-12-16"):
    buf = io.BytesIO()
    entries = []
    with gzip.GzipFile(filename="", mode="wb", fileobj=buf, compresslevel=6, mtime=0) as gz:
        with tarfile.open(fileobj=gz, mode="w") as tf:
            for rel, raw in sorted(files.items()):
                info = tarfile.TarInfo(name=rel)
                info.size = len(raw)
                info.mtime = 0
                tf.addfile(info, io.BytesIO(raw))
                entries.append({"path": rel, "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()})
    data = buf.getvalue()
    sha = hashlib.sha256(data).hexdigest()
    manifest = {
        "schema": ao.OVERLAY_SCHEMA,
        "through": through,
        "bundle_key": f"daily-overlay/v1/bundles/{sha}.tar.gz",
        "bundle_bytes": len(data),
        "bundle_sha256": sha,
        "files": entries,
    }
    return data, manifest


class TestApplyOverlay(unittest.TestCase):
    def test_derive_bundle_url_uses_overlay_base_host(self):
        self.assertEqual(
            ao.derive_bundle_url("https://veri.iklimanaliz.com.tr/daily-overlay/v1", "daily-overlay/v1/bundles/abc.tar.gz"),
            "https://veri.iklimanaliz.com.tr/daily-overlay/v1/bundles/abc.tar.gz",
        )

    def test_stale_overlay_skipped_and_newer_applied_with_unify_navigation(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp)
            (site / "guncel").mkdir()
            (site / "veri").mkdir()
            (site / "CNAME").write_text("iklimanaliz.com.tr\n")
            (site / "menu.css").write_text("/* menu */")
            (site / "menu.js").write_text("// menu")
            (site / "index.html").write_text(
                '<html><body><header id="ia-menu"><a href="/guncel/">Güncel</a></header></body></html>'
            )
            (site / "veri" / "daily-catalog.json").write_text('{"keep":true}')
            (site / "guncel" / "coverage.json").write_text(json.dumps({"through": "2026-12-15"}))
            (site / "guncel" / "series.js").write_text("main-2026-12-15")

            # Stale overlay (2026-12-14 < 2026-12-15) must be skipped.
            stale_b, stale_m = make_bundle({"guncel/series.js": b"old-2026-12-14"}, through="2026-12-14")
            self.assertEqual(ao.apply_bundle(site, stale_b, stale_m), 0)
            self.assertEqual((site / "guncel" / "series.js").read_text(), "main-2026-12-15")

            # Newer overlay (2026-12-16) applied, daily-catalog.json untouched, header unified.
            raw_guncel = b'<html><head></head><body><header><a id="download" href="grid.csv">CSV</a></header></body></html>'
            new_b, new_m = make_bundle(
                {
                    "guncel/series.js": b"new-2026-12-16",
                    "guncel/index.html": raw_guncel,
                    "guncel/coverage.json": json.dumps({"through": "2026-12-16"}).encode(),
                },
                through="2026-12-16",
            )
            self.assertEqual(ao.apply_bundle(site, new_b, new_m), 3)
            self.assertEqual((site / "guncel" / "series.js").read_text(), "new-2026-12-16")
            self.assertEqual((site / "veri" / "daily-catalog.json").read_text(), '{"keep":true}')
            self.assertIn('<header id="ia-menu">', (site / "guncel" / "index.html").read_text())
            self.assertIn('aria-current="page"', (site / "guncel" / "index.html").read_text())

    def test_disallowed_paths_rejected(self):
        self.assertFalse(ao.is_allowed_path("veri/daily-catalog.json"))
        self.assertFalse(ao.is_allowed_path("guncel/../CNAME"))
        self.assertFalse(ao.is_allowed_path("index.html"))

    def test_require_overlay_fails_on_404_and_expected_sha_mismatch(self):
        from unittest import mock
        from urllib.error import HTTPError

        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp)
            (site / "CNAME").write_text("iklimanaliz.com.tr\n")

            err404 = HTTPError("https://example.com/latest.json", 404, "Not Found", {}, None)
            with mock.patch.object(ao, "urlopen", side_effect=err404):
                # Optional mode (pre-cutover) safely returns 0 on 404.
                self.assertEqual(ao.fetch_and_apply(site, "https://example.com/daily-overlay/v1"), 0)
                # Required mode (repository_dispatch after cutover) must raise on 404.
                with self.assertRaises(RuntimeError):
                    ao.fetch_and_apply(site, "https://example.com/daily-overlay/v1", require_overlay=True)

            b, m = make_bundle({"guncel/series.js": b"v2"}, through="2026-12-16")

            class _Resp:
                def __init__(self, payload):
                    self._p = payload
                def read(self):
                    return self._p
                def __enter__(self):
                    return self
                def __exit__(self, *a):
                    return False

            def fake_open(req, timeout=30):
                if req.full_url.endswith("/latest.json"):
                    return _Resp(json.dumps(m).encode())
                return _Resp(b)

            with mock.patch.object(ao, "urlopen", side_effect=fake_open):
                with self.assertRaises(RuntimeError):
                    ao.fetch_and_apply(
                        site,
                        "https://example.com/daily-overlay/v1",
                        require_overlay=True,
                        expected_sha256="0" * 64,
                    )
                self.assertEqual(
                    ao.fetch_and_apply(
                        site,
                        "https://example.com/daily-overlay/v1",
                        require_overlay=True,
                        expected_sha256=m["bundle_sha256"],
                    ),
                    1,
                )


if __name__ == "__main__":
    unittest.main()
