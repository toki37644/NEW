import base64
import concurrent.futures
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest


SERVICE = Path(__file__).resolve().parents[1] / "service.py"


class Client:
    """Independent pipe pair; no in-memory state is shared between clients."""
    def __init__(self, db, session=None):
        self.process = subprocess.Popen(
            [sys.executable, "-B", str(SERVICE), "--db", str(db)],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8",
        )
        self.session = session or self.ok("session.create")["session"]

    def close(self):
        if not self.process.stdin.closed:
            self.process.stdin.close()
        self.process.wait(timeout=10)
        self.process.stdout.close()

    def request(self, op, **args):
        request = dict(op=op, **args)
        if op != "session.create":
            request.setdefault("session", self.session)
        return request

    def send(self, request):
        self.process.stdin.write(json.dumps(request) + "\n")
        self.process.stdin.flush()

    def raw(self, request):
        self.send(request)
        return json.loads(self.process.stdout.readline())

    def ok(self, op, **args):
        response = self.raw(self.request(op, **args))
        if not response["ok"]:
            raise AssertionError((op, response["error"]))
        return response["result"]


class AccessTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.db = Path(temp.name) / "test.sqlite"
        self.owner = self.client()
        room = self.owner.ok("room.create", title="虚构测试房间")
        self.room, self.owner_id = room["room"], room["member"]
        self.editor, self.visitor, self.outsider = self.client(), self.client(), self.client()
        self.e_inv, self.editor_id = self.invite(self.editor, "editor")
        self.v_inv, self.visitor_id = self.invite(self.visitor, "visitor")

    def client(self, session=None):
        client = Client(self.db, session)
        self.addCleanup(client.close)
        return client

    def invite(self, client, role):
        invitation = self.owner.ok("invite.create", room=self.room, role=role)
        accepted = client.ok("invite.accept", token=invitation["token"])
        return invitation, accepted["member"]

    def read(self, client):
        return client.ok("room.read", room=self.room)

    def reject(self, client, op, error, **kwargs):
        self.assertEqual(client.raw(client.request(op, **kwargs)), {"ok": False, "error": error})

    def gift(self, **changes):
        return {"room": self.room, "recipient": self.visitor_id, "key": "demo-request",
                "message": "虚构礼物", **changes}

    def test_guessed_room_and_anonymous(self):
        for room in (self.room, "absent"):
            for op, extra in (("room.read", {}), ("decoration.add", {"ornament": "star", "anchor": "top"})):
                self.reject(self.outsider, op, "denied", room=room, **extra)
                request = {"op": op, "room": room, **extra}
                self.assertEqual(self.owner.raw(request), {"ok": False, "error": "denied"})
                self.reject(self.owner, op, "denied", room=room, session=self.owner_id, **extra)
        self.reject(self.visitor, "room.read", "invalid", room=self.room, role="owner")

    def test_role_matrix(self):
        for client, role in [(self.owner, "owner"), (self.editor, "editor"), (self.visitor, "visitor")]:
            self.assertEqual(self.read(client)["role"], role)
            client.ok("blessing.add", room=self.room, message="合成祝福")
        for client in (self.owner, self.editor):
            client.ok("decoration.add", room=self.room, ornament="bell", anchor="tree.01")
        self.reject(self.visitor, "decoration.add", "forbidden", room=self.room, ornament="x", anchor="y")
        for client in (self.editor, self.visitor):
            self.reject(client, "invite.create", "forbidden", room=self.room, role="editor")
            self.reject(client, "invite.revoke", "forbidden", room=self.room, invite=self.v_inv["id"])
        room = self.read(self.visitor)
        self.assertEqual(len(room["decorations"]), 2)
        self.assertEqual(len(room["blessings"]), 3)
        self.assertEqual({m["id"] for m in room["members"]}, {self.owner_id, self.editor_id, self.visitor_id})

    def test_revocation_used_and_unused_invites(self):
        self.assertEqual(self.editor.ok("invite.accept", token=self.e_inv["token"])["member"], self.editor_id)
        self.reject(self.outsider, "invite.accept", "denied", token=self.e_inv["token"])
        self.owner.ok("invite.revoke", room=self.room, invite=self.e_inv["id"])
        for client in (self.editor, self.outsider):
            self.reject(client, "invite.accept", "denied", token=self.e_inv["token"])
        self.reject(self.editor, "room.read", "denied", room=self.room)
        self.reject(self.editor, "blessing.add", "denied", room=self.room, message="x")
        self.reject(self.owner, "gift.send", "recipient_unavailable", **self.gift(recipient=self.editor_id))
        self.assertNotIn(self.editor_id, [m["id"] for m in self.read(self.visitor)["members"]])
        unused = self.owner.ok("invite.create", room=self.room, role="editor")
        self.owner.ok("invite.revoke", room=self.room, invite=unused["id"])
        self.reject(self.outsider, "invite.accept", "denied", token=unused["token"])
        _, mid = self.invite(self.editor, "visitor")
        self.assertEqual(mid, self.editor_id)
        self.reject(self.editor, "decoration.add", "forbidden", room=self.room, ornament="x", anchor="y")
        self.reject(self.editor, "invite.accept", "denied", token=self.e_inv["token"])

    def test_private_gifts_and_key_conflicts(self):
        args = self.gift()
        first = self.editor.ok("gift.send", **args)
        self.assertEqual(first, self.editor.ok("gift.send", **args))
        self.reject(self.editor, "gift.send", "key_conflict", **self.gift(message="不同的礼物"))
        self.assertEqual(self.read(self.editor)["gifts"], self.read(self.visitor)["gifts"])
        self.assertEqual(len(self.read(self.visitor)["gifts"]), 1)
        self.assertEqual(self.read(self.owner)["gifts"], [])
        self.owner.ok("gift.send", **args)
        self.assertEqual(len(self.read(self.owner)["gifts"]), 1)
        self.assertEqual(len(self.read(self.visitor)["gifts"]), 2)
        self.visitor.ok("gift.send", **self.gift(recipient=self.owner_id))
        self.assertEqual(len(self.read(self.editor)["gifts"]), 1)

    def test_gift_retry_two_processes(self):
        other = self.client(self.editor.session)
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            calls = [pool.submit(client.ok, "gift.send", **self.gift()) for client in (self.editor, other)]
            self.assertEqual(calls[0].result(), calls[1].result())
        self.assertEqual(len(self.read(self.visitor)["gifts"]), 1)

    def test_media_metadata_and_bytes_require_owner_selection(self):
        payload = {"label": "合成媒体", "mime": "image/png",
                   "content": base64.b64encode(b"synthetic media bytes").decode("ascii")}
        for peer in (self.editor, self.visitor):
            self.reject(peer, "media.add", "forbidden", room=self.room, **payload)
        mids = [self.owner.ok("media.add", room=self.room, **payload)["id"] for _ in range(2)]
        for mid in mids:
            args = {"room": self.room, "media": mid}
            self.assertEqual(self.owner.ok("media.get", **args)["content"], payload["content"])
            for peer in (self.editor, self.visitor):
                self.assertEqual(self.read(peer)["media"], [])
                self.reject(peer, "media.get", "unavailable", **args)
                self.reject(peer, "media.share", "forbidden", shared=True, **args)
        args = {"room": self.room, "media": mids[0]}
        self.owner.ok("media.share", **args, shared=True)
        for peer in (self.editor, self.visitor):
            self.assertEqual([m["id"] for m in self.read(peer)["media"]], mids[:1])
            self.assertEqual(peer.ok("media.get", **args)["content"], payload["content"])
            self.reject(peer, "media.get", "unavailable", room=self.room, media=mids[1])
        self.reject(self.outsider, "media.get", "denied", **args)
        self.owner.ok("invite.revoke", room=self.room, invite=self.e_inv["id"])
        self.reject(self.editor, "media.get", "denied", **args)
        self.owner.ok("media.share", **args, shared=False)
        self.reject(self.visitor, "media.get", "unavailable", **args)

    def test_room_scoping_for_selected_objects(self):
        second = self.outsider.ok("room.create", title="另一个虚构房间")
        self.reject(self.editor, "gift.send", "recipient_unavailable", **self.gift(recipient=second["member"]))
        self.reject(self.outsider, "invite.revoke", "unavailable", room=second["room"], invite=self.e_inv["id"])
        mid = self.owner.ok("media.add", room=self.room, label="测试", mime="video/mp4", content="YQ==")["id"]
        self.owner.ok("media.share", room=self.room, media=mid, shared=True)
        self.reject(self.outsider, "media.get", "unavailable", room=second["room"], media=mid)
        self.reject(self.outsider, "media.share", "unavailable", room=second["room"], media=mid, shared=False)
        self.assertEqual(self.read(self.editor)["media"][0]["id"], mid)

    def test_refresh_and_full_service_restart(self):
        self.editor.ok("decoration.add", room=self.room, ornament="bell", anchor="a1")
        self.visitor.ok("blessing.add", room=self.room, message="合成祝福")
        self.editor.ok("gift.send", **self.gift())
        self.owner.ok("media.add", room=self.room, label="合成", mime="image/jpeg", content="Yg==")
        self.owner.ok("invite.revoke", room=self.room, invite=self.v_inv["id"])
        expected = self.read(self.owner)
        for client in (self.owner, self.editor, self.visitor, self.outsider):
            client.close()
        self.assertEqual(self.read(self.client(self.owner.session)), expected)
        self.assertEqual(self.read(self.client(self.editor.session))["gifts"][0]["message"], "虚构礼物")
        blocked = self.client(self.visitor.session)
        self.reject(blocked, "room.read", "denied", room=self.room)
        self.reject(blocked, "invite.accept", "denied", token=self.v_inv["token"])

    def test_disconnect_before_send_and_lost_ack(self):
        self.editor.close()
        with self.assertRaises(ValueError):
            self.editor.send(self.editor.request("gift.send", **self.gift()))
        self.assertEqual(self.read(self.visitor)["gifts"], [])
        reconnected = self.client(self.editor.session)
        reconnected.send(reconnected.request("gift.send", **self.gift()))
        reconnected.close()  # clean EOF; response never consumed
        delivered = self.read(self.visitor)["gifts"]
        self.assertEqual(len(delivered), 1)
        retry = self.client(self.editor.session).ok("gift.send", **self.gift())
        self.assertEqual(retry["id"], delivered[0]["id"])
        self.assertEqual(self.read(self.visitor)["gifts"], delivered)

    def test_credentials_are_digests_and_invalid_media_rolls_back(self):
        with sqlite3.connect(self.db) as db:
            stored = str(list(db.iterdump()))
        for value in (self.owner.session, self.editor.session, self.e_inv["token"]):
            self.assertNotIn(value, stored)
        self.reject(self.owner, "media.add", "invalid", room=self.room, mime="image/png", label="x", content="!!")
        self.assertEqual(self.read(self.owner)["media"], [])


if __name__ == "__main__":
    unittest.main()
