# SPDX-License-Identifier: MIT
"""Offline only. Run with python3 -I -B tests/hy_studio_test.py.

All jobs, documents, model bytes, host names and transport results below
are synthetic. No repository art, credential, system keychain or network.
"""
import base64
from contextlib import ExitStack, redirect_stderr, redirect_stdout
from http.client import BadStatusLine, IncompleteRead, InvalidURL
import io
import json
import os
from pathlib import Path
import socket
import struct
import sys
from tempfile import TemporaryDirectory
import traceback
import unittest
from unittest.mock import Mock, call, patch
from urllib.error import HTTPError, URLError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts' / 'art'))
try:
    import hy_transport as wire
    import hy_studio as studio
finally:
    sys.path.pop(0)


MARK = 'OFFLINE_ECHO_MUST_NOT_ESCAPE'
CDN = 'https://fixture.invalid.myqcloud.com/output?signature=' + MARK
FOREIGN = 'https://files.invalid/output?signature=' + MARK
TASK = 'fixture-100'
QUEUED = {'id': TASK, 'status': 'queued'}
# A header-shaped byte array for the local size/fingerprint checks. It is
# deliberately neither a decodable picture nor a real drawing.
HEADER = b'\x89PNG\r\n\x1a\n' + b'\0'*8 + struct.pack('>II', 256, 256) + b'fixture'
FBX = (b'Kaydara FBX Binary  \x00\x1a\x00' + struct.pack('<I', 7700)
       + bytes(193) + bytes.fromhex('f85a8c6adef5d97eece90ce3758f290b'))
ASCII_FBX = (b'; FBX 7.4.0 project file\nFBXHeaderExtension: {\n  FBXVersion: 7400\n}\n'
             b'Objects: {\n  Model: 1, "Model::Fixture", "LimbNode" {\n  }\n}\n'
             b'Connections: {\n  C: "OO",1,0\n}\n')


def glb(**updates):
    """A single untextured triangle made in memory, with no external buffers."""
    positions = struct.pack('<9f', 0, 0, 0, 1, 0, 0, 0, 1, 0)
    doc = dict(asset={'version': '2.0'}, buffers=[{'byteLength': len(positions)}],
               bufferViews=[{'buffer': 0, 'byteLength': len(positions)}],
               accessors=[dict(bufferView=0, componentType=5126, count=3,
                               type='VEC3', min=[0, 0, 0], max=[1, 1, 0])],
               meshes=[{'primitives': [{'attributes': {'POSITION': 0}}]}],
               nodes=[{'mesh': 0}], scenes=[{'nodes': [0]}], scene=0)
    doc.update(updates)
    text = json.dumps(doc).encode()
    text += b' ' * (-len(text) % 4)
    chunks = (struct.pack('<I4s', len(text), b'JSON') + text
              + struct.pack('<I4s', len(positions), b'BIN\0') + positions)
    return struct.pack('<4sII', b'glTF', 2, 12+len(chunks)) + chunks


def done(ext='fbx', url=CDN, task=TASK):
    return dict(id=task, status='completed', result_credit_consumed=10,
                data=[{'type': 'preview', 'url': FOREIGN}, {'type': ext.upper(), 'url': url}])


