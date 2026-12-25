-- VaultLog schema V002. (Opus 5.6)
-- The block and container logs are by far the largest tables. V001 stores world names, UUIDs
-- and block states as text in every row; here they become numbers from two dictionaries.
-- The names from V001 stay available as views, so docs/DB-SCHEMA.md still describes what a
-- reader sees. Both old tables are empty at this point, V001 never ran without V002.

DROP TABLE block_changes;
DROP TABLE container_access;

CREATE TABLE meta (
    name            VARCHAR(32)  NOT NULL PRIMARY KEY,
    value           TEXT         NOT NULL
);

-- Worlds, block states, sources, container and entity types.
CREATE TABLE log_words (
    id              INTEGER      PRIMARY KEY,
    word            TEXT         NOT NULL UNIQUE
);

CREATE TABLE log_actors (
    id              INTEGER      PRIMARY KEY,
    uuid            CHAR(36)     NOT NULL UNIQUE REFERENCES players (uuid)
);

-- Items with everything they carry (name, enchantments, contents), amount 1, each kind once.
-- Block entities (sign text, chest contents, banners) are kept here as their item form.
CREATE TABLE log_items (
    id              INTEGER      PRIMARY KEY,
    material        VARCHAR(64)  NOT NULL,
    hash            BLOB         NOT NULL UNIQUE,
    data            BLOB         NOT NULL
);
CREATE INDEX idx_log_items_material ON log_items (material);

-- action: 1 break, 2 place, 3 state, 4 explosion. undone: 1 after a rollback.
CREATE TABLE block_log (
    id              INTEGER      PRIMARY KEY,
    at              BIGINT       NOT NULL,
    actor_id        INTEGER      REFERENCES log_actors (id),
    world_id        INTEGER      NOT NULL REFERENCES log_words (id),
    x               INTEGER      NOT NULL,
    y               INTEGER      NOT NULL,
    z               INTEGER      NOT NULL,
    action          INTEGER      NOT NULL,
    before_id       INTEGER      NOT NULL REFERENCES log_words (id),
    after_id        INTEGER      NOT NULL REFERENCES log_words (id),
    source_id       INTEGER      NOT NULL REFERENCES log_words (id),
    before_item     INTEGER      REFERENCES log_items (id),
    after_item      INTEGER      REFERENCES log_items (id),
    undone          INTEGER      NOT NULL DEFAULT 0
);
CREATE INDEX idx_block_log_at ON block_log (at);
CREATE INDEX idx_block_log_actor ON block_log (actor_id, at);
CREATE INDEX idx_block_log_pos ON block_log (world_id, x, z, y, at);
CREATE INDEX idx_block_log_before_item ON block_log (before_item) WHERE before_item IS NOT NULL;
CREATE INDEX idx_block_log_after_item ON block_log (after_item) WHERE after_item IS NOT NULL;

-- action: 1 open, 2 take, 3 put, 4 spill (fell out because the container was destroyed).
CREATE TABLE container_log (
    id              INTEGER      PRIMARY KEY,
    at              BIGINT       NOT NULL,
    actor_id        INTEGER      REFERENCES log_actors (id),
    world_id        INTEGER      NOT NULL REFERENCES log_words (id),
    x               INTEGER      NOT NULL,
    y               INTEGER      NOT NULL,
    z               INTEGER      NOT NULL,
    type_id         INTEGER      NOT NULL REFERENCES log_words (id),
    action          INTEGER      NOT NULL,
    slot            INTEGER,
    item_id         INTEGER      REFERENCES log_items (id),
    amount          INTEGER      NOT NULL DEFAULT 0,
    source_id       INTEGER      NOT NULL REFERENCES log_words (id),
    undone          INTEGER      NOT NULL DEFAULT 0
);
CREATE INDEX idx_container_log_at ON container_log (at);
CREATE INDEX idx_container_log_actor ON container_log (actor_id, at);
CREATE INDEX idx_container_log_pos ON container_log (world_id, x, z, y, at);
CREATE INDEX idx_container_log_item ON container_log (item_id, at) WHERE item_id IS NOT NULL;

-- Animals, villagers, item frames, armour stands, vehicles, players.
-- action: 1 kill, 2 place, 3 break, 4 take, 5 put, 6 rotate. data: entity snapshot, deflated.
CREATE TABLE entity_log (
    id              INTEGER      PRIMARY KEY,
    at              BIGINT       NOT NULL,
    actor_id        INTEGER      REFERENCES log_actors (id),
    world_id        INTEGER      NOT NULL REFERENCES log_words (id),
    x               INTEGER      NOT NULL,
    y               INTEGER      NOT NULL,
    z               INTEGER      NOT NULL,
    action          INTEGER      NOT NULL,
    type_id         INTEGER      NOT NULL REFERENCES log_words (id),
    name            VARCHAR(128),
    item_id         INTEGER      REFERENCES log_items (id),
    source_id       INTEGER      NOT NULL REFERENCES log_words (id),
    data            BLOB,
    undone          INTEGER      NOT NULL DEFAULT 0
);
CREATE INDEX idx_entity_log_at ON entity_log (at);
CREATE INDEX idx_entity_log_actor ON entity_log (actor_id, at);
CREATE INDEX idx_entity_log_pos ON entity_log (world_id, x, z, y, at);
CREATE INDEX idx_entity_log_item ON entity_log (item_id) WHERE item_id IS NOT NULL;

-- contents stays the readable list, data holds the complete items for a later restore.
ALTER TABLE inventory_snapshots ADD COLUMN data BLOB;

CREATE VIEW block_changes AS
SELECT b.id, b.at, a.uuid AS player_uuid, w.word AS world, b.x, b.y, b.z,
       CASE b.action WHEN 1 THEN 'break' WHEN 2 THEN 'place' WHEN 3 THEN 'state' ELSE 'explosion' END AS action,
       m1.word AS material_before, m2.word AS material_after, s.word AS source
FROM block_log b
JOIN log_words w ON w.id = b.world_id
JOIN log_words m1 ON m1.id = b.before_id
JOIN log_words m2 ON m2.id = b.after_id
JOIN log_words s ON s.id = b.source_id
LEFT JOIN log_actors a ON a.id = b.actor_id;

CREATE VIEW container_access AS
SELECT c.id, c.at, a.uuid AS player_uuid, w.word AS world, c.x, c.y, c.z, t.word AS container_type,
       CASE c.action WHEN 1 THEN 'open' WHEN 2 THEN 'take' WHEN 3 THEN 'put' ELSE 'spill' END AS action,
       CASE WHEN c.item_id IS NULL THEN '[]'
            ELSE json_array(json_object('slot', c.slot, 'material', i.material, 'amount', c.amount)) END AS diff
FROM container_log c
JOIN log_words w ON w.id = c.world_id
JOIN log_words t ON t.id = c.type_id
LEFT JOIN log_actors a ON a.id = c.actor_id
LEFT JOIN log_items i ON i.id = c.item_id;
