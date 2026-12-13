"""Check reviewed PoB definitions without executing or changing upstream files."""
import hashlib
import json
from pathlib import Path
import re


def definition_bytes(raw, skill_id):
    pattern = rb'^skills\["' + re.escape(skill_id.encode('ascii')) + rb'"\] = \{\r?\n.*?^\}'
    match = re.search(pattern, raw, re.MULTILINE | re.DOTALL)
    return match.group() if match else b''


def inspect_coverage(pob, ledger=None):
    if ledger is None:
        ledger = json.loads(Path(__file__).with_name('patch-coverage.json').read_text(encoding='utf-8'))
    warnings = []
    for rule in ledger['rules']:
        source = Path(pob) / rule['file']
        block = definition_bytes(source.read_bytes(), rule['skillId']) if source.is_file() else b''
        digest = hashlib.sha256(block).hexdigest() if block else None
        if digest in rule.get('verifiedDefinitions', []):
            continue
        reason = (rule['knownMismatch'] if digest in rule.get('mismatchedDefinitions', []) else
                  'This installed definition has not been revalidated against the 1.0 change.')
        warnings.append({'name': rule['name'], 'skillId': rule['skillId'],
                         'patch': ledger['patch'], 'definitionSha256': digest,
                         'source': rule['file'], 'url': rule['url'],
                         'message': rule['name'] + ': ' + reason +
                         ' Treat its PoB result as informational; current-patch rankings require revalidation.'})
    return {'patch': ledger['patch'], 'reviewedAt': ledger['reviewedAt'], 'warnings': warnings}
