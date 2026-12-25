-- VaultLog schema V004, web interface. (Opus 5.6)
-- The first factor is the link that only the person's own Minecraft account gets in the game, the
-- second one is the PIN. An authenticator secret is therefore no longer required. The table was
-- never written before V004.

DROP TABLE staff_accounts;

CREATE TABLE staff_accounts (
    uuid                    CHAR(36)     NOT NULL PRIMARY KEY REFERENCES players (uuid),
    role                    VARCHAR(16)  NOT NULL,
    totp_secret_encrypted   BLOB,
    pin_hash                VARCHAR(160) NOT NULL,
    failed_attempts         INTEGER      NOT NULL DEFAULT 0,
    locked_until_at         BIGINT,
    created_at              BIGINT       NOT NULL,
    last_login_at           BIGINT
);
