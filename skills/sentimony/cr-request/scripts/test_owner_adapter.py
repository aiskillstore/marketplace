"""Owner policy tests; no real provider, credentials, or OS sandbox.

The review copy is imported from this skill directory; the execution copy is found among the
sibling skill directories by the role in its own SKILL.md data, so no skill name is spelled here.
"""
import importlib
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

import owner_adapter as adapter

SKILLS_DIR = Path(__file__).resolve().parents[2]


def _load(path, module_name):
    spec = importlib.util.spec_from_file_location(module_name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _find_copy(role):
    for path in sorted(SKILLS_DIR.glob('*/scripts/owner_adapter.py')):
        data = (path.parents[1] / 'SKILL.md').read_text('utf-8')
        if re.search(r'(?m)^[ \t]+owner-adapter-role:[ \t]*"?' + role + '"?[ \t]*$', data):
            return path
    raise AssertionError('no adapter copy with role ' + role)


execution_adapter = _load(_find_copy('execution'), 'owner_adapter_execution')
ADAPTERS = {'review': adapter, 'execution': execution_adapter}
NAMES = {role: module.own_skill()[0] for role, module in ADAPTERS.items()}


def handle(request, stage, **kwargs):
    """Run a request through the copy that serves its role."""
    return ADAPTERS[request['role']].handle(request, stage, **kwargs)


def skill_dir(module):
    return Path(module.__file__).resolve().parents[1]


def launcher_api(case):
    """Import the launcher core named by LAUNCHER_TEST_ENTRY (path to its script file)."""
    entry = os.environ.get('LAUNCHER_TEST_ENTRY')
    if not entry:
        case.skipTest('LAUNCHER_TEST_ENTRY (path to the launcher script) required for paired test')
    entry = Path(entry).resolve()
    sys.path.insert(0, str(entry.parent))
    case.addCleanup(sys.path.remove, str(entry.parent))
    spec = importlib.util.spec_from_file_location(entry.stem, entry)
    core = importlib.util.module_from_spec(spec)
    sys.modules[entry.stem] = core
    spec.loader.exec_module(core)
    request = importlib.import_module(entry.stem + '_request')
    state = importlib.import_module(entry.stem + '_state')
    return core.HostContext, core.dispatch, request.load_config, request.parse_request, state.TaskContext


def report(identity, finding='R2-security-specialist-F1'):
    return '\n'.join([
        'Target reviewed: ' + identity['tree'] + (' ' + identity['document']['sha256']
                                                if identity.get('document') else ''),
        'Reviewer model: fixture', 'Coverage: fixture',
        'Intent: FINDINGS - fixture', 'System: PASS - fixture', 'Craft: PASS - fixture',
        'Summary: Critical 0 | Important 1 | Minor 0',
        'Merge readiness: fixes required', 'Findings:', finding + ' [Important]',
        'Location: fixture.py:1', 'Issue: fixture', 'Impact: fixture',
        'Evidence: fixture', 'Evidence source: reviewer-observed',
        'Evidence attribution: reviewer-observed', 'Not checkable from the diff: none',
        'Set aside: none', 'Open questions: none', 'Strengths: fixture'])


class ReviewPolicyTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='owner-adapter-')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.repo = self.root / 'repo'
        self.repo.mkdir()
        self.env = {'HOME': str(self.root), 'PATH': '/usr/bin:/bin',
                    'GIT_CONFIG_NOSYSTEM': '1', 'GIT_CONFIG_GLOBAL': '/dev/null'}
        self.git('init', '-q')
        (self.repo / 'code.py').write_text('fixture\n')
        (self.repo / 'record.md').write_text('record\n')
        self.git('add', '.')
        self.git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
                 '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false',
                 'commit', '-qm', 'Fixture')

    def git(self, *args):
        return subprocess.check_output(['/usr/bin/git', '-C', str(self.repo), *args],
                                       env=self.env).decode().strip()

    def identity(self):
        return adapter.capture_identity(self.repo, record_host='record.md')

    def test_merge_readiness_required_in_code_mode_only(self):
        identity = self.identity()
        text = report(identity)
        self.assertNotIn('document', identity)
        adapter.validate_review(text, identity)
        without = text.replace('Merge readiness: fixes required\n', '')
        with self.assertRaisesRegex(ValueError, 'missing Merge readiness'):
            adapter.validate_review(without, identity)
        doc_identity = dict(identity, document={'path': 'plan.md', 'sha256': 'a' * 64})
        doc_text = report(doc_identity)
        adapter.validate_review(doc_text, doc_identity)
        adapter.validate_review(doc_text.replace('Merge readiness: fixes required\n', ''),
                                doc_identity)

    def test_fingerprint_uses_committed_tree_excluding_record_host(self):
        identity = self.identity()
        self.assertNotEqual(identity['tree'], self.git('rev-parse', 'HEAD^{tree}'))
        self.assertRegex(identity['tree'], r'^[0-9a-f]{40}$')
        (self.repo / 'record.md').write_text('new record\n')
        self.assertEqual(adapter.check_identity(identity), identity)

    def test_committed_excluded_record_host_keeps_content_review_valid(self):
        identity = self.identity()
        (self.repo / 'record.md').write_text('committed review record\n')
        self.git('add', 'record.md')
        self.git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
                 '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false',
                 'commit', '-qm', 'Record review')
        current = self.identity()
        self.assertEqual(current['tree'], identity['tree'])
        self.assertNotEqual(current['head'], identity['head'])
        try:
            checked = adapter.check_identity(identity)
        except ValueError as exc:
            self.fail('excluded-host-only commit invalidated content review: ' + str(exc))
        self.assertEqual(checked['tree'], identity['tree'])

    def test_implementation_drift_and_document_drift_rejected(self):
        identity = self.identity()
        (self.repo / 'code.py').write_text('drift\n')
        with self.assertRaisesRegex(ValueError, 'dirty|stale'):
            adapter.check_identity(identity)
        (self.repo / 'code.py').write_text('fixture\n')
        doc = adapter.capture_identity(self.repo, document='record.md', record_host='record.md')
        (self.repo / 'record.md').write_text('changed doc\n')
        with self.assertRaisesRegex(ValueError, 'stale'):
            adapter.check_identity(doc)

    def test_qualified_ids_counts_and_duplicate_rejection(self):
        identity = self.identity()
        for finding in ('R1-F1', 'R2-codex-F2', 'R3-security-specialist-F1'):
            checked = adapter.validate_review(report(identity, finding), identity)
            self.assertEqual(checked['finding_ids'], [finding])
            self.assertEqual(checked['counts']['Important'], 1)
        with self.assertRaisesRegex(ValueError, 'disagree'):
            adapter.validate_review(report(identity).replace('Important 1', 'Important 0'), identity)
        duplicate = report(identity) + '\nR2-security-specialist-F1 [Important]\n'
        with self.assertRaises(ValueError):
            adapter.validate_review(duplicate, identity)

    def test_partial_review_and_wrong_target_rejected(self):
        identity = self.identity()
        with self.assertRaisesRegex(ValueError, 'incomplete'):
            adapter.validate_review('Intent: PASS - partial', identity)
        with self.assertRaisesRegex(ValueError, 'identity'):
            adapter.validate_review(report(identity).replace(identity['tree'], 'wrong'), identity)

    def test_ambiguous_and_stale_intake_rejected(self):
        identity = self.identity()
        run = self.root / 'run'; run.mkdir()
        path = run / 'review.md'; path.write_text(report(identity))
        import json
        (run / 'identity.json').write_text(json.dumps(identity))
        entry = {'task_id': 'task1', 'role': 'review', 'status': 'COMPLETED',
                 'review_path': str(path), 'identity': identity}
        self.assertEqual(adapter.select_review_intake([entry], 'task1'), entry)
        with self.assertRaisesRegex(ValueError, 'clarify'):
            adapter.select_review_intake([entry, dict(entry)], 'task1')
        with self.assertRaises(ValueError):
            adapter.select_review_intake([entry], 'another-task')
        (self.repo / 'code.py').write_text('changed\n')
        with self.assertRaisesRegex(ValueError, 'stale|dirty'):
            adapter.select_review_intake([entry], 'task1')
        legacy = dict(entry, identity={'schema_version': 0, 'unknown': 'preserve'})
        saved = json.dumps(legacy['identity'])
        (run / 'identity.json').write_text(saved)
        with self.assertRaises(ValueError):
            adapter.select_review_intake([legacy], 'task1')
        self.assertEqual((run / 'identity.json').read_text(), saved)

    def request(self, stage='prepare', role='review', context=None, result=None):
        value = dict(schema_version=1, protocol_version=1, owner_id=adapter.OWNER_ID,
            adapter_id=adapter.ADAPTER_ID, contract_version=1, stage=stage,
            role=role, operation=role, profile='read-only' if role == 'review' else 'execution',
            task_kind='skill', host={'repo': str(self.repo), 'conversation_id': 'fixture'},
            target_identity=self.identity(), owner_context=context or {}, task_selection={})
        value['payload'] = ({'assignment': NAMES[role]}
                            if stage == 'prepare' else {'result': result})
        if stage != 'prepare' and role == 'execution':
            value.update(task_id=(context or {}).get('active_task_id'),
                         session_id='receiver-session', run_id='receiver-run', provider_id='fixture-provider')
        return value

    def execution_fixture(self, *, document=False):
        import json
        identity = (adapter.capture_identity(self.repo, document='record.md', record_host='record.md')
                    if document else self.identity())
        artifact_root = self.root / 'execution-artifacts'; artifact_root.mkdir()
        review_run = artifact_root / 'prior-review'; review_run.mkdir()
        path = review_run / 'review.md'; path.write_text(report(identity))
        (review_run / 'identity.json').write_text(json.dumps(identity))
        entry = {'task_id': 'task1', 'role': 'review', 'status': 'COMPLETED',
                 'review_path': str(path), 'identity': identity}
        context = {'active_task_id': 'task1', 'review_records': [entry],
                   'artifact_root': str(artifact_root), 'intake_binding_id': 'fixture-invocation'}
        prepare = self.request(role='execution', context=context)
        prepare['target_identity'] = identity
        self.assertTrue(handle(prepare, 'prepare')['payload']['accepted'])
        output = 'R2-security-specialist-F1 ACCEPT - applied fix\n' + '\n'.join(
            label + ': ' + ('verification' if label == 'Route' else 'code.py' if label == 'Changed paths'
                           else 'stale' if label == 'Previous verification' else 'none')
            for label in ('Changed paths', 'Previous verification', 'Checks to rerun',
                'Re-review', 'Blocking', 'Deferred', 'Rulings for the execution record',
                'Durable rulings', 'Route'))
        result = {'status': 'COMPLETED', 'target_identity': identity, 'output': output}
        validate = self.request('validate', role='execution', context=context, result=result)
        validate['target_identity'] = identity
        return identity, path, validate

    def test_documented_direct_run_recipe_passes_validate_and_intake(self):
        identity = self.identity()
        artifact_root = self.root / 'recipe-artifacts'
        run = artifact_root / 'run-1'
        run.mkdir(parents=True)
        (run / 'identity.json').write_text(json.dumps(identity))
        context = {'artifact_root': str(artifact_root)}
        result = {'status': 'COMPLETED', 'target_identity': identity, 'output': report(identity),
                  'artifacts': {'output': str(run / 'review.md')}}
        for stage in ('validate', 'intake'):
            request = self.request(stage, context=context, result=result)
            request['task_id'] = 'task1'
            payload = handle(request, stage)['payload']
            self.assertTrue(payload['accepted'])
        self.assertEqual((run / 'review.md').read_text(), report(identity))
        self.assertEqual(Path(payload['review_path']), (run / 'review.md').resolve())

    def test_intake_without_artifacts_output_is_refused(self):
        identity = self.identity()
        artifact_root = self.root / 'recipe-artifacts-missing'
        (artifact_root / 'run-1').mkdir(parents=True)
        result = {'status': 'COMPLETED', 'target_identity': identity, 'output': report(identity)}
        request = self.request('intake', context={'artifact_root': str(artifact_root)}, result=result)
        with self.assertRaisesRegex(ValueError, 'artifact root required'):
            handle(request, 'intake')
        self.assertEqual(list((artifact_root / 'run-1').iterdir()), [])

    def test_receiver_fix_commit_preserves_original_and_captures_post_identity(self):
        identity, path, request = self.execution_fixture()
        original = path.read_bytes()
        (self.repo / 'code.py').write_text('accepted fix\n')
        self.git('add', 'code.py')
        self.git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
                 '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false',
                 'commit', '-qm', 'Address findings')
        try:
            validated = handle(request, 'validate')['payload']
            request['stage'] = 'intake'
            received = handle(request, 'intake')['payload']
        except ValueError as exc:
            self.fail('legitimate fix commit rejected at finalization: ' + str(exc))
        self.assertTrue(validated['accepted'])
        self.assertEqual(received['original_identity'], identity)
        self.assertNotEqual(received['post_identity']['tree'], identity['tree'])
        self.assertEqual(received['post_identity']['head'], self.git('rev-parse', 'HEAD'))
        self.assertEqual(path.read_bytes(), original)

    def test_receiver_document_edit_has_separate_post_document_hash(self):
        identity, path, request = self.execution_fixture(document=True)
        original = path.read_bytes()
        (self.repo / 'record.md').write_text('accepted spec revision\n')
        try:
            handle(request, 'validate')
            request['stage'] = 'intake'
            received = handle(request, 'intake')['payload']
        except ValueError as exc:
            self.fail('legitimate document edit rejected at finalization: ' + str(exc))
        self.assertEqual(received['original_identity'], identity)
        self.assertNotEqual(received['post_identity']['document']['sha256'],
                            identity['document']['sha256'])
        self.assertEqual(path.read_bytes(), original)

    def test_prepared_review_content_mutation_is_rejected(self):
        identity, path, request = self.execution_fixture()
        path.write_text(report(identity).replace('Issue: fixture', 'Issue: mutated evidence'))
        with self.assertRaisesRegex(ValueError, 'changed|mutat|binding'):
            handle(request, 'validate')

    def test_validated_execution_cannot_rebind_an_old_result_to_new_content(self):
        identity, path, request = self.execution_fixture()
        handle(request, 'validate')
        (self.repo / 'code.py').write_text('later unrelated content\n')
        with self.assertRaisesRegex(ValueError, 'post-fix content changed'):
            handle(request, 'validate')

    def test_prepare_uses_installed_contract_and_rejects_unknown_envelope(self):
        request = self.request()
        prepared = handle(request, 'prepare')['payload']
        self.assertTrue(prepared['accepted'])
        self.assertIn('Evidence source:', prepared['context'])
        self.assertIn(request['target_identity']['tree'], prepared['context'])
        with self.assertRaises(ValueError):
            handle(dict(request, callback='/must/not/execute'), 'prepare')
        with self.assertRaises(ValueError):
            handle(dict(request, contract_version=True), 'prepare')
        stale = dict(request)
        (self.repo / 'code.py').write_text('drift\n')
        self.assertEqual(handle(stale, 'prepare')['payload']['status'], 'BLOCKED')

    def test_short_intake_needs_current_task_and_does_not_select_random_review(self):
        request = self.request(role='execution')
        stopped = handle(request, 'prepare')['payload']
        self.assertFalse(stopped['accepted'])
        self.assertEqual(stopped['status'], 'USER_INPUT_REQUIRED')
        self.assertIn('current task', stopped['reason'])

    def test_stale_target_named_elsewhere_does_not_satisfy_review_identity(self):
        identity = self.identity()
        text = report(identity).replace('Target reviewed: ' + identity['tree'], 'Target reviewed: stale')
        with self.assertRaisesRegex(ValueError, 'identity'):
            adapter.validate_review(text + '\nEvidence: ' + identity['tree'], identity)

    def test_receiver_requires_original_qualified_disposition_and_return_block(self):
        identity = self.identity()
        run = self.root / 'prior-review'; run.mkdir()
        path = run / 'review.md'; path.write_text(report(identity))
        import json
        (run / 'identity.json').write_text(json.dumps(identity))
        entry = {'task_id': 'task1', 'role': 'review', 'status': 'COMPLETED',
                 'review_path': str(path), 'identity': identity}
        artifact_root = self.root / 'receiver-artifacts'; artifact_root.mkdir()
        context = {'active_task_id': 'task1', 'review_records': [entry],
                   'artifact_root': str(artifact_root), 'intake_binding_id': 'fixture-receiver'}
        self.assertTrue(handle(self.request(role='execution', context=context),
                                       'prepare')['payload']['accepted'])
        result = {'status': 'COMPLETED', 'target_identity': identity, 'output': 'done'}
        request = self.request('validate', role='execution', context=context, result=result)
        with self.assertRaisesRegex(ValueError, 'incomplete review resolution'):
            handle(request, 'validate')
        block = '\n'.join(label + ': ' + ('verification' if label == 'Route' else 'none') for label in (
            'Changed paths', 'Previous verification', 'Checks to rerun', 'Re-review',
            'Blocking', 'Deferred', 'Rulings for the execution record', 'Durable rulings', 'Route'))
        result['output'] = 'R2-security-specialist-F1 ACCEPT - fixture\n' + block
        self.assertEqual(handle(request, 'validate')['payload']['finding_ids'],
                         ['R2-security-specialist-F1'])
        result['output'] = result['output'].replace('R2-security-specialist-F1', 'R1-F1')
        with self.assertRaisesRegex(ValueError, 'missing disposition'):
            handle(request, 'validate')

    def test_actual_core_pair_and_resume_after_owner_relocation(self):
        HostContext, dispatch, load_config, parse_request, TaskContext = launcher_api(self)
        from dataclasses import replace
        fake_bin = self.root / 'bin'; fake_bin.mkdir()
        (fake_bin / 'python3').symlink_to(sys.executable)
        for name in ('codex', 'claude', 'agy'):
            self.assertIsNone(shutil.which(name, path=str(fake_bin)))
        output = report(self.identity())
        fixture = '''#!/usr/bin/env python3
import sys,json,uuid
from pathlib import Path
sys.stdin.read()
args=sys.argv[1:]
sid=args[-2] if 'resume' in args else str(uuid.uuid4())
print(json.dumps({'type':'thread.started','thread_id':sid}))
print(json.dumps({'type':'session_meta','payload':{'model':'gpt-6.1-sol','reasoning_effort':'low'}}))
Path(args[args.index('-o')+1]).write_text(json.dumps({'schema_version':1,'status':'COMPLETED','output':OUTPUT}))
'''.replace('OUTPUT', repr(output))
        (fake_bin / 'codex').write_text(fixture)
        (fake_bin / 'codex').chmod(0o700)
        policy = {'schema_version': 1, 'agents': {'codex': {
            'models': {'gpt-6.1-sol': ['low']}, 'default_model': 'gpt-6.1-sol',
            'default_effort': 'low', 'profiles': ['read-only'],
            'capabilities': {'read-only': 'supported'}}}}
        artifact_root = self.root / 'artifacts'
        binding = {'owner_id': adapter.OWNER_ID, 'adapter_id': adapter.ADAPTER_ID,
                   'protocol_version': 1, 'contract_version': 1,
                   'capabilities': list(adapter.CAPABILITIES),
                   'installed_root': str(Path(adapter.__file__).resolve().parents[1]),
                   'entrypoint': str(Path(adapter.__file__).resolve()), 'interpreter': sys.executable}
        skill = Path(adapter.__file__).resolve().parents[1]
        host = HostContext(load_config(host_config=policy, role='review', profile='read-only'),
            TaskContext(str(self.root / 'registry'), str(self.repo), 'fixture'),
            'claude', str(self.repo), str(artifact_root), self.identity(),
            assignment_kind='skill', installed_skills={NAMES['review']: {
                'origin': 'fixture-agentflow', 'base': str(skill), 'integration_required': True}},
            integration=binding, owner_context={'artifact_root': str(artifact_root)},
            environment={'HOME': str(self.root), 'PATH': str(fake_bin)}, timeout_seconds=5)
        first = dispatch(parse_request('codex [' + NAMES['review'] + ']'), host).results[0]
        self.assertEqual(first['status'], 'COMPLETED', first.get('reason'))
        self.assertEqual(first['domain_result']['finding_ids'], ['R2-security-specialist-F1'])
        self.assertTrue(Path(first['domain_intake']['review_path']).is_file())
        relocated = self.root / 'relocated-owner'
        shutil.copytree(skill, relocated)
        moved_binding = dict(binding, installed_root=str(relocated),
                             entrypoint=str(relocated / 'scripts/owner_adapter.py'))
        second = dispatch(parse_request('codex [' + NAMES['review'] + ']'), replace(host,
            integration=moved_binding, installed_skills={NAMES['review']: {
                'origin': 'fixture-agentflow', 'base': str(relocated), 'integration_required': True}})).results[0]
        self.assertEqual(second['status'], 'COMPLETED', second.get('reason'))
        self.assertEqual(first['task_id'], second['task_id'])
        self.assertEqual(first['session_id'], second['session_id'])
        self.assertEqual(first['cli_session_id'], second['cli_session_id'])
        resolution = 'R2-security-specialist-F1 ACCEPT - fixture\n' + '\n'.join(
            label + ': ' + ('verification' if label == 'Route' else 'none') for label in ('Changed paths', 'Previous verification',
            'Checks to rerun', 'Re-review', 'Blocking', 'Deferred',
            'Rulings for the execution record', 'Durable rulings', 'Route'))
        self.assertEqual(fixture.count(repr(output)), 1)
        (fake_bin / 'codex').write_text(fixture.replace(repr(output), repr(resolution)))
        execution = json.loads(json.dumps(policy))
        execution['agents']['codex']['profiles'].append('execution')
        execution['agents']['codex']['capabilities']['execution'] = 'supported'
        from cli_transport import VerifiedProfilePolicy
        scoped = VerifiedProfilePolicy('codex', str(self.repo), 'fixture-only-fresh',
            'fixture-only-resume', ('read', 'write-workspace'), True, True)
        receiver = replace(host,
            config=load_config(host_config=execution, role='execution', profile='execution'),
            integration=dict(binding, installed_root=str(skill_dir(execution_adapter)),
                             entrypoint=str(Path(execution_adapter.__file__).resolve())),
            installed_skills={NAMES['execution']: {'origin': 'fixture-agentflow',
                'base': str(skill_dir(execution_adapter)), 'integration_required': True}},
            owner_context={'artifact_root': str(artifact_root), 'intake_binding_id': 'fixture-core-receiver',
                'active_task_id': first['task_id'], 'review_records': [{
                    'task_id': first['task_id'], 'role': 'review', 'status': 'COMPLETED',
                    'review_path': first['domain_intake']['review_path'],
                    'identity': host.target_identity}]}, policy=scoped)
        received = dispatch(parse_request('codex [' + NAMES['execution'] + ']'), receiver).results[0]
        self.assertEqual(received['status'], 'COMPLETED', received.get('reason'))
        self.assertEqual(received['domain_result']['finding_ids'], ['R2-security-specialist-F1'])


