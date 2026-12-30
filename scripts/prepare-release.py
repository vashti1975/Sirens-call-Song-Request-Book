"""Prepare both build-verified companions and a shared Dalamud repository feed."""
import argparse
import hashlib
import json
import re
import shutil
import xml.etree.ElementTree as ET
from pathlib import Path
from importlib.util import spec_from_file_location, module_from_spec

ROOT = Path(__file__).resolve().parents[1]
spec = spec_from_file_location('package_plugin', ROOT / 'scripts/package-plugin.py')
packager = module_from_spec(spec)
spec.loader.exec_module(packager)

def prepare_release(repository):
    if not re.fullmatch(r'[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+', repository):
        raise ValueError('Expected a GitHub owner/repository.')
    output = ROOT / 'plugin-dist'
    output.mkdir(exist_ok=True)
    project = ET.parse(ROOT / 'bridge/SongbookSync.csproj').getroot()
    version = project.findtext('.//Version')
    if not re.fullmatch(r'\d+\.\d+\.\d+', version or ''):
        raise ValueError('A stable three-part release version is required.')
    base = f'https://github.com/{repository}/releases/download/v{version}'
    entries, checksums = [], []
    for internal, folder in [('SongbookSync', 'bridge'), ('TramaticSync', 'bridge-tramatic')]:
        packages = list((ROOT / folder / 'bin').rglob(f'{internal}/latest.zip'))
        if len(packages) != 1:
            raise ValueError(f'Expected exactly one compiled SDK package for {internal}.')
        temporary = output / internal
        manifest = packager.prepare(packages[0], temporary, base, internal_name=internal, archive_name=internal+'.zip')
        if manifest['AssemblyVersion'] != version+'.0':
            raise ValueError('Both companions must use the same release version.')
        archive = output / (internal+'.zip')
        shutil.copyfile(temporary / archive.name, archive)
        checksums.append(hashlib.sha256(archive.read_bytes()).hexdigest()+'  '+archive.name)
        entries.extend(json.loads((temporary / 'pluginmaster.json').read_text(encoding='utf-8')))
    (output / 'pluginmaster.json').write_text(json.dumps(entries, indent=2)+'\n', encoding='utf-8')
    (output / 'SHA256SUMS.txt').write_text('\n'.join(checksums)+'\n', encoding='utf-8')
    feed = f'https://raw.githubusercontent.com/{repository}/main/pluginmaster.json'
    notes = f'''Siren's Call Song Request Book {version} — legacy companion maintenance.

- Recognize MidiBard2 Alpha 1.15.0.208's filename for online-library playback without a local path.
- Preserve local-file and legacy display-name matching.
- Keep playback session identity intact when a title arrives late, and detect a manual restart after pairing without announcing the song already in progress.
- The dedicated Tramatic legacy companion recognizes its exact retired connection address and uses the current Vercel address without resetting pairing or announcement settings. Generic songbook hosts remain unchanged.
- Discovery, connecting, idle heartbeats and duration imports never start playback or enable MidiBard's native requests.

Source review: upstream v1.15.0.208 and v1.15.0.208-alpha both point to 717e770c93fb8b98e6711059b61c45942f8827b1. The consumed RemoteControl status, playlist and location contracts, registered playback command group, PlaybackSession.Current and read-only playback members remain available. Standard and earlier Alpha layouts remain covered by regression tests.

Legacy feed only:
{feed}

Use just one companion on the lead bard. The private Tramatic Vercel installer and community feed are independent; this release does not update either. Existing settings and pairing keys are retained. Built and packaged with .NET 10 and pinned Dalamud API 15. Live in-game playback and announcements still require validation. Packages contain only the compiled companion, its manifest and AGPL license.
'''
    (output / 'release-notes.md').write_text(notes, encoding='utf-8')
    print(f'Prepared v{version}: two compiled companions, checksums and a shared installer feed.')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repository', required=True)
    prepare_release(parser.parse_args().repository)
