"""Record official annual datasets and changing announcement editions. No API keys."""
import argparse
import calendar
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from hashlib import sha256
from html import unescape
import json
from pathlib import Path
import re
from time import sleep
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1] / 'web'
CONFIG = json.loads((ROOT / 'config.json').read_text())
DATA = ROOT / 'data'
NS = 'https://data.novascotia.ca/resource/75nx-yut7.json?$limit=50000'
SK = 'https://www.saskhealthauthority.ca'
INDEX = '/news-events/service-disruptions'
BC = 'https://www.interiorhealth.ca'
ARCHIVE = BC + '/media/archive'


def text(html):
    return ' '.join(unescape(re.sub('<[^>]+>', ' ', html)).split())


def digest(s):
    return sha256(s.encode()).hexdigest()


def download(url, filename, cache):
    if cache:
        return (cache / filename).read_text()
    for i in range(3):
        try:
            with urlopen(Request(url, headers={'User-Agent': 'CoolCode-ERHours/1.0 (+https://coolcode.ca/erhours/)'}), timeout=50) as response:
                return response.read().decode('utf-8-sig')
        except OSError:
            if i == 2:
                raise
            sleep(3 * (i + 1))


def annual(s):
    rows = json.loads(s)
    keys = set()
    for r in rows:
        if not re.fullmatch(r'\d{4}-\d{2}', r['year']):
            raise ValueError('Check new reporting period before combining with fiscal years')
        site = r['site'].replace('’', "'").strip()
        site = 'Roseway Hospital' if site == 'Roseway' else site
        key = (site, r['year'])
        if key in keys or not r['zone'] or not r['type'] or not site:
            raise ValueError(key)
        keys.add(key)
        if r['site'] != site:
            r['original'] = r['site']
        r['site'] = site
        for k in ('temporary', 'scheduled', 'total'):
            r[k] = float(r[k])
            if not 0 <= r[k] <= 8784:
                raise ValueError(key)
        if abs(r['temporary'] + r['scheduled'] - r['total']) > .11:
            raise ValueError(key)
    if len(rows) < 456 or len(rows) >= 50000:
        raise ValueError('Incomplete or paginated annual file')
    return sorted(rows, key=lambda r: (r['year'], r['site']))


def sha_index(html):
    entries = dict(re.findall(r'<a href="(' + INDEX + r'/[\w-]+)">\s*<span>([^<]+)</span>', html))
    page = text(html)
    edition = re.search(r'Last updated: (\w+ \d+, \d{4} - \d+:\d+ [ap]\.m\.)', page, re.I)
    count = re.search(r'Showing .*? of (\d+) Service Disruption', page)
    if not edition or (not count and not re.search(r'no (?:current |active )?service disruptions', page, re.I)) or len(entries) != (int(count[1]) if count else 0):
        raise ValueError('Incomplete Saskatchewan service listing')
    return edition[1], entries


def sha_dt(raw):
    return datetime.strptime(raw.replace('.', ''), '%B %d, %Y - %I:%M %p').isoformat(timespec='minutes')


def sha_notice(html, location, path):
    page = text(html)
    body = re.search('Emergency services are temporarily disrupted at: (.*?) Please remember to', page, re.I)
    if not body or body[1].lower().count('start date') != 1:
        raise ValueError('Review notice format at ' + path)
    stamps = re.findall(r'\w+ \d+, \d{4} - \d+:\d+ [ap]\.m\.', body[1], re.I)
    site = body[1].split(' Start date')[0]
    window = []
    if len(stamps) == 2 and 'anticipated end' in body[1].lower():
        a, b = map(sha_dt, stamps)
        if a < b:
            window = [[a, b]]
    return dict(url=SK + path, site=text(location) + ' · ' + site, start=sha_dt(stamps[0]) if stamps else None,
                windows=window, kind='Timed' if window else 'No fixed window', digest=digest(body[1]))


MONTH = {calendar.month_abbr[m].lower(): m for m in range(1, 13)}
DATES = re.compile(r'\b(' + '|'.join(MONTH) + r')[a-z]*\.?\s*(\d{1,2})\b(?:,? (20\d\d))?', re.I)
TIMES = re.compile(r'\b(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\.?', re.I)


def bc_times(line, issued):
    # Conservative. Only count unambiguous single ranges, never a guessed
    # "effective immediately", multiple days with recurring hours, or TBD.
    if not re.search('unavailable', line, re.I) or re.search(r'immediate|except|until further|daily|each day', line, re.I):
        return []
    days, times = list(DATES.finditer(line)), list(TIMES.finditer(line))
    if len(days) not in (1, 2) or len(times) != 2 or (len(days)==1 and times[0].start() < days[0].start() < times[1].start()):
        return []
    issue = date.fromisoformat(issued)
    stamps = []
    for day, time in zip([days[0], days[-1]], times):
        month = MONTH[day[1].lower()]
        year = int(day[3]) if day[3] else issue.year + (issue.month == 12 and month == 1)
        if not 1 <= int(time[1]) <= 12:
            return []
        try:
            d = datetime(year, month, int(day[2]), int(time[1]) % 12 + 12 * (time[3].lower() == 'p'), int(time[2] or 0))
        except ValueError:
            return []
        if not -7 <= (d.date() - issue).days <= 21:
            return []
        stamps.append(d)
    if not 0 < (stamps[1] - stamps[0]).total_seconds() <= 72 * 3600:
        return []
    return [[s.isoformat(timespec='minutes') for s in stamps]]


