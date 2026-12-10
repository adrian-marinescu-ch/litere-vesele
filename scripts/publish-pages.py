"""Reconcile the public Pages tree from validated, same-repository build artifacts.

Run only from the trusted default branch. Downloaded files are static data;
never execute PR scripts, install their dependencies or extract into checkout.
"""
import io
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path, PurePosixPath
from urllib.parse import urlencode

VERSION = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,127}\Z")
CHANNEL = re.compile(r"(?:main|pr-[1-9][0-9]*)\Z")
BUILD_NAME = re.compile(r"lv-site-(main|pr-[1-9][0-9]*)-([0-9]+)-([0-9]+)\Z")
STATE_NAME = re.compile(r"lv-pages-state-([0-9]+)-([0-9]+)\Z")
MARKER = "<!-- litere-vesele-preview -->"
MAX_BYTES = 100 * 1024 * 1024


def gh(endpoint, *, paginate=False, method="GET", body=None, binary=False):
    args = ["gh", "api", "--method", method, endpoint]
    if paginate:
        args += ["--paginate", "--slurp"]
    if body is not None:
        args += ["--input", "-"]
    result = subprocess.run(args, input=None if body is None else json.dumps(body).encode(),
                            stdout=subprocess.PIPE, check=True).stdout
    if binary:
        return result
    return json.loads(result) if result else None


def collection(endpoint, key=None):
    sep = "&" if "?" in endpoint else "?"
    pages = gh(endpoint + sep + "per_page=100", paginate=True)
    return [item for page in pages for item in (page[key] if key else page)]


def safe_extract(data, output):
    """No traversal, symlinks, special files, duplicate paths or zip bombs."""
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        members = archive.infolist()
        if len(members) > 10000 or sum(item.file_size for item in members) > MAX_BYTES:
            raise ValueError("Artifact exceeds static-site limits")
        names = set()
        for item in members:
            name = item.filename
            path = PurePosixPath(name)
            mode = (item.external_attr >> 16) & 0xFFFF
            if (not path.parts or path.is_absolute() or ".." in path.parts or "\\" in name
                    or any(part.lower() == ".git" for part in path.parts)
                    or stat.S_IFMT(mode) not in (0, stat.S_IFREG, stat.S_IFDIR)
                    or path in names):
                raise ValueError("Unsafe artifact path: " + name)
            names.add(path)
        archive.extractall(output)


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def verify_site(site):
    version = read_json(site / "version.json")["version"]
    if not isinstance(version, str) or not VERSION.fullmatch(version):
        raise ValueError("Invalid build version")
    if not (site / "index.html").is_file() or not (site / ".nojekyll").is_file():
        raise ValueError("Missing HTML or .nojekyll")
    releases = site / "releases"
    if {p.name for p in releases.iterdir()} != {version}:
        raise ValueError("Expected exactly one versioned release")
    if not (releases / version / "assets/js/main.js").is_file():
        raise ValueError("Missing entrypoint")
    return version


def current_channels(repo, default_sha, prs):
    channels = {"main": {"sha": default_sha, "branch": "main"}}
    for pr in prs:
        if (pr["base"]["ref"] == "main" and pr["head"].get("repo")
                and pr["head"]["repo"]["full_name"] == repo):
            channels["pr-" + str(pr["number"])] = {
                "sha": pr["head"]["sha"], "branch": pr["head"]["ref"],
            }
    return channels


def channel_site(root, channel):
    if not CHANNEL.fullmatch(channel):
        raise ValueError("Invalid channel")
    return root if channel == "main" else root / "preview" / channel


def replace_site(root, channel, source):
    """Production replacement must not erase unrelated previews."""
    dest = channel_site(root, channel)
    if channel == "main":
        root.mkdir(parents=True, exist_ok=True)
        for child in root.iterdir():
            if child.name != "preview":
                if child.is_dir():
                    shutil.rmtree(child)
                else:
                    child.unlink()
        for child in source.iterdir():
            if child.name == "preview":
                raise ValueError("Build may not contain other previews")
            if child.is_dir():
                shutil.copytree(child, root / child.name)
            else:
                shutil.copy2(child, root / child.name)
    else:
        if dest.exists():
            shutil.rmtree(dest)
        shutil.copytree(source, dest)


def prune_previews(root, channels, entries):
    preview = root / "preview"
    if preview.exists():
        for path in preview.iterdir():
            if path.name not in channels or path.name not in entries:
                if path.is_dir():
                    shutil.rmtree(path)
                else:
                    path.unlink()
        if not any(preview.iterdir()):
            preview.rmdir()
    return {key: value for key, value in entries.items() if key in channels}


