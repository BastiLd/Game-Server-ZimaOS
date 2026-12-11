-- VaultLog schema V001 (PLAN 13.5). (Opus 5.5)
-- Text only: the skeleton never runs this file. Same schema as docs/DB-SCHEMA.md.
-- Start system SQLite. Times are BIGINT epoch milliseconds (UTC), UUIDs CHAR(36).
-- Porting to MariaDB or PostgreSQL touches only type names and index syntax:
--   INTEGER PRIMARY KEY  -> BIGINT AUTO_INCREMENT PRIMARY KEY / BIGINT GENERATED ALWAYS AS IDENTITY
--   BLOB                 -> LONGBLOB / BYTEA
--   BOOLEAN              -> TINYINT(1) / BOOLEAN
-- Tables are ordered so that every foreign key points to a table created before it.

-- ---------------------------------------------------------------------------------------------
-- People

CREATE TABLE players (
    uuid            CHAR(36)     NOT NULL PRIMARY KEY,
    name            VARCHAR(16)  NOT NULL,
    role            VARCHAR(8)   NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'staff')),
    first_seen_at   BIGINT       NOT NULL,
    last_seen_at    BIGINT       NOT NULL,
    watchlist       BOOLEAN      NOT NULL DEFAULT FALSE
);
CREATE INDEX idx_players_name ON players (name);

-- ---------------------------------------------------------------------------------------------
-- Items (DNA) and batches

CREATE TABLE items (
    dna_id              VARCHAR(24)  NOT NULL PRIMARY KEY,
    material            VARCHAR(64)  NOT NULL,
    display_name        VARCHAR(128) NOT NULL,
    enchantments        TEXT         NOT NULL DEFAULT '[]',
    durability_current  INTEGER,
    durability_max      INTEGER,
    created_at          BIGINT,
    tagged_at           BIGINT       NOT NULL,
    state               VARCHAR(12)  NOT NULL CHECK (state IN ('held', 'container', 'entity', 'destroyed')),
    last_owner_uuid     CHAR(36)     REFERENCES players (uuid)
);
CREATE INDEX idx_items_tagged ON items (tagged_at);
CREATE INDEX idx_items_owner ON items (last_owner_uuid, tagged_at);

CREATE TABLE item_batches (
    batch_id            VARCHAR(40)  NOT NULL PRIMARY KEY,
    parent_batch_id     VARCHAR(40)  REFERENCES item_batches (batch_id),
    material            VARCHAR(64)  NOT NULL,
    quantity            INTEGER      NOT NULL CHECK (quantity > 0),
    created_at          BIGINT       NOT NULL,
    note                TEXT         NOT NULL DEFAULT ''
);
CREATE INDEX idx_item_batches_created ON item_batches (created_at);
CREATE INDEX idx_item_batches_parent ON item_batches (parent_batch_id);

-- ---------------------------------------------------------------------------------------------
-- Cases

CREATE TABLE cases (
    case_id         VARCHAR(20)  NOT NULL PRIMARY KEY,
    kind            CHAR(3)      NOT NULL CHECK (kind IN ('ITM', 'LOG', 'LCK', 'PER')),
    title           VARCHAR(160) NOT NULL,
    status          VARCHAR(8)   NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'archived')),
    opened_at       BIGINT       NOT NULL,
    opened_by       CHAR(36)     NOT NULL REFERENCES players (uuid),
    subject_uuid    CHAR(36)     REFERENCES players (uuid),
    dna_id          VARCHAR(24)  REFERENCES items (dna_id),
    event_at        BIGINT
);
CREATE INDEX idx_cases_opened ON cases (opened_at);
CREATE INDEX idx_cases_subject ON cases (subject_uuid, opened_at);
CREATE INDEX idx_cases_dna ON cases (dna_id);

CREATE TABLE case_entries (
    id              INTEGER      PRIMARY KEY,
    case_id         VARCHAR(20)  NOT NULL REFERENCES cases (case_id),
    at              BIGINT       NOT NULL,
    kind            VARCHAR(16)  NOT NULL,
    body            TEXT         NOT NULL,
    author_uuid     CHAR(36)     REFERENCES players (uuid)
);
CREATE INDEX idx_case_entries_at ON case_entries (at);
CREATE INDEX idx_case_entries_case ON case_entries (case_id, at);
CREATE INDEX idx_case_entries_author ON case_entries (author_uuid, at);

-- ---------------------------------------------------------------------------------------------
-- Presence, staff notes, places

