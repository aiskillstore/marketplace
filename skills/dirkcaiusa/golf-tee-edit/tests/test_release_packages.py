import subprocess
import sys
import unittest
import zipfile
from pathlib import Path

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
            self.assertTrue(all(len(Path(name).parts) <= 3 for name in names), "WorkBuddy rejects nested subdirectories")
            self.assertEqual(len([name for name in names if name.endswith(".jpg")]), 5)
            for path in ("scripts/tee_hole_map.py", "references/tee-location-and-maps.md", "assets/hole-map-d.jpg"):
                self.assertIn("golf-tee-edit/" + path, names)
            self.assertFalse(any(name.lower().endswith((".mov", ".mp4")) for name in names))


if __name__ == "__main__":
    unittest.main()
