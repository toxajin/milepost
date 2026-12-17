"""Rebuild the two-city search index, Toronto street map and saved trip-day reports.

Run from the repository root with python3 scripts/ontario.py. No API token needed.
An optional scratch directory supplies previously downloaded source files.
See NOTICE.md for the licences. No names, units or driver details are used.
"""
from collections import defaultdict
from datetime import date, datetime, timezone
import csv
import gzip
import io
import json
from pathlib import Path
import re
import sys
import time
from urllib.parse import urlencode
from urllib.request import urlopen

TORONTO = 'https://ckan0.cf.opendata.inter.prod-toronto.ca/datastore/dump/'
FALLS = 'https://services9.arcgis.com/oMFQlUUrLd1Uh1bd/arcgis/rest/services/Niagara_Falls_Address_Points/FeatureServer/0/query?'
ARCHIVE = 'https://services.arcgis.com/S9th0jAJ7bqgIRjw/arcgis/rest/services/Traffic_Collisions_Open_Data/FeatureServer/0/query?'
OUT = Path('web/public')
cache = Path(sys.argv[1]) if len(sys.argv) == 2 else None


def download(url):
    with urlopen(url, timeout=90) as response:
        return response.read()


def source(filename, fetch):
    if cache and (cache / filename).exists():
        return (cache / filename).read_bytes()
    return fetch()


def streets(resource, columns, filename):
    raw = source(filename, lambda: download(TORONTO + resource + '?fields=' + columns))
    return csv.DictReader(io.StringIO(raw.decode('utf-8-sig')))


def niagara():
    def query(**params):
        return json.loads(download(FALLS + urlencode({'where': '1=1', 'f': 'json', **params})))
    count = query(returnCountOnly='true')['count']
    points = []
    for offset in range(0, count, 2000):
        data = query(outFields='Street_No,StreetName', orderByFields='OBJECTID',
                     resultOffset=offset, resultRecordCount=2000, returnGeometry='false')
        points.extend(row['attributes'] for row in data['features'])
        time.sleep(0.25)
    if len(points) != count:
        raise ValueError('Incomplete address response')
    return json.dumps(points).encode()


def directory():
    # Restrict suggestions to actual whole civic numbers. No suites or coordinates.
    index = defaultdict(set)
    def add(city, street, number):
        if street and re.fullmatch(r"[A-Za-z0-9 .'-]{1,80}", street) and re.fullmatch('[1-9][0-9]{0,5}', str(number)):
            index[city, street].add(int(number))
    for row in streets('0b3756af-9caf-4f0f-ac28-9c6617adede4', 'ADDRESS_NUMBER,LINEAR_NAME_FULL,ADDRESS_STATUS', 'toronto-civic.csv'):
        add('Toronto', row['LINEAR_NAME_FULL'], row['ADDRESS_NUMBER'])
    types = {'ST': 'St', 'AV': 'Ave', 'DR': 'Dr', 'RD': 'Rd', 'CR': 'Cres', 'CT': 'Crt',
             'LN': 'Lane', 'BV': 'Blvd', 'PY': 'Pkwy', 'PL': 'Pl', 'TL': 'Trl', 'CM': 'Common',
             'WY': 'Way', 'CL': 'Close', 'HL': 'Hill', 'GV': 'Grove', 'GT': 'Gate'}
    for row in json.loads(source('niagara-civic.json', niagara)):
        name, _, suffix = (row['StreetName'] or '').strip().rpartition(' ')
        if name:
            add('Niagara Falls', name.title() + ' ' + types.get(suffix, suffix.title()), row['Street_No'])
    assert 4310 in index['Niagara Falls', 'Queen St'] and 100 in index['Toronto', 'Queen St W']
    rows = [[city, street, ' '.join(map(str, sorted(values)))]
            for (city, street), values in sorted(index.items(), key=lambda item: (item[0][1], item[0][0]))]
    for city in ['Niagara Falls', 'Toronto']:
        print(city, sum(len(numbers) for (c, _), numbers in index.items() if c == city))
    payload = json.dumps(rows, separators=(',', ':')).encode()
    (OUT / 'ontario-streets.json.gz').write_bytes(gzip.compress(payload, mtime=0))
    print('Street groups', len(rows))


