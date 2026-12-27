"""Prepare both build-verified companions and a shared Dalamud repository feed."""
import argparse
import hashlib
import json
import re
import shutil
from zipfile import ZipFile
import xml.etree.ElementTree as ET
from pathlib import Path
from importlib.util import spec_from_file_location, module_from_spec

ROOT = Path(__file__).resolve().parents[1]
spec = spec_from_file_location('package_plugin', ROOT / 'scripts/package-plugin.py')
packager = module_from_spec(spec)
spec.loader.exec_module(packager)

COMMUNITY_DESCRIPTION = ("Community Songbook companion for standard MidiBard 2. Syncs song status, durations, played requests and optional /s announcements. Install only on the lead bard; pair to your own hosted songbook. Playback is read-only.")

def validate_installer_feeds(entries, output, base, version, checksums):
    """Validate actual ZIPs and their feed data before any release publication."""
    expected = {"SongbookSync", "TramaticSync"}
    if len(entries) != 2 or {entry.get("InternalName") for entry in entries} != expected:
        raise ValueError("Expected exactly one installer entry for each supported companion.")
    if len(checksums) != 2:
        raise ValueError("Expected two installer checksums.")
    community = []
    for entry in entries:
        internal = entry["InternalName"]
        archive_name = internal + ".zip"
        url = base + "/" + archive_name
        if entry.get("DownloadLinkInstall") != url or entry.get("DownloadLinkUpdate") != url:
            raise ValueError("Installer URL does not match its versioned release package.")
        if entry.get("AssemblyVersion") != version + ".0" or entry.get("IsHide") is not False or entry.get("IsTestingExclusive") is not False:
            raise ValueError("Installer entry is not the expected stable version.")
        archive_path = output / archive_name
        digest = hashlib.sha256(archive_path.read_bytes()).hexdigest()
        if digest + "  " + archive_name not in checksums:
            raise ValueError("Installer ZIP checksum mismatch.")
        with ZipFile(archive_path) as archive:
            if sorted(archive.namelist()) != sorted([internal + ".dll", internal + ".json", "LICENSE"]) or archive.testzip() is not None:
                raise ValueError("Installer must contain exactly the compiled DLL, manifest and license.")
            manifest = json.loads(archive.read(internal + ".json"))
        if any(entry.get(field) != manifest.get(field) for field in ("Name", "InternalName", "AssemblyVersion", "DalamudApiLevel")):
            raise ValueError("Installer entry does not match its ZIP manifest.")
        if internal == "SongbookSync":
            community.append(dict(entry, Description=COMMUNITY_DESCRIPTION))
    return community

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
    community = validate_installer_feeds(entries, output, base, version, checksums)
    (output / 'community-pluginmaster.json').write_text(json.dumps(community, indent=2)+'\n', encoding='utf-8')
    (output / 'pluginmaster.json').write_text(json.dumps(entries, indent=2)+'\n', encoding='utf-8')
    (output / 'SHA256SUMS.txt').write_text('\n'.join(checksums)+'\n', encoding='utf-8')
    feed = f'https://raw.githubusercontent.com/{repository}/main/community-pluginmaster.json'
    combined_feed = f'https://raw.githubusercontent.com/{repository}/main/pluginmaster.json'
    notes = f'''Siren's call Song Request Book {version}: Community lead-bard selection and reliable pairing.

The paired Companion now reports a private current FFXIV location regardless of playback or MidiBard API settings. The owner reviews it before publishing a performance. The community companion now requires an explicitly paired character and home world. Other clients stay dormant even when Dalamud enables the plugin. The private Tramatic variant retains its existing behavior.

Supports MidiBard2 Alpha 1.15.0.176 (tag v1.15.0.176-alpha, source commit 2601730974804fb1e643a88d3b59fcdb8ee95e1d). Alpha now owns playback in PlaybackSession.Current, reached through the active root command's registered playback command group. Discovery never executes a playback command or scans inactive plugin assemblies. Earlier Alpha instance playback and standard MidiBard 2 remain supported. Existing pairing keys, matches and announcement preferences remain valid. The songbook also handles the Alpha API's solo/ensemble load result and explains when a band ready check is pending. Listener requests stay queued for the owner; connecting, importing lengths and polling do not start music.

Add this URL in /xlsettings > Experimental > Custom Plugin Repositories:
{feed}

Community testers should use the community-only feed above. Existing Tramatic installations use their existing repository, including the combined feed if applicable: {combined_feed}. Do not add both feeds.

Then open /xlplugins and install ONE companion on the lead bard:
- Siren's call Song Request Book (SongbookSync): configurable hosted songbook; /songbooksync HTTPS_URL TOKEN.
- Siren's call Song Request Book (TramaticSync): compatible with the existing Tramatic installation and saved key; /tramaticsync status.

Existing Tramatic installations keep their saved pairing key and settings. Community users upgrading from an earlier version paste the owner pairing command once on the intended lead; use a replacement key when switching leads or recovering an owner account. Enable your chosen MidiBard plugin, update one songbook companion on the lead bard, then start a new song. Check /tramaticsync status (or /songbooksync status) for the detected playback source. The community lead selection is required on upgrade; regular restarts do not require a new pairing command. A later generation-bound community website upgrade or owner-key recovery requires a new pairing command; that is not part of the plugin installation.

Built against Dalamud API 15 with .NET 10. Tests cover the current Alpha session layout and earlier Alpha instance layout, unloaded playback, standard static playback, filenames and position, starts and song changes, pause/resume, plugin reloads, announcement identity and installer packaging. The website API tests cover the current wire contract, manual playback, ensemble results, song lengths, request isolation and duplicate announcement protection. Live FFXIV playback and chat delivery still require an in-game check.

Packages contain only the compiled companion, its matching manifest and AGPL-3.0 license; no songs, private artwork, connection keys, MidiBard DLLs or game libraries.
'''
    (output / 'release-notes.md').write_text(notes, encoding='utf-8')
    print(f'Prepared v{version}: two compiled companions, checksums and a shared installer feed.')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repository', required=True)
    prepare_release(parser.parse_args().repository)