CREATE TABLE sessions (
    id              INTEGER      PRIMARY KEY,
    player_uuid     CHAR(36)     NOT NULL REFERENCES players (uuid),
    joined_at       BIGINT       NOT NULL,
    left_at         BIGINT,
    ip_hash         CHAR(64)     NOT NULL,
    client_brand    VARCHAR(64),
    client_version  VARCHAR(16),
    world           VARCHAR(64)  NOT NULL,
    spawn_x         DOUBLE PRECISION NOT NULL,
    spawn_y         DOUBLE PRECISION NOT NULL,
    spawn_z         DOUBLE PRECISION NOT NULL,
    leave_reason    VARCHAR(16)  CHECK (leave_reason IN ('quit', 'timeout', 'kick', 'lockdown'))
);
CREATE INDEX idx_sessions_joined ON sessions (joined_at);
CREATE INDEX idx_sessions_player ON sessions (player_uuid, joined_at);

CREATE TABLE player_notes (
    id              INTEGER      PRIMARY KEY,
    player_uuid     CHAR(36)     NOT NULL REFERENCES players (uuid),
    at              BIGINT       NOT NULL,
    kind            VARCHAR(8)   NOT NULL CHECK (kind IN ('warning', 'note', 'mute', 'ban')),
    author_uuid     CHAR(36)     NOT NULL REFERENCES players (uuid),
    text            TEXT         NOT NULL,
    case_id         VARCHAR(20)  REFERENCES cases (case_id)
);
CREATE INDEX idx_player_notes_at ON player_notes (at);
CREATE INDEX idx_player_notes_player ON player_notes (player_uuid, at);

CREATE TABLE places (
    id              VARCHAR(32)  NOT NULL PRIMARY KEY,
    name            VARCHAR(64)  NOT NULL,
    world           VARCHAR(64)  NOT NULL,
    x               DOUBLE PRECISION NOT NULL,
    y               DOUBLE PRECISION NOT NULL,
    z               DOUBLE PRECISION NOT NULL,
    min_x           INTEGER,
    min_y           INTEGER,
    min_z           INTEGER,
    max_x           INTEGER,
    max_y           INTEGER,
    max_z           INTEGER,
    underground     BOOLEAN      NOT NULL DEFAULT FALSE,
    description     TEXT         NOT NULL DEFAULT '',
    created_at      BIGINT       NOT NULL
);

-- ---------------------------------------------------------------------------------------------
-- Movement and vanish

CREATE TABLE position_blocks (
    player_uuid     CHAR(36)     NOT NULL REFERENCES players (uuid),
    minute_at       BIGINT       NOT NULL,
    world           VARCHAR(64)  NOT NULL,
    interval_ms     INTEGER      NOT NULL,
    sample_count    INTEGER      NOT NULL,
    payload         BLOB         NOT NULL,
    PRIMARY KEY (player_uuid, minute_at)
);
CREATE INDEX idx_position_blocks_minute ON position_blocks (minute_at);
CREATE INDEX idx_position_blocks_world ON position_blocks (world, minute_at);

CREATE TABLE vanish_events (
    id              INTEGER      PRIMARY KEY,
    player_uuid     CHAR(36)     NOT NULL REFERENCES players (uuid),
    at              BIGINT       NOT NULL,
    state           BOOLEAN      NOT NULL
);
CREATE INDEX idx_vanish_events_at ON vanish_events (at);
CREATE INDEX idx_vanish_events_player ON vanish_events (player_uuid, at);

-- ---------------------------------------------------------------------------------------------
-- Chat, commands, voice (metadata only)

CREATE TABLE chat_messages (
    id              INTEGER      PRIMARY KEY,
    at              BIGINT       NOT NULL,
    player_uuid     CHAR(36)     REFERENCES players (uuid),
    channel         VARCHAR(16)  NOT NULL CHECK (channel IN ('global', 'staff', 'interrogation', 'system')),
    text            TEXT         NOT NULL,
    case_id         VARCHAR(20)  REFERENCES cases (case_id)
);
CREATE INDEX idx_chat_messages_at ON chat_messages (at);
CREATE INDEX idx_chat_messages_player ON chat_messages (player_uuid, at);

CREATE TABLE commands (
    id              INTEGER      PRIMARY KEY,
    at              BIGINT       NOT NULL,
    player_uuid     CHAR(36)     REFERENCES players (uuid),
    command_line    TEXT         NOT NULL
);
CREATE INDEX idx_commands_at ON commands (at);
CREATE INDEX idx_commands_player ON commands (player_uuid, at);

CREATE TABLE voice_events (
    id              INTEGER      PRIMARY KEY,
    started_at      BIGINT       NOT NULL,
    duration_ms     INTEGER      NOT NULL,
    speaker_uuid    CHAR(36)     NOT NULL REFERENCES players (uuid),
    world           VARCHAR(64)  NOT NULL,
    x               DOUBLE PRECISION NOT NULL,
    y               DOUBLE PRECISION NOT NULL,
    z               DOUBLE PRECISION NOT NULL,
    level           DOUBLE PRECISION NOT NULL CHECK (level >= 0 AND level <= 1),
    case_id         VARCHAR(20)  REFERENCES cases (case_id)
);
CREATE INDEX idx_voice_events_started ON voice_events (started_at);
CREATE INDEX idx_voice_events_speaker ON voice_events (speaker_uuid, started_at);