class Offline(unittest.TestCase):
    def setUp(self):
        stack = ExitStack()
        self.addCleanup(stack.close)
        self.root = Path(stack.enter_context(TemporaryDirectory()))
        self.dest = self.root / 'jobs'
        self.addCleanup(os.umask, os.umask(0o077))
        stack.enter_context(patch.object(os, 'environ', {}))
        # Fail on accidental I/O even if a test starts using a real client.
        for obj, name in [(studio, 'keychain'), (wire, 'keychain'), (wire, 'build_opener'),
                          (socket, 'getaddrinfo'), (socket, 'create_connection'),
                          (socket.socket, 'connect'), (socket.socket, 'connect_ex')]:
            stack.enter_context(patch.object(obj, name, side_effect=AssertionError('offline: '+name)))
        self.output = io.StringIO()
        stack.enter_context(redirect_stdout(self.output))
        stack.enter_context(redirect_stderr(self.output))

    def private(self, *extra):
        for value in (self.output.getvalue(), *extra):
            self.assertNotIn(MARK, str(value))
            self.assertNotIn('signature=', str(value))
            self.assertNotIn(base64.b64encode(HEADER).decode(), str(value))
        for f in self.dest.rglob('*'):
            if not f.is_symlink() and f.is_file():
                data = f.read_bytes()
                self.assertNotIn(MARK.encode(), data)
                self.assertNotIn(base64.b64encode(HEADER), data)

    def failure(self, action, *args):
        try:
            action(*args)
        except wire.StudioError as exc:
            self.private(''.join(traceback.format_exception(type(exc), exc, exc.__traceback__)))
            return str(exc)
        self.fail('StudioError expected')