class EmbeddedDiffTests(unittest.TestCase):
    """Embedded review diff for a reviewer without a shell; Git fixtures only."""

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='owner-embed-')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.repo = self.root / 'repo'
        self.repo.mkdir()
        self.env = {'HOME': str(self.root), 'PATH': '/usr/bin:/bin',
                    'GIT_CONFIG_NOSYSTEM': '1', 'GIT_CONFIG_GLOBAL': '/dev/null'}
        self.git('init', '-q')
        (self.repo / 'code.py').write_text('line one\n')
        (self.repo / 'record.md').write_text('record\n')
        self.commit('Base')
        self.base = self.git('rev-parse', 'HEAD')

    def git(self, *args, data=None):
        return subprocess.run(['/usr/bin/git', '-C', str(self.repo), *args], env=self.env,
                              input=data, capture_output=True, check=True).stdout.decode().strip()

    def commit(self, message):
        self.git('add', '.')
        self.git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
                 '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false',
                 'commit', '-qm', message)

    def change(self):
        (self.repo / 'code.py').write_text('line one\nline two\n')
        (self.repo / '.env').write_text('TOKEN=hunter2\n')
        (self.repo / 'package-lock.json').write_text('{"lock": 1}\n')
        (self.repo / 'logo.bin').write_bytes(b'\x00\x01\x02binary')
        self.commit('Change')

    def request(self, context=None):
        identity = adapter.capture_identity(self.repo, record_host='record.md', base=self.base)
        return dict(schema_version=1, protocol_version=1, owner_id=adapter.OWNER_ID,
                    adapter_id=adapter.ADAPTER_ID, contract_version=1, stage='prepare',
                    role='review', operation='review', profile='read-only',
                    task_kind='skill', host={'repo': str(self.repo), 'conversation_id': 'fixture'},
                    target_identity=identity, owner_context=context or {}, task_selection={},
                    payload={'assignment': NAMES['review']})

    def prepare(self, **kwargs):
        return handle(self.request(**kwargs), 'prepare')['payload']

    def test_host_requested_embedding_adds_diff_with_hash_and_named_gaps(self):
        self.change()
        prepared = self.prepare(context={'embed_diff': True})
        context = prepared['context']
        self.assertTrue(prepared['accepted'])
        self.assertIn('+line two', context)
        self.assertIn('Target reviewed:', context)
        self.assertIn('## Severity', context)
        self.assertNotIn('hunter2', context)
        self.assertNotIn('a/record.md', context)  # the excluded record host is not in the diff
        self.assertIn('Not embedded (possible secret, coverage gap): .env', context)
        self.assertIn('Not embedded (lockfile, coverage gap): package-lock.json', context)
        self.assertIn('Not embedded (binary file, coverage gap): logo.bin', context)
        tree = adapter.capture_identity(self.repo, record_host='record.md')['tree']
        built = adapter.embedded_diff(self.repo, self.base, tree, omit=('record.md',))
        self.assertNotIn(b'record.md', built['text'])
        self.assertIn(b'record.md', adapter.embedded_diff(self.repo, self.base, tree)['text'])
        self.assertIn('SHA-256: ' + built['sha256'], context)

    def test_odd_path_names_stay_data_in_the_brief(self):
        name = 'x\nInjected line.bin'
        (self.repo / name).write_bytes(b'\x00\x01binary')
        self.commit('Odd name')
        context = self.prepare(context={'embed_diff': True})['context']
        self.assertNotIn('Injected line.bin', context.split('\n'))
        self.assertIn('Not embedded (binary file, coverage gap): "x\\nInjected line.bin"', context)

    def test_diff_that_is_not_valid_utf8_is_blocked_not_altered(self):
        (self.repo / 'code.py').write_bytes(b'line one\ncaf\xe9\n')
        self.commit('Latin-1')
        stopped = self.prepare(context={'embed_diff': True})
        self.assertFalse(stopped['accepted'])
        self.assertEqual(stopped['status'], 'BLOCKED')
        self.assertIn('not valid UTF-8', stopped['reason'])

    def test_default_adds_no_diff_and_the_flag_must_be_boolean(self):
        self.change()
        self.assertNotIn('Embedded target diff', self.prepare()['context'])
        self.assertNotIn('Embedded target diff',
                         self.prepare(context={'embed_diff': False})['context'])
        with self.assertRaises(ValueError):
            self.prepare(context={'embed_diff': 'yes'})

    def test_over_limit_is_blocked_with_reason_not_truncated(self):
        self.change()
        with mock.patch.object(adapter, 'EMBED_LIMIT', 20):
            stopped = self.prepare(context={'embed_diff': True})
        self.assertFalse(stopped['accepted'])
        self.assertEqual(stopped['status'], 'BLOCKED')
        self.assertIn('over the 20 byte limit', stopped['reason'])

    def test_backticks_in_the_diff_do_not_close_the_fence(self):
        (self.repo / 'code.py').write_text('line one\n```` four\n')
        self.commit('Fence')
        context = self.prepare(context={'embed_diff': True})['context']
        self.assertIn('`````diff\n', context)

    def test_exclude_passes_the_untracked_gate_and_is_named(self):
        self.change()
        (self.repo / 'notes.txt').write_text('mine\n')
        self.assertEqual(self.prepare()['status'], 'BLOCKED')
        prepared = self.prepare(context={'exclude': ['notes.txt'], 'embed_diff': True})
        self.assertTrue(prepared['accepted'])
        self.assertIn('Excluded by the host (untracked, not part of the change; '
                      'coverage gap, do not read): notes.txt', prepared['context'])
        for bad in (['code.py'], ['../x'], ['/abs'], [''], 'notes.txt'):
            with self.assertRaises(ValueError):
                self.prepare(context={'exclude': bad})

    def test_exclude_never_covers_a_tracked_path(self):
        identity = self.request()['target_identity']
        self.git('rm', '-q', '--cached', 'code.py')
        (self.repo / 'code.py').write_text('different\n')
        with self.assertRaises(ValueError):
            adapter.check_identity(identity, ['code.py'])

    def test_rereview_embeds_only_the_fix_and_applies_in_a_clone_without_the_tree(self):
        self.change()
        first = adapter.capture_identity(self.repo, record_host='record.md', base=self.base)
        self.assertNotEqual(first['tree'], self.git('rev-parse', 'HEAD^{tree}'))
        (self.repo / 'code.py').write_text('line one\nline two\nfix\n')
        (self.repo / 'record.md').write_text('record after review\n')
        self.commit('Fix')
        context = self.prepare(context={'previous_tree': first['tree'], 'embed_diff': True})['context']
        self.assertIn('From: ' + first['tree'], context)
        self.assertIn('+fix', context)
        self.assertNotIn('+line two', context)
        clone = self.root / 'clone'
        subprocess.run(['/usr/bin/git', 'clone', '-q', '--no-local', str(self.repo), str(clone)],
                       env=self.env, check=True)
        missing = subprocess.run(['/usr/bin/git', '-C', str(clone), 'cat-file', '-e',
                                  first['tree'] + '^{tree}'], env=self.env, capture_output=True)
        self.assertNotEqual(missing.returncode, 0)
        diff = context.split('diff\n', 1)[1].rsplit('\n```', 1)[0] + '\n'
        applied = subprocess.run(['/usr/bin/git', '-C', str(clone), 'apply', '--check', '--reverse', '-'],
                                 env=self.env, input=diff.encode(), capture_output=True)
        self.assertEqual(applied.returncode, 0, applied.stderr)

    def test_missing_previous_tree_falls_back_to_the_full_diff_and_says_so(self):
        self.change()
        context = self.prepare(context={'previous_tree': 'a' * 40, 'embed_diff': True})['context']
        self.assertIn('Re-review diff unavailable', context)
        self.assertIn('+line two', context)
        stopped = self.prepare(context={'previous_tree': 'not-a-tree', 'embed_diff': True})
        self.assertEqual(stopped['status'], 'BLOCKED')
        self.assertIn('previous_tree must be a full tree ID', stopped['reason'])


