"""Pure definition checks; no installed engine, network, or user builds required."""
import hashlib
import importlib.util
from pathlib import Path
import tempfile
import unittest
import sys
sys.dont_write_bytecode = True

spec = importlib.util.spec_from_file_location('coverage', Path(__file__).resolve().parents[1] / 'tools/pob2/patch_coverage.py')
coverage = importlib.util.module_from_spec(spec)
spec.loader.exec_module(coverage)


class CoverageTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='forge-coverage-test-')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.file = self.root / 'Data/Skills/support.lua'
        self.file.parent.mkdir(parents=True)
        self.block = b'skills["Example"] = {\r\n\tstats = { 20 },\r\n}'
        self.digest = hashlib.sha256(self.block).hexdigest()
        self.file.write_bytes(self.block + b'\r\nskills["Other"] = {\r\n}\r\n')
        self.ledger = {'patch': '1.0.0', 'reviewedAt': '2026-12-12', 'rules': [{
            'name': 'Example', 'skillId': 'Example', 'file': 'Data/Skills/support.lua',
            'url': 'https://example.invalid/notes', 'mismatchedDefinitions': [self.digest],
            'verifiedDefinitions': [], 'knownMismatch': 'Known old mechanic.'}]}

    def test_exact_definition_bytes_keep_line_endings_and_stop_at_next_record(self):
        self.assertEqual(coverage.definition_bytes(self.file.read_bytes(), 'Example'), self.block)
        self.assertEqual(coverage.definition_bytes(self.file.read_bytes(), 'Absent'), b'')

    def test_known_mismatch_carries_evidence_without_absolute_paths(self):
        warning = coverage.inspect_coverage(self.root, self.ledger)['warnings'][0]
        self.assertEqual(warning['definitionSha256'], self.digest)
        self.assertIn('Known old mechanic.', warning['message'])
        self.assertEqual(warning['source'], 'Data/Skills/support.lua')
        self.assertNotIn(str(self.root), str(warning))

    def test_new_definition_does_not_silently_count_as_verified(self):
        self.file.write_bytes(self.block.replace(b'20', b'5'))
        warning = coverage.inspect_coverage(self.root, self.ledger)['warnings'][0]
        self.assertIn('not been revalidated', warning['message'])
        self.assertNotIn('Known old mechanic.', warning['message'])

    def test_reviewed_exact_definition_can_clear_warning(self):
        self.ledger['rules'][0]['verifiedDefinitions'] = [self.digest]
        self.assertEqual(coverage.inspect_coverage(self.root, self.ledger)['warnings'], [])

    def test_missing_source_cannot_pass(self):
        self.file.unlink()
        warning = coverage.inspect_coverage(self.root, self.ledger)['warnings'][0]
        self.assertIsNone(warning['definitionSha256'])


if __name__ == '__main__':
    unittest.main()