class Jobs(Offline):
    def setUp(self):
        super().setUp()
        original = studio.plan
        guard = patch.object(studio, 'plan', lambda name, root=self.root: original(name, root))
        guard.start()
        self.addCleanup(guard.stop)
        self.api = Mock(spec=['call', 'fetch'])
        self.client = Mock(return_value=self.api)
        self.motion('one')
        self.motion('two')
        self.job = studio.plan('motion.one')

    def put(self, path, data):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data), encoding='utf-8')

    def motion(self, name, **overrides):
        doc = dict(schema=1, id=name, prompt=MARK + name, seconds=4)
        self.put(self.root / 'art' / 'motions' / (name+'.json'), {**doc, **overrides})

    def asset(self, name):
        folder = self.root / 'art' / 'cast' / name
        self.put(folder / 'asset.json',
                 dict(schema=1, id=name, reference=dict(file='reference.png', sha256=studio.digest(HEADER)),
                      mesh=dict(targetFaces=16000, texture='4k', pbr=True), rig=dict(motionType=1, posture='A')))
        path = folder / 'reference.png'
        path.write_bytes(HEADER)
        return path

    def cli(self, *args):
        studio.run(list(args), client=self.client, dest=self.dest)

    def receipt(self, job=None):
        return studio.load_job(job or self.job, self.dest)

    def submitted(self):
        self.api.call.return_value = QUEUED
        self.cli('submit', self.job.name, '--max-credits', '10')
        self.api.reset_mock()

    def test_plan_is_local_and_counts_unique_new_jobs_only(self):
        self.asset('one')
        self.cli('plan', 'motion.one', 'motion.one', 'mesh.one', 'rig.one')
        self.assertIn('new 65 credits', self.output.getvalue())
        self.assertNotIn('credential', self.output.getvalue())
        self.assertFalse(self.dest.exists())
        self.client.assert_not_called()
        self.private()

    def test_no_client_created_for_missing_budget_or_excess_concurrency(self):
        for name in ('one', 'two', 'three', 'four'):
            self.asset(name)
        for args in [('motion.one',), ('motion.one', '--max-credits', '9'),
                     ('mesh.one', 'motion.one', '--max-credits', '54'),
                     ('motion.one', 'motion.two', '--max-credits', '20'),
                     ('rig.one', 'rig.two', '--max-credits', '20'),
                     ('mesh.one', 'mesh.two', 'mesh.three', 'mesh.four', '--max-credits', '180'),
                     ('motion.one', '--max-credits', '10', '--wait', '-1')]:
            with self.subTest(args=args):
                self.failure(self.cli, 'submit', *args)
        self.client.assert_not_called()
        self.assertFalse(self.dest.exists())

    def test_normalized_job_identity_survives_restarts_and_distinguishes_edits(self):
        self.api.call.return_value = QUEUED
        self.cli('submit', 'motion.one', 'motion.one', '--max-credits', '10')
        self.cli('submit', 'motion.one')
        self.api.call.assert_called_once_with('submit', self.job.body)
        self.assertEqual(self.receipt()['id'], TASK)
        self.motion('one', seconds=6)
        revised = studio.plan('motion.one')
        self.assertNotEqual(revised.path(self.dest), self.job.path(self.dest))
        self.failure(self.cli, 'submit', 'motion.one', '--max-credits', '9')
        self.api.call.assert_called_once()
        self.cli('submit', 'motion.one', '--max-credits', '10')
        self.assertEqual(self.api.call.call_count, 2)
        self.assertEqual(self.receipt()['fingerprint'], self.job.uid)
        self.private()

    def test_a_changed_batch_only_reserves_credit_for_unclaimed_work(self):
        self.submitted()
        self.asset('extra')
        self.api.call.return_value = dict(id='mesh-002', status='queued')
        self.failure(self.cli, 'submit', self.job.name, 'mesh.extra', '--max-credits', '44')
        self.api.call.assert_not_called()
        self.cli('submit', self.job.name, 'mesh.extra', '--max-credits', '45')
        mesh = studio.plan('mesh.extra')
        self.api.call.assert_called_once_with('submit', mesh.body)
        self.assertEqual(self.receipt()['id'], TASK)
        self.assertEqual(self.receipt(mesh)['id'], 'mesh-002')
        self.private()

    def test_concurrent_writers_cannot_both_submit(self):
        # Deterministic race: writer B takes the on-disk claim after A
        # checked for a receipt and just before A opens it exclusively.
        write = studio.write
        self.api.call.return_value = QUEUED
        raced = False

        def competing(path, data, **kw):
            nonlocal raced
            if kw.get('new') and not raced:
                raced = True
                studio.submit(self.job, self.dest, self.api)
            return write(path, data, **kw)

        with patch.object(studio, 'write', competing):
            try:
                studio.submit(self.job, self.dest, self.api)
            except (FileExistsError, wire.StudioError):
                pass
        self.assertTrue(raced)
        self.assertEqual(self.receipt()['id'], TASK)
        self.api.call.assert_called_once_with('submit', self.job.body)
        self.private()

    def test_uncertain_submit_never_retries_automatically(self):
        self.api.call.side_effect = wire.StudioError('offline timeout')
        self.failure(self.cli, 'submit', 'motion.one', '--max-credits', '10')
        self.assertEqual(self.receipt()['status'], 'unconfirmed')
        self.failure(self.cli, 'submit', 'motion.one', '--max-credits', '10')
        self.failure(self.cli, 'collect', 'motion.one')
        self.api.call.assert_called_once()
        self.api.fetch.assert_not_called()

    def test_missing_or_invalid_confirmation_never_initiates_another_request(self):
        for i, value in enumerate([None, False, True, {}, ['job-01'], 'x', 'job/with/path', CDN, 't'*97]):
            slug = 'fixture'+str(i)
            self.motion(slug)
            job = studio.plan('motion.'+slug)
            self.api.call.return_value = {'id': value}
            self.failure(self.cli, 'submit', job.name, '--max-credits', '10')
            self.assertEqual(self.receipt(job)['status'], 'unconfirmed')
            self.assertNotIn('id', self.receipt(job))
            self.failure(self.cli, 'submit', job.name, '--max-credits', '10')
            self.api.call.assert_called_once_with('submit', job.body)
            self.api.reset_mock()

    def test_integer_confirmation_is_preserved_as_text_for_future_queries(self):
        self.api.call.side_effect = [dict(id=1234567), dict(id=1234567, status='in_progress')]
        self.cli('submit', self.job.name, '--max-credits', '10')
        self.assertEqual(self.receipt()['id'], '1234567')
        self.cli('collect', self.job.name)
        self.api.call.assert_called_with('query', dict(model=self.job.model, id='1234567'))

    def test_orphaned_claim_and_wrong_fingerprint_are_not_fresh_work(self):
        path = self.job.path(self.dest) / 'receipt.json'
        row = dict(model=self.job.model, name=self.job.name, fingerprint=self.job.uid, status='pending')
        self.put(path, row)
        self.failure(self.cli, 'submit', self.job.name, '--max-credits', '50')
        self.put(path, {**row, 'fingerprint': '0'*64, 'id': TASK})
        self.failure(self.cli, 'submit', self.job.name, '--max-credits', '50')
        self.failure(self.cli, 'collect', self.job.name)
        self.api.call.assert_not_called()

    def test_timeout_resumes_by_id_and_saved_bytes_are_verified_each_time(self):
        self.api.call.side_effect = [QUEUED, QUEUED, dict(id=TASK, status='in_progress'), done()]
        self.api.fetch.return_value = FBX
        now = [0]
        with patch.object(studio, 'time') as clock:
            clock.time.return_value = 123456
            clock.monotonic.side_effect = lambda: now[0]
            clock.sleep.side_effect = lambda n: now.__setitem__(0, now[0]+n)
            self.failure(self.cli, 'submit', self.job.name, '--max-credits', '10', '--wait', '3')
        self.assertEqual(now[0], 3)
        self.assertEqual(self.receipt()['status'], 'in_progress')
        self.cli('collect', self.job.name)
        row = self.receipt()
        self.assertEqual((row['status'], row['credits'], row['bytes'], row['sha256']),
                         ('saved', 10, len(FBX), studio.digest(FBX)))
        path = self.job.path(self.dest) / row['file']
        self.assertEqual(path.read_bytes(), FBX)
        self.cli('collect', self.job.name)
        self.api.fetch.assert_called_once_with(CDN)
        self.assertEqual(self.api.call.call_args_list,
                         [call('submit', self.job.body)]+[call('query', dict(model=self.job.model, id=TASK))]*3)
        path.write_bytes(b'damaged local copy')
        self.failure(self.cli, 'collect', self.job.name)
        self.assertEqual(path.read_bytes(), b'damaged local copy')
        self.api.fetch.assert_called_once()
        self.private()

    def test_anomalous_submission_status_retains_only_the_id_and_a_safe_label(self):
        self.api.call.side_effect = [dict(id=TASK, status=CDN), done()]
        self.api.fetch.return_value = FBX
        self.cli('submit', self.job.name, '--max-credits', '10')
        self.assertEqual(self.receipt()['status'], 'unknown')
        self.assertEqual(self.receipt()['id'], TASK)
        self.cli('submit', self.job.name)
        self.cli('collect', self.job.name)
        self.assertEqual(self.receipt()['status'], 'saved')
        self.assertEqual([c.args[0] for c in self.api.call.call_args_list], ['submit', 'query'])
        studio.report(self.job, dict(status=CDN, credits=MARK, bytes=800, file=CDN, sha256=MARK))
        self.private()

    def test_unrecognized_response_and_failed_jobs_do_not_auto_submit(self):
        self.submitted()
        for result in [done(task='fixture-other'), dict(id=TASK, status=MARK),
                       dict(id=TASK, status='completed', data=[CDN]),
                       dict(id=TASK, status='completed', data={'url': CDN}),
                       dict(id=TASK, status='completed', data=[{'type': 'png', 'url': CDN}]),
                       done(url=FOREIGN),
                       *[{**done(), 'result_credit_consumed': v} for v in [MARK, -1, 1.1, True, 10**12]],
                       dict(id=TASK, status='failed', error=CDN)]:
            with self.subTest(fields=list(result)):
                self.api.call.return_value = result
                self.failure(self.cli, 'collect', self.job.name)
                self.assertEqual(self.receipt()['id'], TASK)
        self.assertEqual(self.receipt()['status'], 'failed')
        self.cli('submit', self.job.name, '--max-credits', '100')
        self.assertTrue(all(c.args[0] == 'query' for c in self.api.call.call_args_list))
        self.api.fetch.assert_not_called()
        self.private()

    def test_interrupted_and_truncated_downloads_can_resume_with_the_same_job(self):
        self.submitted()
        self.api.call.return_value = {**done(), 'result_credit_consumed': '10.00'}
        self.api.fetch.side_effect = [wire.StudioError('connection interrupted'), FBX[:-1], FBX]
        path = self.job.path(self.dest) / 'original.fbx'
        for _ in range(2):
            self.failure(self.cli, 'collect', self.job.name)
            self.assertFalse(path.exists())
            self.assertNotEqual(self.receipt()['status'], 'saved')
        self.cli('collect', self.job.name)
        self.assertEqual(path.read_bytes(), FBX)
        self.assertEqual(self.receipt()['credits'], 10)
        self.assertEqual(self.api.call.call_args_list, [call('query', dict(model=self.job.model, id=TASK))]*3)
        self.private()

    def test_interrupted_receipt_adopts_only_a_byte_identical_original(self):
        self.submitted()
        path = self.job.path(self.dest) / 'original.fbx'
        path.write_bytes(ASCII_FBX)
        self.api.call.return_value = done()
        self.api.fetch.side_effect = [FBX, ASCII_FBX]
        self.failure(self.cli, 'collect', self.job.name)
        self.assertEqual(path.read_bytes(), ASCII_FBX)
        self.cli('collect', self.job.name)
        self.assertEqual(self.receipt()['sha256'], studio.digest(ASCII_FBX))

    def test_motion_and_art_validation_happens_before_any_transport(self):
        for invalid in ('motion../x', 'motion.Upper', 'mesh.../test', 'motion.one\n', 'rig.one/other'):
            self.failure(self.cli, 'plan', invalid)
        for values in [dict(seconds=True), dict(seconds=0), dict(seconds=13),
                       dict(prompt=''), dict(prompt='a'*129), dict(id='different')]:
            self.motion('bogus', **values)
            self.failure(self.cli, 'submit', 'motion.bogus', '--max-credits', '20')
        image = self.asset('fixture')
        image.write_bytes(HEADER+b'changed')
        self.failure(self.cli, 'submit', 'mesh.fixture', '--max-credits', '45')
        other = self.root / 'synthetic'
        other.write_bytes(HEADER)
        image.unlink()
        image.symlink_to(other)
        self.failure(self.cli, 'plan', 'mesh.fixture')
        self.client.assert_not_called()

    def test_rig_needs_the_same_verified_mesh_and_uses_a_fresh_approved_url(self):
        self.asset('character')
        mesh = studio.plan('mesh.character')
        rig = studio.plan('rig.character')
        self.failure(studio.submit, rig, self.dest, self.api)
        self.api.call.assert_not_called()
        self.api.call.side_effect = [QUEUED, done('glb'), done('glb', FOREIGN), done('glb'), dict(id='rig-200')]
        self.api.fetch.return_value = glb()
        self.cli('submit', mesh.name, '--max-credits', '45')
        self.cli('collect', mesh.name)
        path = mesh.path(self.dest) / 'original.glb'
        original = path.read_bytes()
        path.write_bytes(b'changed')
        self.failure(self.cli, 'submit', rig.name, '--max-credits', '10')
        self.assertEqual(self.api.call.call_count, 2)
        path.write_bytes(original)
        self.failure(self.cli, 'submit', rig.name, '--max-credits', '10')
        self.assertFalse(self.receipt(rig))
        self.cli('submit', rig.name, '--max-credits', '10')
        self.api.call.assert_called_with('submit', dict(model=studio.RIG, motion_type=1,
                                                        file_3d={'type': 'glb', 'url': CDN}))
        self.assertEqual(self.receipt(rig)['id'], 'rig-200')
        self.assertEqual([c.args[0] for c in self.api.call.call_args_list],
                         ['submit', 'query', 'query', 'query', 'submit'])
        self.private()

    def test_saved_receipt_may_not_redirect_readers_to_another_path(self):
        self.submitted()
        self.api.call.return_value = done()
        self.api.fetch.return_value = FBX
        self.cli('collect', self.job.name)
        folder = self.job.path(self.dest)
        record = self.receipt()
        fake = folder.parent / 'other.fbx'
        fake.write_bytes(FBX)
        for filename in ('../other.fbx', str(fake)):
            self.put(folder / 'receipt.json', {**record, 'file': filename})
            self.failure(self.cli, 'collect', self.job.name)
        self.put(folder / 'receipt.json', record)
        source = folder / record['file']
        source.unlink()
        source.symlink_to(fake)
        self.failure(self.cli, 'collect', self.job.name)
        self.api.fetch.assert_called_once()