def deletion_candidates(artifacts, channels, entries, repo_id, old_snapshots):
    """Only captured, superseded artifacts. Never delete an in-flight newer build."""
    delete = []
    for artifact in artifacts:
        run = artifact.get("workflow_run") or {}
        if run.get("head_repository_id") != repo_id:
            continue
        match = BUILD_NAME.fullmatch(artifact["name"])
        if match:
            channel, run_id, attempt = match.groups()
            selected = entries.get(channel)
            if channel not in channels:
                delete.append(artifact["id"])
            elif selected and artifact["id"] != selected["artifact_id"]:
                # Preserve potential newer results for a later reconcile.
                if (int(run_id), int(attempt)) < (selected["run_id"], selected["attempt"]):
                    delete.append(artifact["id"])
    return sorted(set(delete + old_snapshots))


def preview_message(number, entry, desired, pages_url):
    if desired is None:
        return MARKER + "\nPreview removed: this pull request is closed."
    if entry is None:
        return MARKER + "\nPreview unavailable until a successful versioned build completes."
    url = pages_url.rstrip("/") + "/preview/pr-" + str(number) + "/"
    # The canonical link stays stable; the explicit version query bypasses stale HTML on first visit.
    fresh = url + "?lv_build=" + entry["version"]
    status = "Latest validated build" if entry["sha"] == desired["sha"] else "Previous validated build (new commit not yet published)"
    return (MARKER + "\n**Litere Vesele preview:** [Open preview](" + fresh + ")\n\n"
            + status + ": \x60" + entry["sha"][:12] + "\x60.\n\n"
            + "Stable URL: " + url + "\n\nPreview files are removed automatically when this PR closes.")


