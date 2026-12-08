"""Local JSON Lines service. Run with --db in a private directory outside dist/."""
import argparse
import base64
import binascii
import hashlib
import json
import os
from pathlib import Path
import secrets
import sqlite3
import sys


MAX_MEDIA = 1024 * 1024
MAX_LINE = 1500000
MIME_TYPES = {"image/jpeg", "image/png", "video/mp4"}
FIELDS = {
    "session.create": (), "room.create": ("title",), "room.read": ("room",),
    "invite.create": ("room", "role"), "invite.accept": ("token",),
    "invite.revoke": ("room", "invite"), "decoration.add": ("room", "ornament", "anchor"),
    "blessing.add": ("room", "message"), "gift.send": ("room", "recipient", "key", "message"),
    "media.add": ("room", "label", "mime", "content"), "media.get": ("room", "media"),
    "media.share": ("room", "media", "shared"),
}


class Rejected(Exception):
    """A stable public error code."""


def digest(value):
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def new_id():
    return secrets.token_hex(16)


def rows(db, sql, *params):
    return [dict(row) for row in db.execute(sql, params)]


def active_member(db, room, session):
    return db.execute(
        "SELECT id, role FROM active_members WHERE room=? AND session=?", (room, session)
    ).fetchone()


def accept(db, token, session):
    invite = db.execute(
        "SELECT id, room FROM invites WHERE token_hash=? AND revoked=0", (digest(token),)
    ).fetchone()
    if not invite:
        raise Rejected("denied")
    room, iid = invite["room"], invite["id"]
    claimed = db.execute("SELECT id, session FROM members WHERE invite=?", (iid,)).fetchone()
    if claimed:
        if claimed["session"] != session:
            raise Rejected("denied")
        return {"room": room, "member": claimed["id"]}
    if active_member(db, room, session):
        raise Rejected("already_member")
    # Fresh invitation after revocation keeps this person's room-scoped member ID.
    db.execute(
        """INSERT INTO members(id,room,session,invite) VALUES(?,?,?,?)
           ON CONFLICT(room,session) DO UPDATE SET invite=excluded.invite""",
        (new_id(), room, session, iid),
    )
    return {"room": room, "member": active_member(db, room, session)["id"]}


def snapshot(db, room, member):
    personal = member["id"]
    return {
        "id": room, "title": db.execute("SELECT title FROM rooms WHERE id=?", (room,)).fetchone()[0],
        "member": personal, "role": member["role"],
        "members": rows(db, "SELECT id,role FROM active_members WHERE room=? ORDER BY id", room),
        "decorations": rows(db, "SELECT id,ornament,anchor,author FROM decorations WHERE room=? ORDER BY rowid", room),
        "blessings": rows(db, "SELECT id,message,author FROM blessings WHERE room=? ORDER BY rowid", room),
        "gifts": rows(db, """SELECT id,sender,recipient,message FROM gifts
                    WHERE room=? AND (sender=? OR recipient=?) ORDER BY rowid""", room, personal, personal),
        "media": rows(db, """SELECT id,label,mime,shared FROM media WHERE room=?
                    AND (shared=1 OR ?='owner') ORDER BY rowid""", room, member["role"]),
    }


def send_gift(db, room, sender, a):
    previous = db.execute(
        "SELECT id,recipient,message FROM gifts WHERE room=? AND sender=? AND request_key=?",
        (room, sender, a["key"]),
    ).fetchone()
    if previous:
        if (previous["recipient"], previous["message"]) != (a["recipient"], a["message"]):
            raise Rejected("key_conflict")
        return {"id": previous["id"]}
    if not db.execute("SELECT 1 FROM active_members WHERE room=? AND id=?", (room, a["recipient"])).fetchone():
        raise Rejected("recipient_unavailable")
    gid = new_id()
    db.execute("INSERT INTO gifts(id,room,sender,recipient,request_key,message) VALUES(?,?,?,?,?,?)",
               (gid, room, sender, a["recipient"], a["key"], a["message"]))
    return {"id": gid}


