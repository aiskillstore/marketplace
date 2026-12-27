"""Exercise both CLI modes without relying on locally installed packages."""

import io
import runpy
import sys
import unittest
from contextlib import redirect_stderr, redirect_stdout
from importlib import metadata
from pathlib import Path
from unittest.mock import call, patch

script = Path(__file__).resolve().parents[1] / "scripts" / "example.py"
main = runpy.run_path(str(script))["main"]

PINS = {
    "PyNaCl": "1.6.2",
    "pycryptodome": "3.24.0",
    "cffi": "2.1.1",
    "pycparser": "3.0",
}


def run_check(*args, python=(3, 11, 0), lookup=PINS.__getitem__):
    output = io.StringIO()
    with patch.object(sys, "version_info", python), redirect_stdout(output):
        with patch.object(metadata, "version", side_effect=lookup) as read:
            code = main(list(args))
    lines = output.getvalue().splitlines()
    rows = {name: values for name, *values in map(str.split, lines[2:])}
    return code, lines[0], rows, read.call_args_list


class SDKCheckTests(unittest.TestCase):
    def test_default_is_synthetic(self):
        code, title, rows, reads = run_check(python=(3, 10, 0))
        self.assertEqual((code, reads), (0, []))
        self.assertIn("Synthetic", title)
        self.assertIn("0.4.12", title)
        self.assertEqual(rows["Python"], [">=3.11", "3.12.0", "match"])
        self.assertEqual(rows["cffi"], ["2.1.1", "2.0.0", "review"])

    def test_local_checks_only_the_four_core_pins(self):
        code, title, rows, reads = run_check("--local")
        self.assertEqual(code, 0)
        self.assertIn("Local", title)
        self.assertCountEqual(reads, [call(name) for name in PINS])
        for name, pin in PINS.items():
            self.assertEqual(rows[name], [pin, pin, "match"])

    def test_python_minimum(self):
        code, _, rows, _ = run_check("--local", python=(3, 10, 14))
        self.assertEqual(code, 1)
        self.assertEqual(rows["Python"], [">=3.11", "3.10.14", "review"])

    def test_exact_version_strings(self):
        for name, pin in PINS.items():
            with self.subTest(name=name):
                versions = {**PINS, name: pin + ".0"}
                code, _, rows, _ = run_check("--local", lookup=versions.__getitem__)
                self.assertEqual(code, 1)
                self.assertEqual(rows[name], [pin, pin + ".0", "review"])

    def test_reports_all_rows_with_partial_metadata(self):
        def lookup(name):
            if name == "PyNaCl":
                raise metadata.PackageNotFoundError(name)
            if name == "cffi":
                raise PermissionError
            return PINS[name]

        code, _, rows, _ = run_check("--local", lookup=lookup)
        self.assertEqual(code, 1)
        self.assertEqual(rows["PyNaCl"], ["1.6.2", "missing", "review"])
        self.assertEqual(rows["cffi"], ["2.1.1", "unreadable", "review"])
        self.assertEqual(rows["pycparser"], ["3.0", "3.0", "match"])

    def test_requires_full_local_flag(self):
        with redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as error:
            main(["--loc"])
        self.assertEqual(error.exception.code, 2)


if __name__ == "__main__":
    unittest.main()