class AssignmentTextTests(unittest.TestCase):
    """The assignment is prose: only its first word names the role (it is never shell-split)."""

    setUp = EmbeddedDiffTests.setUp
    git = EmbeddedDiffTests.git
    commit = EmbeddedDiffTests.commit
    request = EmbeddedDiffTests.request

    def test_unbalanced_quotes_and_trailing_backslash_pass_prepare(self):
        for tail in ("Review the author's change, it doesn't touch the API.",
                     'Check the "quoted claim and stop.',
                     'Look at the path C:\\temp\\',
                     '\n  multi-line\n  text with an apostrophe: don\'t'):
            with self.subTest(tail=tail):
                envelope = self.request()
                envelope['payload']['assignment'] = '/' + NAMES['review'] + ' ' + tail
                payload = handle(envelope, 'prepare')['payload']
                self.assertTrue(payload['accepted'])

    def test_first_word_still_has_to_match_the_role(self):
        for assignment in ('', '   ', NAMES['execution'] + " it's wrong", 'review the change'):
            with self.subTest(assignment=assignment):
                envelope = self.request()
                envelope['payload']['assignment'] = assignment
                with self.assertRaisesRegex(ValueError, 'disagree'):
                    handle(envelope, 'prepare')

    def test_prepared_brief_lists_every_label_the_validator_requires(self):
        brief = handle(self.request(), 'prepare')['payload']['context']
        for label in adapter.REVIEW_LABELS:
            with self.subTest(label=label):
                self.assertRegex(brief, r'(?m)^\s*' + label + r':')

    def test_missing_label_message_says_where_it_is_missing(self):
        identity = adapter.capture_identity(self.repo, record_host='record.md', base=self.base)
        text = report(identity).replace('Strengths: fixture', '')
        with self.assertRaisesRegex(ValueError, 'missing Strengths in the reviewer response'):
            adapter.validate_review(text, identity)


