-- VaultLog schema V003, rollback. (Opus 5.6)
-- "undone" in block_log, container_log and entity_log holds the id of the rollback that took a
-- row back, 0 while it stands.

-- Finds a placed item frame or boat again.
ALTER TABLE entity_log ADD COLUMN entity_uuid CHAR(36);
CREATE INDEX idx_entity_log_uuid ON entity_log (entity_uuid) WHERE entity_uuid IS NOT NULL;

-- How much of "amount" the rollback really moved; the rest was already gone.
ALTER TABLE container_log ADD COLUMN undone_amount INTEGER;

-- id is the start time in epoch milliseconds. reverted: 1 after /vl undo.
CREATE TABLE rollbacks (
    id              INTEGER      PRIMARY KEY,
    actor_uuid      CHAR(36)     REFERENCES players (uuid),
    query           VARCHAR(240) NOT NULL,
    blocks          INTEGER      NOT NULL,
    items           INTEGER      NOT NULL,
    entities        INTEGER      NOT NULL,
    reverted        INTEGER      NOT NULL DEFAULT 0
);

CREATE INDEX idx_block_log_undone ON block_log (undone) WHERE undone <> 0;
CREATE INDEX idx_container_log_undone ON container_log (undone) WHERE undone <> 0;
CREATE INDEX idx_entity_log_undone ON entity_log (undone) WHERE undone <> 0;
