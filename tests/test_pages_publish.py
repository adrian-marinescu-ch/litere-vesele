import importlib.util
import io
import json
import stat
import tempfile
import unittest
import zipfile
from pathlib import Path

spec = importlib.util.spec_from_file_location("publish_pages", Path(__file__).parents[1] / "scripts/publish-pages.py")
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)


def build(root, version):
    root.mkdir(parents=True)
    (root / "index.html").write_text("index")
    (root / ".nojekyll").touch()
    (root / "version.json").write_text(json.dumps({"version": version}))
    entry = root / "releases" / version / "assets/js/main.js"
    entry.parent.mkdir(parents=True)
    entry.write_text("export {}")


class PublisherTests(unittest.TestCase):
    def test_only_same_repository_main_prs(self):
        def pr(number, repo, base):
            return {"number": number, "head": {"repo": {"full_name": repo}, "sha": str(number), "ref": "feature"},
                    "base": {"ref": base}}
        channels = p.current_channels("owner/repo", "main-sha", [
            pr(1, "owner/repo", "main"), pr(2, "fork/repo", "main"), pr(3, "owner/repo", "develop")])
        self.assertEqual(set(channels), {"main", "pr-1"})

    def test_replace_and_prune_independently(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            main, one, two, new = (root / name for name in ("main", "one", "two", "new"))
            for path, version in ((main, "m1"), (one, "a1"), (two, "b1"), (new, "a2")):
                build(path, version)
            site = root / "site"
            p.replace_site(site, "main", main)
            p.replace_site(site, "pr-1", one)
            p.replace_site(site, "pr-2", two)
            p.replace_site(site, "pr-1", new)
            self.assertEqual(p.verify_site(site), "m1")
            self.assertEqual(p.verify_site(site / "preview/pr-1"), "a2")
            self.assertEqual(p.verify_site(site / "preview/pr-2"), "b1")
            self.assertFalse((site / "preview/pr-1/releases/a1").exists())
            p.replace_site(site, "main", main)
            self.assertEqual(p.verify_site(site / "preview/pr-2"), "b1")
            entries = p.prune_previews(site, {"main": {}, "pr-2": {}},
                                       {"main": {}, "pr-1": {}, "pr-2": {}})
            self.assertEqual(set(entries), {"main", "pr-2"})
            self.assertFalse((site / "preview/pr-1").exists())
            self.assertEqual(p.verify_site(site / "preview/pr-2"), "b1")

    def test_cleanup_keeps_selected_and_potential_newer_builds(self):
        def artifact(id, name, repo=100):
            return {"id": id, "name": name, "workflow_run": {"head_repository_id": repo}}
        artifacts = [artifact(1, "lv-site-pr-1-10-1"), artifact(2, "lv-site-pr-1-11-1"),
                     artifact(3, "lv-site-pr-1-12-1"), artifact(4, "lv-site-pr-2-10-1"),
                     artifact(5, "lv-site-main-10-1", 999), artifact(6, "unrelated")]
        self.assertEqual(p.deletion_candidates(artifacts, {"main": {}, "pr-1": {}},
            {"pr-1": {"artifact_id": 2, "run_id": 11, "attempt": 1}}, 100, [7]), [1, 4, 7])

    def test_artifact_extraction_rejects_traversal_and_symlinks(self):
        for name, mode in (("../outside", stat.S_IFREG), ("link", stat.S_IFLNK)):
            data = io.BytesIO()
            with zipfile.ZipFile(data, "w") as archive:
                item = zipfile.ZipInfo(name)
                item.external_attr = (mode | 0o644) << 16
                archive.writestr(item, "bad")
            with tempfile.TemporaryDirectory() as temp:
                with self.assertRaises(ValueError):
                    p.safe_extract(data.getvalue(), Path(temp))

    def test_preview_comment_has_stable_and_versioned_links(self):
        message = p.preview_message(5, {"version": "v2", "sha": "abc"}, {"sha": "abc"},
                                    "https://example.test/litere-vesele/")
        self.assertIn("https://example.test/litere-vesele/preview/pr-5/?lv_build=v2", message)
        self.assertIn("Latest validated build", message)
        self.assertIn("Preview removed", p.preview_message(5, None, None, ""))


if __name__ == "__main__":
    unittest.main()
