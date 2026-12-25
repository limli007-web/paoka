"""從 Overture Maps 下載台北、台中的咖啡廳，整理成 data/cafes.json。

    pip install pyarrow
    python scripts/fetch_overture.py

資料每月更新。授權：CDLA-Permissive-2.0 / Apache-2.0 / CC0，可儲存與再散布，app 內須標示來源。
新增城市：在 CITIES 加一筆，並更新 app/src/cities.ts。
"""
import io, json, math, pathlib, re, time, unicodedata, urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
import pyarrow.parquet as pq

BUCKET = 'https://overturemaps-us-west-2.s3.amazonaws.com/'
OUT = pathlib.Path(__file__).parent.parent / 'data' / 'cafes.json'
MIN_CONFIDENCE = 0.7
districts = lambda text: {int(p[:3]): p[3:] for p in text.split()}
CITIES = {  # box = 西、南、東、北；districts = 郵遞區號前三碼 → 行政區
    '台北市': {'box': (121.45, 24.95, 121.67, 25.22), 'districts': districts(
        '100中正區 103大同區 104中山區 105松山區 106大安區 108萬華區 110信義區 111士林區 112北投區 114內湖區 115南港區 116文山區')},
    '台中市': {'box': (120.45, 24.0, 121.46, 24.45), 'districts': districts(
        '400中區 401東區 402南區 403西區 404北區 406北屯區 407西屯區 408南屯區 411太平區 412大里區 413霧峰區 414烏日區 '
        '420豐原區 421后里區 422石岡區 423東勢區 424和平區 426新社區 427潭子區 428大雅區 429神岡區 432大肚區 433沙鹿區 '
        '434龍井區 435梧棲區 436清水區 437大甲區 438外埔區 439大安區')},
}
# 來源把手搖飲、速食店與超商也歸在咖啡類
NOT_CAFE = re.compile(r'清心福全|大苑子|coco都可|^coco$|50嵐|五十嵐|茶湯會|迷客夏|可不可|麻古|得正|鮮茶道|台灣第一味|喫茶小舖|'
                      r'mccaf|麥當勞|mcdonald|familymart|全家便利|7-?eleven|摩斯|mos burger|肯德基|手搖', re.I)
OTHER_PLACE = re.compile(r'新北|New Taipei|彰化|南投|苗栗|桃園|基隆')
CITY_NAME = {'台北市': re.compile(r'[台臺]北市|Taipei City'), '台中市': re.compile(r'[台臺]中市|Taichung')}
COLUMNS = ['id', 'names', 'addresses', 'bbox', 'basic_category', 'confidence', 'operating_status', 'websites', 'socials']


def fetch(url, headers={}):
    for attempt in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60).read()
        except OSError:
            if attempt == 3:
                raise
            time.sleep(1 + attempt)


def listing(prefix, delimiter=''):
    root = ET.fromstring(fetch(f'{BUCKET}?list-type=2&prefix={prefix}&delimiter={delimiter}'))
    ns = {'s': root.tag[1:].split('}')[0]}
    return ([e.text for e in root.findall('s:CommonPrefixes/s:Prefix', ns)],
            [(e.find('s:Key', ns).text, int(e.find('s:Size', ns).text)) for e in root.findall('s:Contents', ns)])


class Remote(io.RawIOBase):
    """只下載需要的區段"""
    def __init__(self, key, size): self.url, self.size, self.at = BUCKET + key, size, 0
    def readable(self): return True
    def seekable(self): return True
    def tell(self): return self.at
    def seek(self, offset, whence=0):
        self.at = [0, self.at, self.size][whence] + offset
        return self.at
    def read(self, n=-1):
        n = self.size - self.at if n < 0 else n
        if n == 0: return b''
        data = fetch(self.url, {'Range': f'bytes={self.at}-{self.at + n - 1}'})
        self.at += len(data)
        return data


def in_box(x, y): return any(w <= x <= e and s <= y <= n for w, s, e, n in (c['box'] for c in CITIES.values()))


def read_file(item):
    f = pq.ParquetFile(Remote(*item))
    names = [f.metadata.row_group(0).column(i).path_in_schema for i in range(f.metadata.num_columns)]
    rows = []
    for g in range(f.metadata.num_row_groups):
        lo = lambda k: f.metadata.row_group(g).column(names.index('bbox.' + k)).statistics.min
        hi = lambda k: f.metadata.row_group(g).column(names.index('bbox.' + k)).statistics.max
        if any(lo('xmin') <= e and hi('xmax') >= w and lo('ymin') <= n and hi('ymax') >= s for w, s, e, n in (c['box'] for c in CITIES.values())):
            rows += [r for r in f.read_row_group(g, columns=COLUMNS).to_pylist()
                     if r['basic_category'] in ('cafe', 'coffee_shop') and in_box(r['bbox']['xmin'], r['bbox']['ymin'])]
    return rows


