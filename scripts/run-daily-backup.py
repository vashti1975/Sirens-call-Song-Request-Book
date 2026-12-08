"""Run an authorized backup on a Site; reads the existing service token via hidden stdin.
Usage: python scripts/run-daily-backup.py https://your-existing-site.chatgpt.site
"""
import getpass
import json
import sys
import urllib.error
import urllib.parse
import urllib.request


def run(origin, token):
    url = urllib.parse.urlsplit(origin)
    if url.scheme != 'https' or url.username or url.password or url.query or url.fragment or url.path not in ('', '/'):
        raise ValueError('Use the exact HTTPS Site origin from get_site.')
    if not url.hostname or not url.hostname.endswith('.chatgpt.site'):
        raise ValueError('Backup service credentials may only be sent to their Site.')
    request = urllib.request.Request(origin.rstrip('/') + '/api/backups', data=b'', method='POST', headers={
        'OAI-Sites-Authorization': 'Bearer ' + token,
        'X-Songbook-Backup-Key': token,
    })
    # Never forward credentials across a redirect, even to another Site.
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args, **kwargs):
            return None
    with urllib.request.build_opener(NoRedirect).open(request, timeout=45) as response:
        value = json.load(response)
    if not value.get('ok') or not value.get('backup', {}).get('sha256'):
        raise ValueError('The Site did not confirm a verified backup.')
    return value['backup']


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    token = getpass.getpass('Existing Site service token (hidden): ')
    try:
        result = run(sys.argv[1], token)
        print(json.dumps({'ok': True, 'backup': result}))
    except urllib.error.HTTPError as error:
        raise SystemExit('Backup failed with HTTP ' + str(error.code) + '. Existing backups were retained.')
    except Exception:
        raise SystemExit('Backup could not be verified. Existing backups were retained.')