CREATE TABLE voice_listeners (
    voice_event_id  BIGINT       NOT NULL REFERENCES voice_events (id) ON DELETE CASCADE,
    listener_uuid   CHAR(36)     NOT NULL REFERENCES players (uuid),
    distance        DOUBLE PRECISION NOT NULL,
    PRIMARY KEY (voice_event_id, listener_uuid)
);
CREATE INDEX idx_voice_listeners_listener ON voice_listeners (listener_uuid);

-- ---------------------------------------------------------------------------------------------
-- Item life cycle

CREATE TABLE item_events (
    id              INTEGER      PRIMARY KEY,
    at              BIGINT       NOT NULL,
    dna_id          VARCHAR(24)  REFERENCES items (dna_id),
    batch_id        VARCHAR(40)  REFERENCES item_batches (batch_id),
    kind            VARCHAR(16)  NOT NULL CHECK (kind IN ('crafted', 'split', 'stored', 'taken', 'dropped',
                                                          'picked_up', 'destroyed', 'hopper_batch')),
    actor_uuid      CHAR(36)     REFERENCES players (uuid),
    world           VARCHAR(64)  NOT NULL,
    x               DOUBLE PRECISION NOT NULL,
    y               DOUBLE PRECISION NOT NULL,
    z               DOUBLE PRECISION NOT NULL,
    quantity        INTEGER      NOT NULL DEFAULT 1,
    container_ref   VARCHAR(96),
    slot_from       VARCHAR(32),
    slot_to         VARCHAR(32),
    entity_id       INTEGER,
    ping_ms         INTEGER,
    gamemode        VARCHAR(10),
    yaw             DOUBLE PRECISION,
    pitch           DOUBLE PRECISION,
    case_id         VARCHAR(20)  REFERENCES cases (case_id),
    CHECK (dna_id IS NOT NULL OR batch_id IS NOT NULL)
);
CREATE INDEX idx_item_events_at ON item_events (at);
CREATE INDEX idx_item_events_actor ON item_events (actor_uuid, at);
CREATE INDEX idx_item_events_dna ON item_events (dna_id, at);
CREATE INDEX idx_item_events_batch ON item_events (batch_id, at);

-- ---------------------------------------------------------------------------------------------
-- World: blocks, containers, inventories

CREATE TABLE block_changes (
    id              INTEGER      PRIMARY KEY,
    at              BIGINT       NOT NULL,
    player_uuid     CHAR(36)     REFERENCES players (uuid),
    world           VARCHAR(64)  NOT NULL,
    x               INTEGER      NOT NULL,
    y               INTEGER      NOT NULL,
    z               INTEGER      NOT NULL,
    action          VARCHAR(12)  NOT NULL CHECK (action IN ('break', 'place', 'state', 'container', 'explosion')),
    material_before VARCHAR(160) NOT NULL,
    material_after  VARCHAR(160) NOT NULL,
    source          VARCHAR(32)  NOT NULL DEFAULT 'player'
);
CREATE INDEX idx_block_changes_at ON block_changes (at);
CREATE INDEX idx_block_changes_player ON block_changes (player_uuid, at);
CREATE INDEX idx_block_changes_pos ON block_changes (world, x, z, y, at);

CREATE TABLE container_access (
    id              INTEGER      PRIMARY KEY,
    at              BIGINT       NOT NULL,
    player_uuid     CHAR(36)     REFERENCES players (uuid),
    world           VARCHAR(64)  NOT NULL,
    x               INTEGER      NOT NULL,
    y               INTEGER      NOT NULL,
    z               INTEGER      NOT NULL,
    container_type  VARCHAR(32)  NOT NULL,
    action          VARCHAR(8)   NOT NULL CHECK (action IN ('open', 'close', 'take', 'put')),
    diff            TEXT         NOT NULL DEFAULT '[]'
);
CREATE INDEX idx_container_access_at ON container_access (at);
CREATE INDEX idx_container_access_player ON container_access (player_uuid, at);
CREATE INDEX idx_container_access_pos ON container_access (world, x, z, y, at);

CREATE TABLE inventory_snapshots (
    id              INTEGER      PRIMARY KEY,
    at              BIGINT       NOT NULL,
    player_uuid     CHAR(36)     NOT NULL REFERENCES players (uuid),
    kind            VARCHAR(8)   NOT NULL CHECK (kind IN ('interval', 'join', 'leave', 'event')),
    note            VARCHAR(64),
    contents        TEXT         NOT NULL
);
CREATE INDEX idx_inventory_snapshots_at ON inventory_snapshots (at);
CREATE INDEX idx_inventory_snapshots_player ON inventory_snapshots (player_uuid, at);