class FileChecks(Offline):
    def test_only_whole_fbx_structures_are_accepted(self):
        studio.check_bytes(FBX, 'fbx')
        studio.check_bytes(ASCII_FBX, 'fbx')
        for data in (b'', b'; FBX', b'Kaydara FBX Binary', FBX[:34]+FBX[-16:],
                     FBX[:-1], FBX[:23]+bytes(4)+FBX[27:],
                     ASCII_FBX.replace(b'Objects:', b'ignored:'), ASCII_FBX.rstrip()[:-1]):
            self.failure(studio.check_bytes, data, 'fbx')

    def test_whole_glb_requires_a_v2_mesh_and_embedded_bin(self):
        src = glb()
        studio.check_bytes(src, 'glb')
        broken_json = src[:20]+b'!'+src[21:]
        for data in (b'', b'glTF', src[:-1], broken_json, src[:12]+struct.pack('<I', 2**30)+src[16:],
                     src.replace(b'BIN\0', b'XYZ\0'), glb(asset={'version': '1.0'}), glb(meshes=[]),
                     glb(buffers=[dict(byteLength=36, uri=FOREIGN)]), glb(buffers=[dict(byteLength=600)]),
                     glb(buffers=[dict(byteLength=-1)]), glb(buffers=[None])):
            self.failure(studio.check_bytes, data, 'glb')
        self.failure(studio.check_bytes, src, 'other')

    def test_receipt_ids_and_links_cannot_become_queries(self):
        job = studio.Job('motion.fake', {'model': studio.MOTION}, 10, 'fbx')
        path = job.path(self.dest) / 'receipt.json'
        path.parent.mkdir(parents=True)
        api = Mock(spec=['call', 'fetch'])
        row = dict(name=job.name, model=job.model, fingerprint=job.uid, status='queued')
        for value in [False, [], 12, 'x', 'a'*97, 'https://fixture.invalid', 'bad\nid']:
            path.write_text(json.dumps({**row, 'id': value}), encoding='utf-8')
            self.failure(studio.collect, job, self.dest, api)
        sibling = self.root / 'untrusted.json'
        sibling.write_text(json.dumps({**row, 'id': TASK}), encoding='utf-8')
        path.unlink()
        path.symlink_to(sibling)
        self.failure(studio.collect, job, self.dest, api)
        api.call.assert_not_called()
        api.fetch.assert_not_called()


