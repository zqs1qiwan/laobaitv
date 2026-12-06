"""Sync shared internet channels and derive regional multicast playlists from main.m3u."""

import argparse
import ipaddress
from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[1]
CARRIERS = ('chinatelecom', 'chinaunicom', 'chinamobile')
START = '######互联网直播频道######'
END = '######互联网直播频道end######'
GATEWAY_URL = re.compile(
    r'https?://[^/]+/(?P<protocol>udp|rtp)/@?(?P<group>[\d.]+):(?P<port>\d+)(?:\?[^\s]*)?'
)
NATIVE_URL = re.compile(r'(?:udp|rtp)://@?(?P<group>[\d.]+):(?P<port>\d+)')


def block_bounds(lines):
    starts = [i for i, line in enumerate(lines) if line.rstrip('\r\n') == START]
    ends = [i for i, line in enumerate(lines) if line.rstrip('\r\n') == END]
    if not starts and not ends:
        return None
    if len(starts) != 1 or len(ends) != 1 or starts[0] >= ends[0]:
        raise ValueError('expected one ordered pair of internet channel markers')
    return starts[0], ends[0]


def sync_stream(text, stream):
    lines = text.splitlines(keepends=True)
    bounds = block_bounds(lines)
    if bounds is None:
        prefix = text.rstrip('\r\n')
        return f'{prefix}\n\n{START}\n{stream}{END}\n'
    start, end = bounds
    return ''.join(lines[:start + 1]) + stream + ''.join(lines[end:])


def valid_multicast(match):
    return (
        match is not None
        and ipaddress.IPv4Address(match['group']).is_multicast
        and 1 <= int(match['port']) <= 65535
    )


def create_multicast(text):
    lines = text.splitlines(keepends=True)
    start, end = block_bounds(lines) or (-1, -1)
    has_multicast = False
    for i, line in enumerate(lines):
        if start <= i <= end:
            continue
        address = line.rstrip('\r\n')
        url = address.lstrip('#')
        comment = address[:len(address) - len(url)]
        gateway = GATEWAY_URL.fullmatch(url)
        if valid_multicast(gateway):
            # Parameters such as FCC are for the gateway. A direct stream uses the group and port.
            newline = line[len(address):]
            lines[i] = f'{comment}{gateway["protocol"]}://{gateway["group"]}:{gateway["port"]}{newline}'
            if not comment:
                has_multicast = True
        elif valid_multicast(NATIVE_URL.fullmatch(address)):
            has_multicast = True
        elif address.startswith('EXTINF:'):
            lines[i] = '#' + line
    return ''.join(lines) if has_multicast else None


def regional_playlists(root, carriers, filename):
    for carrier in carriers:
        yield from (root / carrier).glob(f'*/{filename}')
        yield from (root / carrier).glob(f'*/*/{filename}')


def sync(root):
    stream = (root / 'stream/stream').read_bytes().decode('utf-8').rstrip('\r\n') + '\n'
    stream_lines = stream.splitlines()
    if not any(line.startswith('#EXTINF:') for line in stream_lines) or any(
        line.startswith(('#EXTM3U', START, END)) for line in stream_lines
    ):
        raise ValueError('stream/stream must contain channel entries without a playlist header or markers')

    for target in regional_playlists(root, CARRIERS, 'main-multicast.m3u'):
        if not target.with_name('main.m3u').is_file():
            raise ValueError(f'{target.relative_to(root)}: missing main.m3u source')

    updates = {}
    for path in sorted(regional_playlists(root, (*CARRIERS, 'test', 'allinone'), 'main.m3u')):
        try:
            original = path.read_bytes().decode('utf-8')
            updated = sync_stream(original, stream)
            if updated != original:
                updates[path] = updated

            if path.relative_to(root).parts[0] in CARRIERS:
                target = path.with_name('main-multicast.m3u')
                multicast = create_multicast(updated)
                current = target.read_bytes() if target.exists() else None
                if multicast is None and current is not None:
                    raise ValueError('remove the generated list explicitly when retiring the last multicast channel')
                if multicast is not None and multicast.encode('utf-8') != current:
                    updates[target] = multicast
        except ValueError as error:
            raise ValueError(f'{path.relative_to(root)}: {error}') from error

    for path in sorted(regional_playlists(root, ('test', 'allinone'), 'main-multicast.m3u')):
        original = path.read_bytes().decode('utf-8')
        updated = sync_stream(original, stream)
        if updated != original:
            updates[path] = updated

    # Validate all inputs before writing any file. The workflow commits the updates together.
    for path, text in updates.items():
        path.write_bytes(text.encode('utf-8'))
        print(path.relative_to(root).as_posix())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    try:
        sync(ROOT)
    except (OSError, ValueError) as error:
        parser.exit(1, f'{error}\n')