-- ---------------------------------------------------------------------------------------------
-- Witnesses and lockdowns

CREATE TABLE case_witness_snapshots (
    case_id         VARCHAR(20)  NOT NULL REFERENCES cases (case_id),
    at              BIGINT       NOT NULL,
    player_uuid     CHAR(36)     NOT NULL REFERENCES players (uuid),
    distance        DOUBLE PRECISION NOT NULL,
    line_of_sight   VARCHAR(5)   NOT NULL CHECK (line_of_sight IN ('clear', 'wall', 'earth')),
    in_voice_range  BOOLEAN      NOT NULL,
    muted           BOOLEAN      NOT NULL DEFAULT FALSE,
    sneaking        BOOLEAN      NOT NULL DEFAULT FALSE,
    vanished        BOOLEAN      NOT NULL DEFAULT FALSE,
    status          VARCHAR(32)  NOT NULL,
    PRIMARY KEY (case_id, at, player_uuid)
);
CREATE INDEX idx_case_witness_snapshots_at ON case_witness_snapshots (at);
CREATE INDEX idx_case_witness_snapshots_player ON case_witness_snapshots (player_uuid, at);

CREATE TABLE lockdowns (
    id                  INTEGER      PRIMARY KEY,
    started_at          BIGINT       NOT NULL,
    ended_at            BIGINT,
    target_uuid         CHAR(36)     NOT NULL REFERENCES players (uuid),
    mode                VARCHAR(16)  NOT NULL CHECK (mode IN ('freeze', 'interrogation')),
    started_by          CHAR(36)     NOT NULL REFERENCES players (uuid),
    reason              TEXT         NOT NULL,
    case_id             VARCHAR(20)  NOT NULL REFERENCES cases (case_id),
    world               VARCHAR(64)  NOT NULL,
    x                   DOUBLE PRECISION NOT NULL,
    y                   DOUBLE PRECISION NOT NULL,
    z                   DOUBLE PRECISION NOT NULL,
    moved_at            BIGINT,
    combat_left_at      BIGINT,
    combat_rejoined_at  BIGINT,
    inventory_locked    BOOLEAN      NOT NULL DEFAULT FALSE,
    npc_clone           BOOLEAN      NOT NULL DEFAULT FALSE
);
CREATE INDEX idx_lockdowns_started ON lockdowns (started_at);
CREATE INDEX idx_lockdowns_target ON lockdowns (target_uuid, started_at);

-- ---------------------------------------------------------------------------------------------
-- Alarms, staff, audit

CREATE TABLE alarms (
    id              INTEGER      PRIMARY KEY,
    at              BIGINT       NOT NULL,
    channel         VARCHAR(16)  NOT NULL CHECK (channel IN ('item-alarm', 'redstone-falle', 'lockdown',
                                                             'combat-log', 'sicherheit', 'system')),
    level           VARCHAR(8)   NOT NULL CHECK (level IN ('critical', 'warning', 'notice', 'info')),
    title           VARCHAR(160) NOT NULL,
    fields          TEXT         NOT NULL DEFAULT '[]',
    player_uuid     CHAR(36)     REFERENCES players (uuid),
    case_id         VARCHAR(20)  REFERENCES cases (case_id),
    has_replay      BOOLEAN      NOT NULL DEFAULT FALSE,
    read_at         BIGINT,
    read_by         CHAR(36)     REFERENCES players (uuid)
);
CREATE INDEX idx_alarms_at ON alarms (at);
CREATE INDEX idx_alarms_player ON alarms (player_uuid, at);

CREATE TABLE staff_accounts (
    uuid                    CHAR(36)     NOT NULL PRIMARY KEY REFERENCES players (uuid),
    role                    VARCHAR(16)  NOT NULL,
    totp_secret_encrypted   BLOB         NOT NULL,
    pin_hash                VARCHAR(128) NOT NULL,
    failed_attempts         INTEGER      NOT NULL DEFAULT 0,
    locked_until_at         BIGINT,
    created_at              BIGINT       NOT NULL,
    last_login_at           BIGINT
);

CREATE TABLE audit_log (
    id              INTEGER      PRIMARY KEY,
    at              BIGINT       NOT NULL,
    actor_uuid      CHAR(36)     REFERENCES players (uuid),
    action          VARCHAR(64)  NOT NULL,
    target          VARCHAR(160),
    ok              BOOLEAN      NOT NULL,
    ip_hash         CHAR(64)
);
CREATE INDEX idx_audit_log_at ON audit_log (at);
CREATE INDEX idx_audit_log_actor ON audit_log (actor_uuid, at);
