"""Verify the entry points required by the ChatGPT plugin uploader."""
import json
import tempfile
import unittest
import zipfile
from pathlib import Path

from package_skill import build_archive
from validate_plugin_archive import manifest_errors, validate_archive


class PackageTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.skill = self.base / 'test-card'
        (self.skill / 'agents').mkdir(parents=True)
        (self.skill / 'SKILL.md').write_text('---\nname: test-card\ndescription: Test card\n---\nCreate editable cards.\n')
        self.manifest = {
            'name': 'test-card', 'version': '1.0.0', 'description': 'Create editable cards.',
            'author': {'name': 'Kiraify'}, 'skills': './skills/',
            'interface': {'developerName': 'Kiraify', 'displayName': 'Test Cards',
                          'shortDescription': 'Create editable cards', 'longDescription': 'Create and render editable business cards.',
                          'category': 'Creativity', 'capabilities': ['Read', 'Write'],
                          'defaultPrompt': ['Create a business card.']}
        }
        self.save_manifest()

    def save_manifest(self):
        (self.skill / 'agents/plugin.json').write_text(json.dumps(self.manifest))

    def test_default_archive_exposes_plugin_and_skill_at_required_paths(self):
        target = self.base / 'plugin.zip'
        build_archive(self.skill, target)
        with zipfile.ZipFile(target) as archive:
            self.assertIn('.codex-plugin/plugin.json', archive.namelist())
            manifest = json.loads(archive.read('.codex-plugin/plugin.json'))
            self.assertTrue(manifest['interface']['developerName'].strip())
            skill_path = manifest['skills'].removeprefix('./') + 'test-card/SKILL.md'
            self.assertIn(skill_path, archive.namelist())
            self.assertNotIn('test-card/SKILL.md', archive.namelist())
            self.assertIsNone(archive.testzip())
        self.assertTrue(validate_archive(target)['ok'])

    def test_explicit_skill_format_remains_available(self):
        target = self.base / 'skill.zip'
        build_archive(self.skill, target, 'skill')
        with zipfile.ZipFile(target) as archive:
            self.assertIn('test-card/SKILL.md', archive.namelist())
            self.assertNotIn('.codex-plugin/plugin.json', archive.namelist())

    def test_rejects_manifest_with_wrong_skill_location(self):
        (self.skill / 'agents/plugin.json').write_text(json.dumps({'name': 'test-card', 'skills': './wrong/'}))
        with self.assertRaisesRegex(ValueError, 'skills path'):
            build_archive(self.skill, self.base / 'bad.zip')

    def test_incomplete_palette_pack_preserves_previous_archive(self):
        folder = self.base / 'kiraify-card-studio'
        self.skill.rename(folder)
        catalog = folder / 'assets/templates/character-palettes.json'
        catalog.parent.mkdir(parents=True)
        catalog.write_text(json.dumps({'palettes': [{'id':'P001'}] * 100}))
        target = self.base / 'release.zip'
        target.write_bytes(b'previous')
        with self.assertRaisesRegex(ValueError, 'P001 through P100'):
            build_archive(folder, target, 'skill')
        self.assertEqual(target.read_bytes(), b'previous')

    def test_rejects_missing_or_blank_developer_name(self):
        for interface in (None, {}, {'developerName': ''}, {'developerName': ' \t\n'}, {'developerName': 1}):
            with self.subTest(interface=interface):
                (self.skill / 'agents/plugin.json').write_text(json.dumps({
                    'name': 'test-card', 'skills': './skills/', 'interface': interface
                }))
                with self.assertRaisesRegex(ValueError, 'interface' if interface is None else 'developerName'):
                    build_archive(self.skill, self.base / 'bad-developer.zip')

    def test_reports_all_missing_listing_fields_together(self):
        errors = manifest_errors({'name': 'test-card', 'version': '1.0.0', 'skills': './skills/', 'interface': {}})
        for expected in ['description', 'author', 'displayName', 'shortDescription', 'longDescription', 'developerName', 'category', 'capabilities', 'defaultPrompt']:
            self.assertTrue(any(expected in error for error in errors), expected)

    def test_rejects_bad_category_capabilities_and_prompt_metadata(self):
        invalid = [
            ('category', ''), ('category', 'Design'), ('category', []),
            ('capabilities', 'Read'), ('capabilities', [' ']),
            ('defaultPrompt', ['same', 'same']), ('defaultPrompt', ['use @server']),
            ('shortDescription', 'x' * 31), ('brandColor', '#ffffff'),
            ('websiteURL', 'http://example.com'), ('displayName', 'Test\nCards'),
        ]
        for field, value in invalid:
            with self.subTest(field=field, value=value):
                original = dict(self.manifest['interface'])
                self.manifest['interface'][field] = value
                errors = manifest_errors(self.manifest)
                self.assertTrue(any(field in error for error in errors), errors)
                self.manifest['interface'] = original

    def test_packaged_skill_metadata_is_validated(self):
        (self.skill / 'SKILL.md').write_text('---\nname: test-card\ndescription: Test card\n---\n')
        with self.assertRaisesRegex(ValueError, 'instructions must not be empty'):
            build_archive(self.skill, self.base / 'empty-instructions.zip')


if __name__ == '__main__':
    unittest.main()