def bc_page(page):
    cards = re.findall(r'<time datetime="([\d-]{10})[^>]*>.*?stories-ih-heading">\s*<a href="(/[^"]+)">(.*?)</a>.*?stories-ih-content-para">(.*?)</div>', page, re.S)
    if not cards or len(cards) != page.count('class="stories-ih-heading"'):
        raise ValueError('Incomplete Interior Health listing')
    for issued, path, heading, description in cards:
        title, summary = text(heading), text(description)
        if not path.startswith("/media/") or issued < CONFIG['bcSince'] or not re.search('emergency', title+' '+summary, re.I):
            continue
        match = re.search(r'interruptions?(?: extended)? at (.+?)(?: emergency (?:department|services)|$)', title, re.I)
        cancel = re.search(r'(?:update[d]?[: ]+)?(.+?) emergency department (?:remains open|will reopen|reopens)', title, re.I)
        if not match and not cancel:
            continue
        site = (match or cancel)[1].strip()
        site = {'100 Mile Hospital': '100 Mile District General Hospital',
                '100 Mile Hospital District General Hospital': '100 Mile District General Hospital',
                'Lillooet Hospital and Health Centre': 'Lillooet Hospital',
                'the South Similkameen Health Centre': 'South Similkameen Health Centre'}.get(site, site)
        windows = bc_times(summary, issued)
        kind = 'Reopening' if cancel else 'Timed' if windows else 'Check release'
        yield dict(url=BC+unescape(path), site=site, issued=issued, kind=kind,
                   windows=[] if cancel else windows, digest=digest(title+' '+summary))


def append(history, record, timestamp):
    if history and all(history[-1].get(k) == v for k, v in record.items()):
        return False
    history.append(dict(record, captured=timestamp))
    return True


def save(path, data):
    new = path.with_suffix('.tmp')
    new.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False)+'\n')
    new.replace(path)


def collect(cache, pages):
    DATA.mkdir(exist_ok=True)
    path = DATA / 'archive.json'
    book = json.loads(path.read_text()) if path.exists() else {'sk': [], 'bc': [], 'ns': []}
    stamp = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    errors = {}
    status = DATA / 'status.json'
    checks = json.loads(status.read_text()) if status.exists() else {}
    for region in ('sk', 'bc', 'ns'):
        try:
            if region == 'sk':
                edition, entries = sha_index(download(SK+INDEX, 'er3', cache))

                def fetch(path):
                    return sha_notice(download(SK+path, path.split('/')[-1], cache), entries[path], path)
                with ThreadPoolExecutor(3) as pool:
                    records = list(pool.map(fetch, sorted(entries)))
                if book['sk'] and sha_dt(edition) < sha_dt(book['sk'][-1]['edition']):
                    raise ValueError('Saskatchewan listing moved backwards')
                append(book['sk'], {'edition':edition, 'records':records}, stamp)
            elif region == 'bc':
                observed = {}
                for n in range(pages):
                    html = download(ARCHIVE + (f'?page={n}' if n else ''), f'archive{n}', cache)
                    for row in bc_page(html):
                        observed.setdefault(row['url'], row)
                if not observed:
                    raise ValueError('No Interior Health emergency notices')
                old = {r['url']:r for r in book['bc']}
                for url, row in observed.items():
                    if url not in old or any(old[url].get(k) != v for k, v in row.items()):
                        book['bc'].append(dict(row, captured=stamp))
            else:
                s = download(NS, 'erdata', cache)
                rows = annual(s)
                if book['ns'] and len(rows) < len(book['ns'][-1]['records']):
                    raise ValueError('Nova Scotia data contracted')
                if not book['ns'] or rows != book['ns'][-1]['records']:
                    append(book['ns'], {'records': rows,'digest': digest(s)}, stamp)
            checks[region] = stamp
        except Exception as e:
            errors[region] = str(e)[:200]
    if not all(book.values()):
        raise ValueError(errors)
    # A missed annual source must never discard a successful short-lived SHA edition.
    if len(errors) == 3:
        raise ValueError(errors)
    if not errors:
        checks['checked_at'] = stamp
    checks['errors'] = errors
    save(path, book)
    save(status, checks)
    print(checks)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--cache', type=Path, help='Replay a directory of fetched files')
    parser.add_argument('--bc-pages', type=int, default=CONFIG['bcPages'])
    args = parser.parse_args()
    collect(args.cache, args.bc_pages)