class Publisher:
    def __init__(self):
        self.repo = os.environ["GITHUB_REPOSITORY"]
        self.api = "repos/" + self.repo
        self.state = Path(os.environ["STATE_DIR"])
        self.plan = Path(os.environ["PUBLISH_PLAN"])
        self.repo_id = gh(self.api)["id"]

    def artifacts(self):
        return collection(self.api + "/actions/artifacts", "artifacts")

    def download(self, artifact_id, directory):
        safe_extract(gh(self.api + "/actions/artifacts/" + str(artifact_id) + "/zip",
                        binary=True), directory)

    def workflow_runs(self, workflow, **filters):
        return collection(self.api + "/actions/workflows/" + workflow + "/runs?" +
                          urlencode(filters), "workflow_runs")

    def restore(self, artifacts):
        # Only snapshots from successful runs of the trusted publisher on main.
        valid_runs = {r["id"]: r for r in self.workflow_runs(
            "publish-pages.yml", branch="main", status="success")
            if r.get("head_repository", {}).get("full_name") == self.repo}
        candidates = sorted((a for a in artifacts if not a["expired"]
                             and STATE_NAME.fullmatch(a["name"])
                             and (a.get("workflow_run") or {}).get("id") in valid_runs
                             and (a.get("workflow_run") or {}).get("head_repository_id") == self.repo_id),
                            key=lambda a: a["id"], reverse=True)
        for artifact in candidates:
            try:
                with tempfile.TemporaryDirectory() as temp:
                    tmp = Path(temp)
                    self.download(artifact["id"], tmp)
                    entries = read_json(tmp / "state.json")
                    if not isinstance(entries, dict) or "main" not in entries:
                        raise ValueError("Invalid snapshot")
                    for key, entry in entries.items():
                        if verify_site(channel_site(tmp / "site", key)) != entry["version"]:
                            raise ValueError("Invalid snapshot version")
                    shutil.copytree(tmp / "site", self.state / "site")
                    # Retain one prior successful snapshot as recovery; it is not deployed.
                    older = [a["id"] for a in candidates if a["id"] != artifact["id"]]
                    return entries, older
            except (OSError, ValueError, KeyError, subprocess.CalledProcessError, zipfile.BadZipFile) as exc:
                print("Skipping invalid recovery snapshot:", exc)
                shutil.rmtree(self.state / "site", ignore_errors=True)
        return {}, []

    def latest_build(self, channel, desired, artifacts, entry):
        # PR run head_sha semantics may differ for merge refs; match the
        # exact PR head using metadata plus same-repository workflow identity.
        event = "pull_request" if channel != "main" else None
        filters = {"branch": desired["branch"], "status": "success"}
        if event:
            filters["event"] = event
        runs = self.workflow_runs("pages.yml", **filters)
        runs = [r for r in runs if r.get("head_repository", {}).get("full_name") == self.repo
                and (r["event"] == event if event else r["event"] in ("push", "workflow_dispatch"))
                and (event or r["head_sha"] == desired["sha"])]
        by_run = {r["id"]: r for r in runs}
        choices = []
        for artifact in artifacts:
            match = BUILD_NAME.fullmatch(artifact["name"])
            if not match or match[1] != channel or artifact["expired"]:
                continue
            run_id, attempt = int(match[2]), int(match[3])
            run = by_run.get(run_id)
            source_run = artifact.get("workflow_run") or {}
            if (not run or run["run_attempt"] != attempt or source_run.get("id") != run_id
                    or source_run.get("head_repository_id") != self.repo_id):
                continue
            if entry and (run_id, attempt) <= (entry["run_id"], entry["attempt"]) and entry["sha"] == desired["sha"]:
                continue
            choices.append((run_id, attempt, artifact))
        for run_id, attempt, artifact in sorted(choices, key=lambda x: (x[0], x[1]), reverse=True):
            try:
                with tempfile.TemporaryDirectory() as temp:
                    tmp = Path(temp)
                    self.download(artifact["id"], tmp)
                    meta = read_json(tmp / "metadata.json")
                    expected = {"channel": channel, "head_sha": desired["sha"],
                                "repository": self.repo, "run_id": run_id, "attempt": attempt}
                    if meta != expected:
                        continue
                    source = tmp / "site"
                    version = verify_site(source)
                    # Reject arbitrary files at the deployment root.
                    if {p.name for p in source.iterdir()} != {"index.html", "version.json", ".nojekyll", "releases"}:
                        raise ValueError("Unexpected root files in build")
                    replace_site(self.state / "site", channel, source)
                    return {"sha": desired["sha"], "version": version,
                            "artifact_id": artifact["id"], "run_id": run_id, "attempt": attempt}
            except (OSError, ValueError, KeyError, subprocess.CalledProcessError, zipfile.BadZipFile) as exc:
                print("Skipping unavailable or invalid build:", exc)
        return entry

    def assemble(self):
        shutil.rmtree(self.state, ignore_errors=True)
        self.state.mkdir(parents=True)
        head = gh(self.api + "/branches/main")["commit"]["sha"]
        prs = collection(self.api + "/pulls?state=open")
        channels = current_channels(self.repo, head, prs)
        artifacts = self.artifacts()
        entries, old_snapshots = self.restore(artifacts)
        previous = set(entries)
        # Production always remains at the last successful build until a
        # validated main replacement is available.
        for channel, desired in channels.items():
            entry = self.latest_build(channel, desired, artifacts, entries.get(channel))
            if entry:
                entries[channel] = entry
        if "main" not in entries:
            raise RuntimeError("No validated production build available. Run validation on main first.")
        root = self.state / "site"
        entries = prune_previews(root, channels, entries)
        # The closed-preview list also captures a close that occurs before
        # any successful preview build.
        event = read_json(Path(os.environ["GITHUB_EVENT_PATH"]))
        closed = {key for key in previous if key not in channels and key != "main"}
        pr = event.get("pull_request")
        if event.get("action") == "closed" and pr:
            key = "pr-" + str(pr["number"])
            if key not in channels and pr.get("head", {}).get("repo", {}).get("full_name") == self.repo:
                closed.add(key)
        delete = deletion_candidates(artifacts, channels, entries, self.repo_id, old_snapshots)
        (self.state / "state.json").write_text(json.dumps(entries))
        self.plan.write_text(json.dumps({"channels": channels, "entries": entries,
                                        "closed": sorted(closed), "delete": delete}))
        print("Publishing", sorted(entries), "removing", sorted(closed))

    def comment(self, number, message):
        endpoint = self.api + "/issues/" + str(number) + "/comments"
        comments = collection(endpoint)
        old = next((c for c in comments if MARKER in c["body"] and c["user"]["login"] == "github-actions[bot]"), None)
        if old:
            if old["body"] != message:
                gh(self.api + "/issues/comments/" + str(old["id"]), method="PATCH", body={"body": message})
        else:
            gh(endpoint, method="POST", body={"body": message})

    def finalize(self):
        # Only called after a successful Pages deployment. Do not fail an
        # otherwise good publication because of comments or artifact cleanup.
        plan = read_json(self.plan)
        for channel, desired in plan["channels"].items():
            if channel == "main":
                continue
            try:
                self.comment(int(channel[3:]), preview_message(int(channel[3:]), plan["entries"].get(channel),
                                                              desired, os.environ["PAGES_URL"]))
            except subprocess.CalledProcessError as exc:
                print("::warning::Could not update preview comment:", exc)
        for channel in plan["closed"]:
            try:
                self.comment(int(channel[3:]), preview_message(int(channel[3:]), None, None, ""))
            except subprocess.CalledProcessError as exc:
                print("::warning::Could not update closed preview comment:", exc)
        for artifact_id in plan["delete"]:
            try:
                gh(self.api + "/actions/artifacts/" + str(artifact_id), method="DELETE")
            except subprocess.CalledProcessError as exc:
                print("::warning::Could not remove obsolete artifact:", exc)


if __name__ == "__main__":
    publisher = Publisher()
    if sys.argv[1:] == ["assemble"]:
        publisher.assemble()
    elif sys.argv[1:] == ["finalize"]:
        publisher.finalize()
    else:
        raise SystemExit("Usage: publish-pages.py assemble|finalize")