def reports():
    fields = 'OCC_DATE,OCC_HOUR,NEIGHBOURHOOD_158,LONG_WGS84,LAT_WGS84'
    query = urlencode(dict(where="OCC_DATE >= DATE '2026-09-15' AND OCC_DATE < DATE '2026-09-16'",
                           outFields=fields, returnGeometry='false', resultRecordCount=500, f='json'))
    def read():
        data = json.loads(download(ARCHIVE + query))
        assert not data.get('exceededTransferLimit')
        return json.dumps(data['features']).encode()
    rows = [f['attributes'] for f in json.loads(source('tps-15.json', read))]
    assert len(rows) > 0 and all(set(r) == set(fields.split(',')) for r in rows)
    assert all(datetime.fromtimestamp(r['OCC_DATE']/1000, timezone.utc).date() == date(2026, 9, 15) for r in rows)
    Path('web/lib/traffic-snapshot.json').write_text(json.dumps(rows, separators=(',', ':')) + '\n')
    print('Toronto trip day', len(rows))


def map_svg():
    # Equirectangular projection centred on Toronto. Match web/lib/traffic.ts.
    def project(pair):
        lon, lat = pair[:2]
        return round(250 + (lon + 79.38) * 804, 1), round(200 - (lat - 43.72) * 1112, 1)
    def path(points):
        return 'M' + ' '.join(f'{x:g},{y:g}' for x, y in points)
    styles = {'River': ('#aad6e2', 1.2), 'Major Shoreline': ('#89bdcd', 1),
              'Minor Arterial': ('#d6e0e8', .7), 'Major Arterial': ('#fff', 1.45),
              'Expressway': ('#b4c3d2', 2.15)}
    groups = defaultdict(list)
    for row in streets('ad296ebf-fca6-4e67-b3ce-48040a20e6cd', 'FEATURE_CODE_DESC,LINEAR_NAME_FULL,geometry', 'streets.csv'):
        kind = row['FEATURE_CODE_DESC']
        if kind not in styles or not row['geometry']:
            continue
        geom = json.loads(row['geometry'])
        if geom['type'] != 'LineString':
            continue
        points = list(map(project, geom['coordinates']))
        simple = [points[0]]
        for x, y in points[1:-1]:
            if (x-simple[-1][0])**2 + (y-simple[-1][1])**2 >= 1.2:
                simple.append((x, y))
        groups[kind].append(path([*simple, points[-1]]))
    # Simplified mainland water edge for the backdrop. Street and shoreline
    # layers above come directly from the city's Centreline geometry.
    coast = [(-79.7,43.54),(-79.55,43.58),(-79.52,43.59),(-79.505,43.596),
             (-79.49,43.58),(-79.48,43.62),(-79.47,43.634),(-79.45,43.637),
             (-79.425,43.631),(-79.40,43.632),(-79.38,43.638),(-79.36,43.643),
             (-79.35,43.632),(-79.32,43.638),(-79.313,43.657),(-79.28,43.67),
             (-79.245,43.688),(-79.20,43.705),(-79.15,43.747),(-79.12,43.76),(-79.05,43.826)]
    svg = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 400">',
           '<title>Toronto Centreline · City of Toronto Open Data</title>',
           '<rect width="500" height="400" fill="#e7eff1"/>',
           '<path fill="#c4e1eb" d="' + path(map(project, coast)) + 'L520,410 -20,410Z"/>']
    for road, (color, weight) in styles.items():
        svg.append(f'<path fill="none" stroke="{color}" stroke-width="{weight}" stroke-linecap="round" d="' + ''.join(groups[road]) + '"/>')
    (OUT / 'toronto.svg').write_text('\n'.join(svg) + '\n</svg>\n')


if __name__ == '__main__':
    directory()
    map_svg()
    reports()