class TransportChecks(Offline):
    def setUp(self):
        super().setUp()
        # Bypass the real initializer entirely. Requests are plain objects
        # examined by a spy. No HTTP handler or TLS session is ever opened.
        self.http = object.__new__(wire.Transport)
        self.http.key = MARK
        self.http.net = Mock(spec=['open'])
        self.open = self.http.net.open

    def test_authentication_stays_on_the_fixed_service_and_download_has_no_body(self):
        self.open.side_effect = [io.BytesIO(json.dumps(QUEUED).encode()), io.BytesIO(FBX)]
        body = dict(model=studio.MOTION, prompt=MARK)
        self.assertEqual(self.http.call('submit', body), QUEUED)
        self.assertEqual(self.http.fetch(CDN), FBX)
        submit, fetch = [c.args[0] for c in self.open.call_args_list]
        self.assertEqual(submit.full_url, 'https://tokenhub.tencentmaas.com/v1/api/3d/submit')
        self.assertEqual(submit.get_method(), 'POST')
        self.assertEqual(submit.get_header('Authorization'), 'Bearer '+MARK)
        self.assertEqual(json.loads(submit.data), body)
        self.assertEqual(fetch.full_url, CDN)
        self.assertEqual(fetch.get_method(), 'GET')
        self.assertIsNone(fetch.get_header('Authorization'))
        self.assertIsNone(fetch.data)
        self.private()

    def test_foreign_host_userinfo_redirect_and_unknown_command_are_rejected_before_open(self):
        for url in (FOREIGN, 'http://unit.myqcloud.com/job', 'file:///tmp/fixture',
                    'https://unit.myqcloud.com.invalid/job', 'https://notmyqcloud.com/job',
                    'https://unit.myqcloud.com@files.invalid/job',
                    'https://user:pass@unit.myqcloud.com/job',
                    'https://unit.myqcloud.com:444/job', 'https://unit.myqcloud.com:bad/job',
                    'https://[bad-host', 'https://127.0.0.1/job', None):
            self.failure(self.http.fetch, url)
        self.failure(self.http.call, FOREIGN, {})
        self.failure(wire.NoRedirect().redirect_request, None, None, 302, 'redirect', {}, FOREIGN)
        self.open.assert_not_called()

    def test_service_errors_expose_neither_response_body_nor_request_details(self):
        doc = json.dumps({'error': {'code': MARK, 'message': CDN}, 'echo': MARK}).encode()
        for method, args in [(self.http.call, ('query', {'id': MARK})), (self.http.fetch, (CDN,))]:
            for err in (HTTPError(CDN, 403, MARK, {}, io.BytesIO(doc)), URLError(MARK), OSError(MARK),
                        IncompleteRead(MARK.encode()), InvalidURL(CDN), BadStatusLine(MARK)):
                with self.subTest(method=method.__name__, error=type(err).__name__):
                    self.open.side_effect = err
                    message = self.failure(method, *args)
                    if isinstance(err, HTTPError):
                        self.assertIn('403', message)
                        err.close()
        self.open.side_effect = None
        for blob in (doc, b'[]', b'null', MARK.encode(), b'\xff'):
            self.open.return_value = io.BytesIO(blob)
            self.failure(self.http.call, 'query', {'id': TASK})

    def test_failed_submit_cannot_echo_headers_into_an_unconfirmed_receipt(self):
        doc = json.dumps({'error': {'code': MARK, 'message': CDN}}).encode()
        err = HTTPError(CDN, 401, MARK, {}, io.BytesIO(doc))
        self.addCleanup(err.close)
        self.open.side_effect = err
        job = studio.Job('motion.fake', {'model': studio.MOTION, 'prompt': MARK}, 10, 'fbx')
        self.failure(studio.submit, job, self.dest, self.http)
        row = studio.load_job(job, self.dest)
        self.assertEqual(row['status'], 'unconfirmed')
        self.assertNotIn('id', row)
        self.failure(studio.submit, job, self.dest, self.http)
        self.open.assert_called_once()
        self.private()

    def test_byte_bound_is_enforced_even_without_a_content_length(self):
        with patch.object(wire, 'MAX_SOURCE', 32):
            self.open.return_value = io.BytesIO(b'a'*32)
            self.assertEqual(self.http.fetch(CDN), b'a'*32)
            self.open.return_value = io.BytesIO(b'a'*33)
            self.failure(self.http.fetch, CDN)


if __name__ == '__main__':
    unittest.main()
