"""Loopback-only V1 preview; reuses task-05 identity and active-members checks."""
import base64
import importlib.util
import json
import os
import secrets
import sqlite3
import struct
import zlib
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from http.cookies import SimpleCookie
from urllib.parse import urlsplit, parse_qs

ROOT = Path(__file__).resolve().parent
BASE = ROOT.parent / 'task-05-data-access'
spec = importlib.util.spec_from_file_location('access05', BASE / 'service.py')
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
DB = ROOT / 'private' / 'v11.sqlite'
PORT = int(os.environ.get("CHRISTMAS_PREVIEW_PORT", "8750"))


def connect():
    db = sqlite3.connect(DB, timeout=5)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys=ON')
    return db


def initialize():
    DB.parent.mkdir(exist_ok=True)
    with connect() as db:
        # V1 links admit multiple people. The original task-05 DB stays untouched.
        db.executescript((BASE / 'schema.sql').read_text().replace('invite TEXT UNIQUE,', 'invite TEXT,'))
        db.executescript('''
        CREATE TABLE IF NOT EXISTS v1_items(
          id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms,
          author TEXT NOT NULL, kind TEXT NOT NULL, style TEXT NOT NULL,
          x REAL NOT NULL, y REAL NOT NULL, name TEXT NOT NULL, message TEXT NOT NULL,
          image TEXT, request_key TEXT NOT NULL, UNIQUE(room,author,request_key),
          FOREIGN KEY(room,author) REFERENCES members(room,id));
        CREATE TABLE IF NOT EXISTS v1_images(
          id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms, author TEXT NOT NULL,
          purpose TEXT NOT NULL, content BLOB NOT NULL,
          FOREIGN KEY(room,author) REFERENCES members(room,id));
        CREATE TABLE IF NOT EXISTS v1_gifts(
          id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms, sender TEXT NOT NULL,
          name TEXT NOT NULL, wrap TEXT NOT NULL, message TEXT NOT NULL, image TEXT,
          opened INTEGER NOT NULL DEFAULT 0, request_key TEXT NOT NULL,
          UNIQUE(room,sender,request_key), FOREIGN KEY(room,sender) REFERENCES members(room,id));
        ''')
        if 'anchor' not in {row['name'] for row in db.execute('PRAGMA table_info(v1_items)')}:
            db.execute('ALTER TABLE v1_items ADD COLUMN anchor TEXT')


def reject(code='invalid'):
    raise base.Rejected(code)


def string(a, k, limit=160, empty=False):
    v = a.get(k)
    if not isinstance(v, str) or len(v) > limit or (not empty and not v.strip()):
        reject()
    return v.strip()


def position(a, k):
    v = a.get(k)
    if type(v) not in (float, int) or not 0 <= v <= 1:
        reject()
    return v


def anchor_id(a):
    value = a.get('anchor')
    if value is not None and (not isinstance(value, str) or len(value) > 80 or not value.startswith('branch-v1-') or not all(c.isalnum() or c in '-.' for c in value)):
        reject()
    return value


def png(data):
    # Browser decodes JPEG/PNG/WebP and re-encodes PNG. Server retains only pixel chunks.
    raw = base64.b64decode(data, validate=True)
    if len(raw) > 4 * 1024 * 1024 or raw[:8] != b'\x89PNG\r\n\x1a\n':
        reject()
    out, ids, header, end, i = raw[:8], b'', None, False, 8
    while i + 12 <= len(raw):
        n = struct.unpack('>I', raw[i:i+4])[0]
        typ, chunk = raw[i+4:i+8], raw[i+8:i+8+n]
        if i + n + 12 > len(raw) or zlib.crc32(typ + chunk) & 0xffffffff != struct.unpack('>I', raw[i+8+n:i+12+n])[0]:
            reject()
        if typ == b'IHDR':
            if header or i != 8 or n != 13:
                reject()
            header = struct.unpack('>IIBBBBB', chunk)
            w, h, depth, color, compression, filt, interlace = header
            if not (0 < w <= 1600 and 0 < h <= 1600 and depth == 8 and color in (2, 6) and compression == filt == interlace == 0):
                reject()
        if typ == b'IDAT':
            ids += chunk
        if typ in (b'IHDR', b'IDAT', b'IEND'):
            out += raw[i:i+n+12]
        i += n + 12
        if typ == b'IEND':
            end = n == 0
            break
    if not header or not end or i != len(raw):
        reject()
    expected = h * (1 + w * (4 if color == 6 else 3))
    dec = zlib.decompressobj()
    pixels = dec.decompress(ids, expected + 1)
    if len(pixels) != expected or not dec.eof or dec.unused_data:
        reject()
    return out