class WorkingTargetTests(unittest.TestCase):
    """`owner_context.target: working`: uncommitted work reviewed through one embedded diff."""

    setUp = EmbeddedDiffTests.setUp
    git = EmbeddedDiffTests.git
    commit = EmbeddedDiffTests.commit

    def identity(self, **kwargs):
        kwargs.setdefault('base', self.base)
        return adapter.capture_identity(self.repo, record_host='record.md', target='working', **kwargs)

    def request(self, context=None, identity=None, stage='prepare'):
        return dict(schema_version=1, protocol_version=1, owner_id=adapter.OWNER_ID,
                    adapter_id=adapter.ADAPTER_ID, contract_version=1, stage=stage,
                    role='review', operation='review', profile='read-only',
                    task_kind='skill', host={'repo': str(self.repo), 'conversation_id': 'fixture'},
                    target_identity=identity or self.identity(),
                    owner_context=dict({'target': 'working', 'embed_diff': True}, **(context or {})),
                    task_selection={}, payload={'assignment': NAMES['review']})

    def prepare(self, **kwargs):
        return handle(self.request(**kwargs), 'prepare')['payload']

    def dirty(self):
        (self.repo / 'code.py').write_text('line one\nline two\n')
        (self.repo / 'new.py').write_text('print("untracked")\n')

    def test_untracked_content_is_embedded_and_identity_is_working_tree(self):
        self.dirty()
        identity = self.identity()
        self.assertEqual(identity['boundary'], 'working-tree')
        self.assertEqual(identity['base'], self.base)
        context = self.prepare()['context']
        self.assertIn('+line two', context)
        self.assertIn('+print("untracked")', context)
        self.assertNotIn('record.md', context.split('Embedded target diff', 1)[1])

    def test_filters_name_gaps_for_untracked_secret_lock_binary_and_invalid_utf8(self):
        self.dirty()
        (self.repo / '.env').write_text('TOKEN=hunter2\n')
        (self.repo / 'uv.lock').write_text('lock\n')
        (self.repo / 'logo.bin').write_bytes(b'\x00\x01binary')
        (self.repo / 'latin.txt').write_bytes(b'caf\xe9\n')
        prepared = self.prepare()
        context = prepared['context']
        self.assertTrue(prepared['accepted'], prepared)
        self.assertNotIn('hunter2', context)
        self.assertIn('Not embedded (possible secret, coverage gap): .env', context)
        self.assertIn('Not embedded (lockfile, coverage gap): uv.lock', context)
        self.assertIn('Not embedded (binary file, coverage gap): logo.bin', context)
        self.assertIn('Not embedded (not valid UTF-8, coverage gap): latin.txt', context)
        self.assertIn('+print("untracked")', context)
        self.assertEqual(prepared['brief_metrics']['not_embedded']['count'], 4)

    def test_symlink_outside_the_repository_is_a_gap_and_inside_is_embedded(self):
        self.dirty()
        os.symlink('/etc/hosts', self.repo / 'out-abs')
        os.symlink('../outside', self.repo / 'out-rel')
        os.symlink('code.py', self.repo / 'inside')
        context = self.prepare()['context']
        self.assertIn('Not embedded (symlink outside repository, coverage gap): out-abs', context)
        self.assertIn('Not embedded (symlink outside repository, coverage gap): out-rel', context)
        self.assertNotIn('coverage gap): inside', context)
        self.assertNotIn('/etc/hosts', context.split('Embedded target diff', 1)[1].split('```diff', 1)[1])

    def test_ignored_files_stay_out_of_the_tree_and_the_diff(self):
        (self.repo / '.gitignore').write_text('ignored.txt\n')
        (self.repo / 'ignored.txt').write_text('private ignored text\n')
        self.dirty()
        context = self.prepare()['context']
        self.assertNotIn('private ignored text', context)
        self.assertNotIn('ignored.txt\n+', context)
        listing = self.git('ls-tree', '-r', '--name-only', self.identity()['tree'])
        self.assertNotIn('ignored.txt', listing.split('\n'))

    def test_exclude_removes_untracked_paths_from_the_tree_and_names_them(self):
        self.dirty()
        (self.repo / 'scratch').mkdir()
        (self.repo / 'scratch' / 'notes.txt').write_text('scratch notes\n')
        identity = self.identity(exclude=['scratch'])
        self.assertNotEqual(identity['tree'], self.identity()['tree'])
        prepared = self.prepare(context={'exclude': ['scratch']}, identity=identity)
        self.assertTrue(prepared['accepted'], prepared)
        self.assertNotIn('scratch notes', prepared['context'])
        self.assertIn('coverage gap, do not read): scratch', prepared['context'])
        self.assertEqual(prepared['brief_metrics']['excluded'], 1)
        # Without the host repeating the exclusion the target is stale.
        stale = self.prepare(identity=identity)
        self.assertEqual(stale['status'], 'BLOCKED')
        self.assertIn('stale review target identity', stale['reason'])

    def test_working_target_without_base_is_blocked(self):
        self.dirty()
        identity = dict(self.identity())
        identity.pop('base')
        stopped = self.prepare(identity=identity)
        self.assertFalse(stopped['accepted'])
        self.assertEqual(stopped['status'], 'BLOCKED')
        self.assertEqual(stopped['reason'], 'working target needs a base commit')
        with self.assertRaises(ValueError):
            adapter.capture_identity(self.repo, target='working')

    def test_edit_or_new_untracked_file_after_prepare_makes_the_target_stale(self):
        self.dirty()
        identity = self.identity()
        self.assertTrue(self.prepare(identity=identity)['accepted'])
        (self.repo / 'code.py').write_text('line one\nline two\nthree\n')
        stopped = self.prepare(identity=identity)
        self.assertEqual(stopped['status'], 'BLOCKED')
        self.assertIn('stale review target identity', stopped['reason'])
        fresh = self.identity()
        (self.repo / 'later.txt').write_text('late\n')
        self.assertIn('stale review target identity', self.prepare(identity=fresh)['reason'])

    def test_validate_checks_freshness_and_target_must_agree_with_boundary(self):
        self.dirty()
        identity = self.identity()
        output = report(identity)
        envelope = self.request(identity=identity, stage='validate')
        envelope['payload'] = {'result': {'status': 'COMPLETED', 'output': output,
                                          'target_identity': identity}}
        self.assertTrue(handle(envelope, 'validate')['payload']['accepted'])
        (self.repo / 'later.txt').write_text('late\n')
        with self.assertRaisesRegex(ValueError, 'stale review target identity'):
            handle(envelope, 'validate')
        # `committed` (the default) refuses a working-tree identity, and the reverse.
        mismatch = self.request(identity=self.identity(), context={'target': 'committed'})
        self.assertIn('disagree', handle(mismatch, 'prepare')['payload']['reason'])
        committed = adapter.capture_identity(self.repo, record_host='record.md', base=self.base)
        mismatch = self.request(identity=committed)
        self.assertIn('disagree', handle(mismatch, 'prepare')['payload']['reason'])
        bad = self.request(identity=committed, context={'target': 'staged'})
        self.assertIn('committed or working', handle(bad, 'prepare')['payload']['reason'])

    def test_embedded_diff_reverse_applies_to_the_working_tree_and_leaves_it_alone(self):
        self.dirty()
        (self.repo / '.env').write_text('TOKEN=hunter2\n')
        index_before = (self.repo / '.git' / 'index').read_bytes()
        status_before = self.git('status', '--porcelain=v2')
        context = self.prepare()['context']
        diff = context.split('diff\n', 1)[1].rsplit('\n```', 1)[0] + '\n'
        applied = subprocess.run(['/usr/bin/git', '-C', str(self.repo), 'apply', '--check',
                                  '--reverse', '-'], env=self.env, input=diff.encode(),
                                 capture_output=True)
        self.assertEqual(applied.returncode, 0, applied.stderr)
        self.assertEqual((self.repo / '.git' / 'index').read_bytes(), index_before)
        self.assertEqual(self.git('status', '--porcelain=v2'), status_before)
        self.assertEqual((self.repo / 'new.py').read_text(), 'print("untracked")\n')

    def test_brief_metrics_sum_matches_the_brief_length(self):
        self.dirty()
        (self.repo / '.env').write_text('TOKEN=hunter2\n')
        prepared = self.prepare()
        metrics = prepared['brief_metrics']
        self.assertEqual(metrics['brief_bytes'], len(prepared['context'].encode('utf-8')))
        self.assertEqual(metrics['brief_bytes'], metrics['standard_sections_bytes'] +
                         metrics['host_body_bytes'] + metrics['embedded_diff_bytes'])
        self.assertEqual(metrics['embedded_files'], 2)
        self.assertEqual(metrics['not_embedded'], {'count': 1, 'reasons': {'possible secret': 1}})
        self.assertGreater(metrics['embedded_diff_bytes'], 0)
        self.assertEqual(metrics['excluded'], 0)

    def test_prepare_payload_always_carries_brief_metrics(self):
        self.dirty()
        payload = handle(self.request(), 'prepare')['payload']
        self.assertEqual(set(payload), {'accepted', 'context', 'brief_metrics'})

    def test_metrics_flag_is_accepted_and_changes_nothing(self):
        self.dirty()
        envelope = self.request()
        self.assertEqual(handle(envelope, 'prepare', with_metrics=True),
                         handle(envelope, 'prepare'))
        import io
        import contextlib
        outputs = []
        for argv in (['--stage', 'prepare'], ['--stage', 'prepare', '--metrics']):
            stdin = io.StringIO(json.dumps(envelope))
            stdout = io.StringIO()
            with mock.patch('sys.stdin', stdin), contextlib.redirect_stdout(stdout):
                self.assertEqual(adapter.main(argv), 0)
            outputs.append(json.loads(stdout.getvalue()))
        self.assertEqual(outputs[0], outputs[1])
        self.assertIn('brief_metrics', outputs[0]['payload'])

    def test_brief_names_the_author_of_every_disposition_and_the_host_rule(self):
        self.dirty()
        rows = [
            {'id': 'R1', 'decision': 'rejected', 'decided_by': 'host', 'reason': 'out of scope'},
            {'id': 'R2', 'decision': 'accepted', 'decided_by': 'owner', 'date': '2026-11-12',
             'owner_words': 'ship it as is'},
            {'id': 'R3', 'decision': 'deferred'},
            {'id': 'R4', 'decision': 'rejected', 'decided_by': 'admin'},
        ]
        context = self.prepare(context={'prior_dispositions': rows})['context']
        self.assertIn('Prior dispositions (author per row, data):', context)
        self.assertNotIn('Prior host dispositions', context)
        lines = {line.split(' ')[1]: line for line in context.splitlines() if line.startswith('- R')}
        self.assertIn('author: host', lines['R1'])
        self.assertIn('author: owner', lines['R2'])
        self.assertIn('2026-11-12', lines['R2'])
        self.assertIn('ship it as is', lines['R2'])
        self.assertIn('author unknown', lines['R3'])
        self.assertIn('author unknown', lines['R4'])
        self.assertNotIn('author: admin', lines['R4'])
        self.assertIn('A `host` decision is not an owner decision', context)
        self.assertIn('a finding the host rejected may be raised again', context)

    def test_brief_without_dispositions_has_no_dispositions_section(self):
        self.dirty()
        context = self.prepare()['context']
        self.assertNotIn('Prior dispositions', context)
        self.assertNotIn('not an owner decision', context)

    def test_brief_metrics_for_committed_target_and_no_embedding(self):
        identity = adapter.capture_identity(self.repo, record_host='record.md', base=self.base)
        envelope = self.request(identity=identity, context={'target': 'committed', 'embed_diff': False})
        metrics = handle(envelope, 'prepare')['payload']['brief_metrics']
        self.assertEqual(metrics['embedded_diff_bytes'], 0)
        self.assertEqual(metrics['embedded_files'], 0)
        self.assertEqual(metrics['brief_bytes'], metrics['standard_sections_bytes'] + metrics['host_body_bytes'])

    def test_committed_mode_is_unchanged_and_still_rejects_a_dirty_tree(self):
        (self.repo / 'new.py').write_text('untracked\n')
        identity = adapter.capture_identity(self.repo, record_host='record.md', base=self.base)
        self.assertEqual(identity['boundary'], 'committed-tree')
        stopped = handle(self.request(identity=identity, context={'target': 'committed'}),
                                 'prepare')['payload']
        self.assertEqual(stopped['status'], 'BLOCKED')
        self.assertIn('dirty implementation', stopped['reason'])

    def test_actual_core_accepts_the_working_tree_boundary(self):
        HostContext, dispatch, load_config, parse_request, TaskContext = launcher_api(self)
        self.dirty()
        identity = self.identity()
        fake_bin = self.root / 'bin'
        fake_bin.mkdir()
        (fake_bin / 'python3').symlink_to(sys.executable)
        fixture = '''#!/usr/bin/env python3
import sys,json,uuid
from pathlib import Path
sys.stdin.read()
args=sys.argv[1:]
print(json.dumps({'type':'thread.started','thread_id':str(uuid.uuid4())}))
print(json.dumps({'type':'session_meta','payload':{'model':'gpt-6.1-sol','reasoning_effort':'low'}}))
Path(args[args.index('-o')+1]).write_text(json.dumps({'schema_version':1,'status':'COMPLETED','output':OUTPUT}))
'''.replace('OUTPUT', repr(report(identity)))
        (fake_bin / 'codex').write_text(fixture)
        (fake_bin / 'codex').chmod(0o700)
        policy = {'schema_version': 1, 'agents': {'codex': {
            'models': {'gpt-6.1-sol': ['low']}, 'default_model': 'gpt-6.1-sol',
            'default_effort': 'low', 'profiles': ['read-only'],
            'capabilities': {'read-only': 'supported'}}}}
        artifact_root = self.root / 'artifacts'
        skill = Path(adapter.__file__).resolve().parents[1]
        binding = {'owner_id': adapter.OWNER_ID, 'adapter_id': adapter.ADAPTER_ID,
                   'protocol_version': 1, 'contract_version': 1,
                   'capabilities': list(adapter.CAPABILITIES), 'installed_root': str(skill),
                   'entrypoint': str(Path(adapter.__file__).resolve()), 'interpreter': sys.executable}
        host = HostContext(load_config(host_config=policy, role='review', profile='read-only'),
            TaskContext(str(self.root / 'registry'), str(self.repo), 'fixture'),
            'claude', str(self.repo), str(artifact_root), identity,
            assignment_kind='skill', installed_skills={NAMES['review']: {
                'origin': 'fixture-agentflow', 'base': str(skill), 'integration_required': True}},
            integration=binding, owner_context={'artifact_root': str(artifact_root),
                                                'target': 'working', 'embed_diff': True},
            environment={'HOME': str(self.root), 'PATH': str(fake_bin)}, timeout_seconds=5)
        result = dispatch(parse_request('codex [' + NAMES['review'] + ']'), host).results[0]
        self.assertEqual(result['status'], 'COMPLETED', result.get('reason'))
        self.assertTrue(Path(result['domain_intake']['review_path']).is_file())


