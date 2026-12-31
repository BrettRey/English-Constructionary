"""Extract section backlinks from the public English in Detail chapter HTML."""
import argparse
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'data/connections/book.json'


class Chapter(HTMLParser):
    def __init__(self, filename):
        super().__init__()
        self.filename = filename
        self.base = 'https://brettreynolds.ca/english-in-detail/' + filename
        self.heading = self.title = self.anchor = self.text = ''
        self.records = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if (tag == 'title' and not self.title) or re.fullmatch('h[1-6]', tag) and attrs.get('id'):
            self.heading = tag
            self.text = ''
            if tag != 'title':
                self.anchor = attrs['id']
        if tag != 'a' or not attrs.get('href'):
            return
        url = urlsplit(urljoin(self.base, attrs['href']))
        if url.hostname != 'brettreynolds.ca':
            return
        m = re.fullmatch(r'/constructionary/(?:(?:linguist|teacher|child)/)?([a-z0-9-]+-\d{3})/?', url.path)
        if m:
            if not self.title or not self.anchor:
                raise ValueError(f'Citation outside a numbered section in {self.filename}')
            self.records.append(dict(id=m[1], chapter=self.title, section=self.section,
                                     target=self.filename + '#' + self.anchor))

    def handle_data(self, data):
        if self.heading:
            self.text += data

    def handle_endtag(self, tag):
        if tag == self.heading:
            text = ' '.join(self.text.split())
            if tag == 'title':
                self.title = text.split(' — ')[0]
            else:
                self.section = text
            self.heading = ''


def extract(website):
    records = {}
    for file in sorted((website / 'english-in-detail').glob('*.html')):
        chapter = Chapter(file.name)
        chapter.feed(file.read_text(encoding='utf-8'))
        for row in chapter.records:
            records[row['target'], row['id']] = row
    if not records:
        raise ValueError('No book links found')
    return list(records.values())


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('website', type=Path)
    p.add_argument('--write', action='store_true')
    args = p.parse_args()
    rows = extract(args.website)
    for row in rows:
        if not (ROOT / 'data/constructions' / (row['id'] + '.yaml')).is_file():
            raise ValueError(row)
    if args.write:
        OUTPUT.write_text(json.dumps(rows, indent=2, ensure_ascii=False) + '\n')
    elif rows != json.loads(OUTPUT.read_text()):
        raise SystemExit('Book links need refreshing. Inspect the changes with --write.')
    print(len(rows), 'section links for', len({r['id'] for r in rows}), 'constructions')