def locate(a):
    text = f"{a.get('locality') or ''} {a.get('freeform') or ''}"
    code = int(a['postcode'][:3]) if re.match(r'\d{3}', a.get('postcode') or '') else 0
    for city, c in CITIES.items():
        if CITY_NAME[city].search(text) and not re.search('新北|New Taipei', text):
            return city, c['districts'].get(code, '')
    if OTHER_PLACE.search(text): return None
    return next(((city, c['districts'][code]) for city, c in CITIES.items() if code in c['districts']), None)


def address(a, city, district):
    street = re.sub(r'[(（].*', '', a.get('freeform') or '')
    street = re.sub(r'^\s*\d{3,6}\s*|[台臺][北中]市|(?:Taipei|Taichung) City|臺灣|台灣(?!大道)', '', street).strip(' ,，')
    named = re.match(r'\s*([\u4e00-\u9fff]{1,2}區)', street)
    if named:
        if named[1] not in CITIES[city]['districts'].values(): raise LookupError(named[1])  # 其實在別的縣市
        district, street = named[1], street[named.end():].strip(' ,，')
    if not street: return f'{city}{district}' if district else None
    return f'{city}{district}{"" if re.match("[\u4e00-\u9fff]", street) else " "}{street}'


def links(r):
    ig = site = None
    for url in (r['websites'] or []) + (r['socials'] or []):
        if 'instagram.com/' in url: ig = ig or url
        elif not re.search(r'goo\.gl|google\.|line\.me|lin\.ee|shopee|myship', url): site = site or url
    return ig, site


def key(name):
    k = re.sub(r'[\W_]', '', unicodedata.normalize('NFKC', name).lower())
    for brand, alias in (('starbucks', '星巴克|starbucks'), ('louisa', '路易莎|louisa'), ('cama', 'cama'), ('85c', '85度c|85c')):
        if re.search(alias, k): return brand
    return re.sub('咖啡館|咖啡廳|咖啡店|咖啡|coffee|cafe|café|caffè', '', k) or k


def main():
    release = listing('release/', '/')[0][-1]
    print('Overture', release)
    with ThreadPoolExecutor(8) as pool:
        rows = [r for part in pool.map(read_file, listing(f'{release}theme=places/type=place/')[1]) for r in part]
    cafes, grid = [], {}
    for r in sorted(rows, key=lambda r: (-r['confidence'], r['id'])):
        name = ((r['names'] or {}).get('primary') or '').strip()
        place = locate((r['addresses'] or [{}])[0])
        if not name or not place or r['confidence'] < MIN_CONFIDENCE or NOT_CAFE.search(name): continue
        if r['operating_status'] not in (None, 'open'): continue
        try: full_address = address((r['addresses'] or [{}])[0], *place)
        except LookupError: continue
        lat, lng = round(r['bbox']['ymin'], 6), round(r['bbox']['xmin'], 6)
        ig, site = links(r)
        k, cell = key(name), (int(lat * 1000), int(lng * 1000))
        near = [c for dy in (-1, 0, 1) for dx in (-1, 0, 1) for c in grid.get((cell[0] + dy, cell[1] + dx), [])]
        same = next((c for ck, c in near if (k == ck or (min(len(k), len(ck)) >= 3 and (k in ck or ck in k)))
                     and math.hypot((c['lat'] - lat) * 111000, (c['lng'] - lng) * 100600) < 100), None)
        if same:  # 重複的店：保留可信度高的那筆，補上缺的連結
            same['instagram'], same['website'] = same['instagram'] or ig, same['website'] or site
            continue
        cafe = {'id': r['id'], 'name': name, 'address': full_address, 'lat': lat, 'lng': lng, 'instagram': ig, 'website': site}
        cafes.append(cafe)
        grid.setdefault(cell, []).append((k, cafe))
    cafes.sort(key=lambda c: c['id'])
    if len(cafes) < 1000: raise SystemExit(f'只找到 {len(cafes)} 家，來源可能改版，沒有覆寫檔案')
    OUT.write_text('[\n' + ',\n'.join(json.dumps(c, ensure_ascii=False) for c in cafes) + '\n]\n', encoding='utf-8')
    print({city: sum((c['address'] or '').startswith(city) for c in cafes) for city in CITIES}, '寫入', OUT)


if __name__ == '__main__':
    main()