def room_action(db, op, a, member):
    room, role, author = a["room"], member["role"], member["id"]
    if op == "room.read":
        return snapshot(db, room, member)
    if op == "gift.send":
        return send_gift(db, room, author, a)
    if op == "blessing.add":
        bid = new_id()
        db.execute("INSERT INTO blessings VALUES(?,?,?,?)", (bid, room, author, a["message"]))
        return {"id": bid}
    if op == "decoration.add":
        if role not in {"owner", "editor"}:
            raise Rejected("forbidden")
        did = new_id()
        db.execute("INSERT INTO decorations VALUES(?,?,?,?,?)", (did, room, author, a["ornament"], a["anchor"]))
        return {"id": did}
    if op == "media.get":
        row = db.execute("""SELECT mime,content FROM media WHERE room=? AND id=?
                            AND (shared=1 OR ?='owner')""", (room, a["media"], role)).fetchone()
        if not row:
            raise Rejected("unavailable")
        return {"mime": row["mime"], "content": base64.b64encode(row["content"]).decode("ascii")}
    if role != "owner":
        raise Rejected("forbidden")
    if op == "invite.create":
        if a["role"] not in {"editor", "visitor"}:
            raise Rejected("invalid")
        iid, token = new_id(), secrets.token_urlsafe(32)
        db.execute("INSERT INTO invites(id,room,token_hash,role) VALUES(?,?,?,?)",
                   (iid, room, digest(token), a["role"]))
        return {"id": iid, "token": token}
    if op == "invite.revoke":
        if not db.execute("UPDATE invites SET revoked=1 WHERE room=? AND id=?", (room, a["invite"])).rowcount:
            raise Rejected("unavailable")
        return {}
    if op == "media.share":
        if not db.execute("UPDATE media SET shared=? WHERE room=? AND id=?",
                          (a["shared"], room, a["media"])).rowcount:
            raise Rejected("unavailable")
        return {}
    if op == "media.add":
        if a["mime"] not in MIME_TYPES:
            raise Rejected("invalid")
        try:
            content = base64.b64decode(a["content"], validate=True)
        except (ValueError, binascii.Error):
            raise Rejected("invalid") from None
        if not 0 < len(content) <= MAX_MEDIA:
            raise Rejected("invalid")
        mid = new_id()
        db.execute("INSERT INTO media(id,room,label,mime,content) VALUES(?,?,?,?,?)",
                   (mid, room, a["label"], a["mime"], content))
        return {"id": mid}
    raise Rejected("invalid")


def dispatch(db, request):
    if not isinstance(request, dict):
        raise Rejected("invalid")
    op = request.get("op")
    if not isinstance(op, str) or op not in FIELDS:
        raise Rejected("invalid")
    required = {"op", *FIELDS[op]}
    if op != "session.create":
        if "session" not in request:
            raise Rejected("denied")
        required.add("session")
    if set(request) != required:
        raise Rejected("invalid")
    for key in required - {"op"}:
        value = request[key]
        if key == "shared":
            if type(value) is not bool:
                raise Rejected("invalid")
            continue
        limit = {"content": 4 * ((MAX_MEDIA + 2) // 3), "message": 2000}.get(key, 160)
        if not isinstance(value, str) or len(value) > limit or not value.strip():
            raise Rejected("invalid")
        value.encode("utf-8")  # reject unpaired surrogates before passing to SQLite
    if op == "session.create":
        token = secrets.token_urlsafe(32)
        db.execute("INSERT INTO sessions VALUES(?,?)", (new_id(), digest(token)))
        return {"session": token}
    row = db.execute("SELECT id FROM sessions WHERE token_hash=?", (digest(request["session"]),)).fetchone()
    if not row:
        raise Rejected("denied")
    session = row["id"]
    if op == "room.create":
        room, member = new_id(), new_id()
        db.execute("INSERT INTO rooms VALUES(?,?)", (room, request["title"]))
        db.execute("INSERT INTO members VALUES(?,?,?,NULL)", (member, room, session))
        return {"room": room, "member": member}
    if op == "invite.accept":
        return accept(db, request["token"], session)
    member = active_member(db, request["room"], session)
    if not member:
        raise Rejected("denied")
    return room_action(db, op, request, member)


def serve(db, stream, output):
    while raw := stream.readline(MAX_LINE + 1):
        try:
            if len(raw) > MAX_LINE:
                while raw and not raw.endswith(b"\n"):
                    raw = stream.readline(MAX_LINE + 1)
                raise Rejected("invalid")
            request = json.loads(raw.decode("utf-8"))
            with db:
                # Serialize grant checks and writes across independent service processes.
                db.execute("BEGIN IMMEDIATE")
                result = dispatch(db, request)
            response = {"ok": True, "result": result}
        except Rejected as error:
            response = {"ok": False, "error": str(error)}
        except (UnicodeError, ValueError, RecursionError):
            response = {"ok": False, "error": "invalid"}
        except sqlite3.OperationalError as error:
            code = getattr(error, "sqlite_errorcode", 0) & 255
            response = {"ok": False, "error": "busy" if code in (5, 6) else "storage_error"}
        except sqlite3.DatabaseError:
            response = {"ok": False, "error": "storage_error"}
        print(json.dumps(response, ensure_ascii=True), file=output, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", required=True, type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    db = sqlite3.connect(args.db, timeout=4)
    try:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.executescript(Path(__file__).with_name("schema.sql").read_text(encoding="utf-8"))
        serve(db, sys.stdin.buffer, sys.stdout)
    finally:
        db.close()


if __name__ == "__main__":
    main()
