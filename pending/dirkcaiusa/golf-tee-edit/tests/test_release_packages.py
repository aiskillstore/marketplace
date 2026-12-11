import subprocess
import re
import sys
import unittest
import zipfile
from pathlib import Path
from posixpath import dirname, join, normpath

import yaml


ROOT = Path(__file__).resolve().parents[1]


class WorkBuddyPackageTests(unittest.TestCase):
    def test_workbuddy_upload_limits(self):
        subprocess.run([sys.executable, str(ROOT / "packaging/build_release.py")], check=True, capture_output=True)
        metadata = yaml.safe_load((ROOT / "SKILL.md").read_text().split("---", 2)[1])
        version = metadata["metadata"]["version"]
        package = ROOT / f"dist/golf-tee-edit-{version}-workbuddy.zip"
        self.assertLess(package.stat().st_size, 3 * 1024 * 1024)
        with zipfile.ZipFile(package) as archive:
            names = archive.namelist()
            header = yaml.safe_load(archive.read("golf-tee-edit/SKILL.md").decode().split("---", 2)[1])
            self.assertEqual(len(header["examples_zh"]), len(header["examples_en"]))
            self.assertGreater(len(header["examples_zh"]), 0)
            self.assertTrue(all(len(Path(name).parts) <= 3 for name in names), "WorkBuddy rejects nested subdirectories")
            self.assertEqual(len([name for name in names if name.endswith(".jpg")]), 6)
            for path in ("scripts/tee_hole_map.py", "references/tee-location-and-maps.md", "assets/hole-map-d.jpg",
                         "scripts/analysis_cache.py", "scripts/preview_edit.py",
                         "references/communication.md", "references/preview-and-reuse.md",
                         "references/trajectory-styles.md", "assets/trajectory-white.json",
                         "assets/trajectory-orange.json", "assets/trajectory-cyan.json"):
                self.assertIn("golf-tee-edit/" + path, names)
            self.assertFalse(any(name.lower().endswith((".mov", ".mp4")) for name in names))

    def test_localized_packages_share_runtime_and_resolve_references(self):
        subprocess.run([sys.executable, str(ROOT / "packaging/build_release.py")], check=True, capture_output=True)
        metadata = yaml.safe_load((ROOT / "SKILL.md").read_text().split("---", 2)[1])
        version = metadata["metadata"]["version"]
        for target in ("standard", "workbuddy", "skillhub", "doubao", "doubao-skill"):
            prefix = "skills/golf-tee-edit/" if target == "doubao" else ("" if target == "doubao-skill" else "golf-tee-edit/")
            with zipfile.ZipFile(ROOT / f"dist/golf-tee-edit-{version}-{target}.zip") as archive:
                names = archive.namelist()
                entry = archive.read(prefix + "SKILL.md").decode()
                header = yaml.safe_load(entry.split("---", 2)[1])
                self.assertEqual(header["metadata"]["version"], version)
                self.assertEqual(header["name"], "golf-tee-edit")
                if target != "standard":
                    self.assertIn("平滑", entry)
                    self.assertNotIn("## English", entry)
                for name in names:
                    rel = name.removeprefix(prefix)
                    if rel.startswith("scripts/"):
                        self.assertEqual(archive.read(name), (ROOT / rel).read_bytes(), (target, name))
                    if not name.endswith((".md", ".yaml")):
                        continue
                    content = archive.read(name).decode()
                    if target == "standard":
                        self.assertIsNone(re.search(r"[\u3400-\u9fff]", content), name)
                    if not name.endswith(".md"):
                        continue
                    for link in re.findall(r"\]\(([^)]+)\)", content):
                        path = link.split("#", 1)[0]
                        if not path or "://" in path or path.startswith("#"):
                            continue
                        self.assertIn(normpath(join(dirname(name), path)), names, (target, name, link))


if __name__ == "__main__":
    unittest.main()