class RoleDataTests(unittest.TestCase):
    """Each copy serves the role named in the data of its own skill."""

    setUp = ReviewPolicyTests.setUp
    git = ReviewPolicyTests.git
    identity = ReviewPolicyTests.identity
    request = ReviewPolicyTests.request

    def execution_context(self):
        identity = self.identity()
        run = self.root / 'prior-review'
        run.mkdir()
        path = run / 'review.md'
        path.write_text(report(identity))
        (run / 'identity.json').write_text(json.dumps(identity))
        entry = {'task_id': 'task1', 'role': 'review', 'status': 'COMPLETED',
                 'review_path': str(path), 'identity': identity}
        artifact_root = self.root / 'receiver-artifacts'
        artifact_root.mkdir()
        context = {'active_task_id': 'task1', 'review_records': [entry],
                   'artifact_root': str(artifact_root), 'intake_binding_id': 'fixture-receiver'}
        return identity, path, context

    def test_role_and_name_come_from_each_own_skill_data(self):
        self.assertEqual(adapter.own_skill()[1], 'review')
        self.assertEqual(execution_adapter.own_skill()[1], 'execution')
        for module in ADAPTERS.values():
            data = (skill_dir(module) / 'SKILL.md').read_text('utf-8')
            self.assertIn('name: ' + module.own_skill()[0] + '\n', data)
        self.assertNotEqual(NAMES['review'], NAMES['execution'])

    def test_prepare_for_role_review_runs_from_its_own_skill_directory(self):
        self.assertEqual(skill_dir(adapter), Path(__file__).resolve().parents[1])
        payload = handle(self.request(), 'prepare')['payload']
        self.assertTrue(payload['accepted'])
        self.assertIn('Current target identity', payload['context'])

    def test_prepare_for_role_execution_runs_from_its_own_skill_directory(self):
        self.assertNotEqual(skill_dir(execution_adapter), skill_dir(adapter))
        identity, path, context = self.execution_context()
        payload = handle(self.request(role='execution', context=context), 'prepare')['payload']
        self.assertTrue(payload['accepted'])
        own = (skill_dir(execution_adapter) / 'SKILL.md').read_text('utf-8')
        self.assertTrue(payload['context'].startswith(own))
        self.assertIn(str(path), payload['context'])

    def test_each_copy_rejects_the_other_role(self):
        _, _, context = self.execution_context()
        with self.assertRaisesRegex(ValueError, 'serves role review only'):
            adapter.handle(self.request(role='execution', context=context), 'prepare')
        with self.assertRaisesRegex(ValueError, 'serves role execution only'):
            execution_adapter.handle(self.request(), 'prepare')

    def test_copy_with_the_other_role_in_its_data_rejects_the_assignment(self):
        for source, other in ((adapter, 'execution'), (execution_adapter, 'review')):
            with self.subTest(copy_role=other):
                fake = self.root / ('fake-' + other)
                (fake / 'scripts').mkdir(parents=True)
                shutil.copyfile(source.__file__, fake / 'scripts/owner_adapter.py')
                (fake / 'SKILL.md').write_text('---\nname: fixture-skill\nmetadata:\n'
                                               '  owner-adapter-role: "' + other + '"\n---\n')
                module = _load(fake / 'scripts/owner_adapter.py', 'fake_' + other)
                role = 'review' if other == 'execution' else 'execution'
                _, _, context = self.execution_context() if role == 'execution' else (None, None, {})
                request = self.request(role=role, context=context)
                with self.assertRaisesRegex(ValueError, 'serves role ' + other + ' only'):
                    module.handle(request, 'prepare')

    def test_role_data_is_required(self):
        fake = self.root / 'no-role'
        (fake / 'scripts').mkdir(parents=True)
        shutil.copyfile(adapter.__file__, fake / 'scripts/owner_adapter.py')
        (fake / 'SKILL.md').write_text('---\nname: fixture-skill\n---\n')
        module = _load(fake / 'scripts/owner_adapter.py', 'fake_no_role')
        with self.assertRaisesRegex(ValueError, 'owner-adapter-role'):
            module.handle(self.request(), 'prepare')

    def test_first_word_is_compared_with_the_own_name_only(self):
        envelope = self.request()
        envelope['payload']['assignment'] = NAMES['execution']
        with self.assertRaisesRegex(ValueError, 'disagree'):
            adapter.handle(envelope, 'prepare')

    def test_route_accepts_the_three_effect_types(self):
        identity, path, context = self.execution_context()
        chosen = {'review_path': str(path), 'identity': identity}
        labels = ('Changed paths', 'Previous verification', 'Checks to rerun', 'Re-review',
                  'Blocking', 'Deferred', 'Rulings for the execution record', 'Durable rulings')

        def resolution(route):
            return ('R2-security-specialist-F1 ACCEPT - fixture\n'
                    + '\n'.join(label + ': none' for label in labels) + '\nRoute: ' + route)

        for route in ('verification', 'spec change', 'plan change', 'verification (re-review first)'):
            with self.subTest(route=route):
                self.assertEqual(execution_adapter.validate_resolution(resolution(route), chosen),
                                 ['R2-security-specialist-F1'])
        # Old route values are spelled in parts: they equal skill names, which this file must not name.
        old = ('ver' + 'ify', 'spec' + 'ify', '-'.join(('plan', 'craft')))
        for route in old + (old[0] + ' (x)', 'verifications', 'spec'):
            with self.subTest(route=route):
                with self.assertRaisesRegex(ValueError, 'invalid review resolution route'):
                    execution_adapter.validate_resolution(resolution(route), chosen)


if __name__ == '__main__':
    unittest.main()
