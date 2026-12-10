CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS invites (
    id TEXT PRIMARY KEY,
    room TEXT NOT NULL REFERENCES rooms,
    token_hash TEXT UNIQUE NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('editor','visitor')),
    revoked INTEGER NOT NULL DEFAULT 0 CHECK (revoked IN (0,1)),
    UNIQUE(room, id)
);
CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY,
    room TEXT NOT NULL REFERENCES rooms,
    session TEXT NOT NULL REFERENCES sessions,
    invite TEXT UNIQUE,
    UNIQUE(room, id),
    UNIQUE(room, session),
    FOREIGN KEY(room, invite) REFERENCES invites(room, id)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_owner ON members(room) WHERE invite IS NULL;
CREATE VIEW IF NOT EXISTS active_members AS
    SELECT m.id, m.room, m.session, COALESCE(i.role,'owner') AS role
    FROM members m LEFT JOIN invites i ON m.invite=i.id
    WHERE m.invite IS NULL OR i.revoked=0;
CREATE TABLE IF NOT EXISTS decorations (
    id TEXT PRIMARY KEY,
    room TEXT NOT NULL REFERENCES rooms,
    author TEXT NOT NULL,
    ornament TEXT NOT NULL,
    anchor TEXT NOT NULL,
    FOREIGN KEY(room, author) REFERENCES members(room, id)
);
CREATE TABLE IF NOT EXISTS blessings (
    id TEXT PRIMARY KEY,
    room TEXT NOT NULL REFERENCES rooms,
    author TEXT NOT NULL,
    message TEXT NOT NULL,
    FOREIGN KEY(room, author) REFERENCES members(room, id)
);
CREATE TABLE IF NOT EXISTS gifts (
    id TEXT PRIMARY KEY,
    room TEXT NOT NULL REFERENCES rooms,
    sender TEXT NOT NULL,
    recipient TEXT NOT NULL,
    request_key TEXT NOT NULL,
    message TEXT NOT NULL,
    UNIQUE(room, sender, request_key),
    FOREIGN KEY(room, sender) REFERENCES members(room, id),
    FOREIGN KEY(room, recipient) REFERENCES members(room, id)
);
CREATE TABLE IF NOT EXISTS media (
    id TEXT PRIMARY KEY,
    room TEXT NOT NULL REFERENCES rooms,
    label TEXT NOT NULL,
    mime TEXT NOT NULL,
    content BLOB NOT NULL,
    shared INTEGER NOT NULL DEFAULT 0 CHECK (shared IN (0,1))
);