def image_ref(db, a, member, purpose):
    iid = a.get('image')
    if iid is None:
        return None
    if not isinstance(iid, str) or not db.execute('SELECT 1 FROM v1_images WHERE id=? AND room=? AND author=? AND purpose=?', (iid, a['room'], member['id'], purpose)).fetchone():
        reject('forbidden')
    return iid


def dispatch(db, a, token):
    op = string(a, 'op')
    session = db.execute('SELECT id FROM sessions WHERE token_hash=?', (base.digest(token),)).fetchone()
    if not session:
        reject('denied')
    sid = session['id']
    if op == 'bootstrap':
        room = db.execute('SELECT room FROM members WHERE session=? AND invite IS NULL', (sid,)).fetchone()
        if room:
            return {'room': room['room']}
        return base.dispatch(db, {'op': 'room.create', 'session': token, 'title': '我的圣诞树'})
    if op == 'invite.accept':
        inv = db.execute('SELECT id,room FROM invites WHERE token_hash=? AND revoked=0', (base.digest(string(a, 'token')),)).fetchone()
        if not inv:
            reject('denied')
        owner = db.execute('SELECT id FROM members WHERE room=? AND session=? AND invite IS NULL', (inv['room'], sid)).fetchone()
        if not owner:
            db.execute('INSERT INTO members(id,room,session,invite) VALUES(?,?,?,?) ON CONFLICT(room,session) DO UPDATE SET invite=excluded.invite', (base.new_id(), inv['room'], sid, inv['id']))
        return {'room': inv['room']}
    room = string(a, 'room')
    member = base.active_member(db, room, sid)
    if not member:
        reject('denied')
    owner = member['role'] == 'owner'
    author = member['id']
    if op == 'room.read':
        return {'id': room, 'role': member['role'], 'member': author,
                'items': base.rows(db, 'SELECT * FROM v1_items WHERE room=? ORDER BY rowid', room),
                'gifts': base.rows(db, 'SELECT id,name,wrap,opened FROM v1_gifts WHERE room=? ORDER BY rowid', room),
                'invites': base.rows(db, 'SELECT id FROM invites WHERE room=? AND revoked=0', room) if owner else []}
    if op in ('invite.create', 'invite.revoke'):
        if not owner:
            reject('forbidden')
        if op == 'invite.revoke':
            db.execute('UPDATE invites SET revoked=1 WHERE room=?', (room,))
            return {}
        db.execute('UPDATE invites SET revoked=1 WHERE room=?', (room,))
        return base.room_action(db, 'invite.create', {'room': room, 'role': 'visitor'}, member)
    if op == 'image.add':
        purpose = string(a, 'purpose')
        if purpose != 'gift':
            reject()
        data = png(string(a, 'content', 6 * 1024 * 1024))
        iid = base.new_id()
        db.execute('INSERT INTO v1_images VALUES(?,?,?,?,?)', (iid, room, author, purpose, data))
        return {'id': iid}
    if op == 'item.add':
        key = string(a, 'key')
        prior = db.execute('SELECT id FROM v1_items WHERE room=? AND author=? AND request_key=?', (room, author, key)).fetchone()
        if prior:
            return dict(prior)
        kind, style = string(a, 'kind'), string(a, 'style')
        if kind != 'card' or style != 'card' or a.get('image') is not None:
            reject()
        iid = None
        message = string(a, 'message', 2000)
        item = base.new_id()
        db.execute('INSERT INTO v1_items(id,room,author,kind,style,x,y,name,message,image,request_key,anchor) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', (item, room, author, kind, style, position(a, 'x'), position(a, 'y'), string(a, 'name', 60), message, iid, key, anchor_id(a)))
        return {'id': item}
    if op == 'item.move':
        reject('forbidden')
    if op == 'item.remove':
        if not owner:
            reject('forbidden')
        item = db.execute('SELECT kind FROM v1_items WHERE room=? AND id=?', (room, string(a, 'id'))).fetchone()
        if not item or item['kind'] != 'card':
            reject('forbidden')
        db.execute('DELETE FROM v1_items WHERE room=? AND id=?', (room, a['id']))
        return {}
    if op == 'gift.send':
        key = string(a, 'key')
        prior = db.execute('SELECT id FROM v1_gifts WHERE room=? AND sender=? AND request_key=?', (room, author, key)).fetchone()
        if prior:
            return dict(prior)
        wrap = string(a, 'wrap')
        if wrap not in ('red', 'gold', 'snow'):
            reject()
        message = string(a, 'message', 2000, empty=True)
        iid = image_ref(db, a, member, 'gift')
        if bool(message) == bool(iid):
            reject()
        gid = base.new_id()
        db.execute('INSERT INTO v1_gifts VALUES(?,?,?,?,?,?,?,0,?)', (gid, room, author, string(a, 'name', 60), wrap, message, iid, key))
        return {'id': gid}
    if op == 'gift.open':
        if not owner:
            reject('forbidden')
        gift = db.execute('SELECT id,name,message,image FROM v1_gifts WHERE room=? AND id=?', (room, string(a, 'id'))).fetchone()
        if not gift:
            reject('unavailable')
        db.execute('UPDATE v1_gifts SET opened=1 WHERE id=?', (gift['id'],))
        return dict(gift)
    reject()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / 'site'), **kwargs)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        super().end_headers()

    def token(self):
        c = SimpleCookie()
        c.load(self.headers.get('Cookie', ''))
        return c['v32session'].value if 'v32session' in c else ''

    def valid_host(self):
        return self.headers.get('Host') in (f'127.0.0.1:{PORT}', f'localhost:{PORT}')

    def json(self, status, obj, cookie=None):
        data = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        if cookie:
            self.send_header('Set-Cookie', f'v32session={cookie}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000')
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        if not self.valid_host() or self.headers.get('Origin') != f"http://{self.headers.get('Host')}" or self.path != '/api' or self.headers.get('Content-Type') != 'application/json':
            return self.json(403, {'error': 'denied'})
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 6 * 1024 * 1024:
                reject()
            a = json.loads(self.rfile.read(size))
            if not isinstance(a, dict):
                reject()
            with connect() as db:
                db.execute('BEGIN IMMEDIATE')
                token, cookie = self.token(), None
                if a.get('op') == 'session':
                    if not db.execute('SELECT 1 FROM sessions WHERE token_hash=?', (base.digest(token),)).fetchone():
                        token = base.dispatch(db, {'op': 'session.create'})['session']
                        cookie = token
                    result = {}
                else:
                    result = dispatch(db, a, token)
            self.json(200, result, cookie)
        except base.Rejected as e:
            self.json(403 if str(e) in ('denied', 'forbidden', 'unavailable') else 400, {'error': str(e)})
        except (ValueError, TypeError, KeyError, zlib.error, struct.error):
            self.json(400, {'error': 'invalid'})
        except sqlite3.Error:
            self.json(503, {'error': 'storage_busy'})

    def do_GET(self):
        if not self.valid_host():
            return self.json(403, {'error': 'denied'})
        url = urlsplit(self.path)
        if url.path == '/image':
            try:
                q = parse_qs(url.query)
                room, iid = q['room'][0], q['id'][0]
                with connect() as db:
                    session = db.execute('SELECT id FROM sessions WHERE token_hash=?', (base.digest(self.token()),)).fetchone()
                    member = base.active_member(db, room, session['id']) if session else None
                    if not member:
                        reject('denied')
                    image = db.execute('SELECT * FROM v1_images WHERE room=? AND id=?', (room, iid)).fetchone()
                    if not image:
                        reject('unavailable')
                    if image['purpose'] == 'gift':
                        if member['role'] != 'owner' or not db.execute('SELECT 1 FROM v1_gifts WHERE room=? AND image=? AND opened=1', (room, iid)).fetchone():
                            reject('forbidden')
                    elif not db.execute('SELECT 1 FROM v1_items WHERE room=? AND image=?', (room, iid)).fetchone():
                        reject('unavailable')
                    data = image['content']
                self.send_response(200)
                self.send_header('Content-Type', 'image/png')
                self.send_header('Content-Length', str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            except (base.Rejected, KeyError):
                self.json(403, {'error': 'denied'})
            return
        # Only serve public site files; shared read-only assets use explicit directories.
        super().do_GET()

    def translate_path(self, path):
        name = urlsplit(path).path
        if name in ('/assets/room-v32.glb','/assets/web-contract-v32.json','/assets/room-v32-lite.glb','/assets/room-v32-lite-tuned.glb','/assets/night-exterior-local-only.glb'):
            return str(ROOT / 'site' / 'assets' / name.rsplit('/', 1)[1])
        for prefix in ('/assets/', '/vendor/'):
            if name.startswith(prefix):
                root = ROOT.parent / 'mobile-preview-preflight-v21' / 'site' / prefix.strip('/')
                target = (root / name[len(prefix):]).resolve()
                if target.is_relative_to(root.resolve()):
                    return str(target)
                return str(ROOT / 'site' / '__missing__')
        return super().translate_path(path)

    def list_directory(self, path):
        self.send_error(404)


if __name__ == '__main__':
    initialize()
    print(f'V1 preview http://127.0.0.1:{PORT}/', flush=True)
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()

