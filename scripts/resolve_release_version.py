#!/usr/bin/env python3
"""Resolve a frontend release version from CHANGELOG for the release workflow.

Releases only when this push adds a new ``## vX.Y.Z`` heading and that tag
does not exist yet. An edit under an existing heading does not cut a release.
"""

from __future__ import annotations

import os
import re
import subprocess
from pathlib import Path

CHANGELOG = Path("CHANGELOG.md")
RELEASE_NOTES = Path("release-notes.md")
VERSION_PATTERN = re.compile(r"^## v(\d+\.\d+\.\d+)", re.MULTILINE)
ADDED_HEADING = re.compile(r"^\+## v(\d+\.\d+\.\d+)")


def run_git(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["git", *args],
        capture_output=True,
        text=True,
        check=False,
    )


def tag_exists(tag: str) -> bool:
    return run_git("rev-parse", f"refs/tags/{tag}").returncode == 0


def parse_changelog_top_version() -> str:
    text = CHANGELOG.read_text(encoding="utf-8")
    match = VERSION_PATTERN.search(text)
    if not match:
        raise SystemExit("No version found in CHANGELOG.md")
    return match.group(1)


def extract_changelog_section(version: str) -> str:
    text = CHANGELOG.read_text(encoding="utf-8")
    pattern = rf"^## v{re.escape(version)}[^\n]*\n(.*?)(?=\n---\n|\n## v|\Z)"
    match = re.search(pattern, text, re.MULTILINE | re.DOTALL)
    if not match:
        raise SystemExit(f"No CHANGELOG section found for v{version}")
    return f"## v{version}\n{match.group(1).rstrip()}\n"


def added_version_headings() -> list[str]:
    result = run_git("diff", "HEAD~1", "HEAD", "--", "CHANGELOG.md")
    if result.returncode != 0:
        return []
    versions: list[str] = []
    for line in result.stdout.splitlines():
        if not line.startswith("+") or line.startswith("+++"):
            continue
        match = ADDED_HEADING.match(line)
        if match:
            versions.append(match.group(1))
    return versions


def write_github_output(outputs: dict[str, str]) -> None:
    output_file = os.environ.get("GITHUB_OUTPUT")
    if not output_file:
        for key, value in outputs.items():
            print(f"{key}={value}")
        return

    with open(output_file, "a", encoding="utf-8") as handle:
        for key, value in outputs.items():
            if "\n" in value:
                handle.write(f"{key}<<EOF\n{value}\nEOF\n")
            else:
                handle.write(f"{key}={value}\n")


def skip(reason: str) -> None:
    write_github_output({"skip": "true"})
    print(f"Skipping release: {reason}")


def main() -> None:
    added = added_version_headings()
    if not added:
        skip("this push does not add a ## vX.Y.Z heading")
        return

    version = parse_changelog_top_version()
    if version not in added:
        skip(f"top version v{version} was not added in this push")
        return

    subprocess.run(["git", "fetch", "--tags", "--force"], check=True)
    if tag_exists(f"v{version}"):
        skip(f"tag v{version} already exists")
        return

    RELEASE_NOTES.write_text(extract_changelog_section(version), encoding="utf-8")
    write_github_output({"skip": "false", "version": version})
    print(f"Release version: {version}")


if __name__ == "__main__":
    main()
