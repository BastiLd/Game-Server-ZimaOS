package net.eichenhain.vaultlog.storage;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

/**
 * Spielt die Schema-Dateien {@code db/V001__init.sql} und folgende der Reihe nach ein und merkt
 * sich die erreichte Version in der Datei selbst ({@code PRAGMA user_version}). (Opus 5.6)
 */
public final class Migrations {

    static final List<String> FILES = List.of("V001__init.sql", "V002__compact_log.sql", "V003__rollback.sql",
            "V004__web.sql");

    private final Connection connection;

    public Migrations(Connection connection) {
        this.connection = connection;
    }

    /**
     * Die Migrationen, die noch fehlen.
     *
     * @return Dateinamen wie {@code V001__init.sql}, in Reihenfolge
     */
    public List<String> pending() throws SQLException {
        int version = version();
        if (version > FILES.size()) {
            throw new SQLException("Die Datenbank stammt von einer neueren VaultLog-Version (Schema " + version + ").");
        }
        return FILES.subList(version, FILES.size());
    }

    /**
     * Spielt alle fehlenden Migrationen ein, jede ganz oder gar nicht.
     *
     * @return die erreichte Schema-Version
     */
    public int migrate() throws SQLException {
        for (String file : List.copyOf(pending())) {
            int number = FILES.indexOf(file) + 1;
            connection.setAutoCommit(false);
            try (Statement statement = connection.createStatement()) {
                for (String sql : statements(read(file))) {
                    statement.execute(sql);
                }
                statement.execute("PRAGMA user_version = " + number);
                connection.commit();
            } catch (SQLException failed) {
                connection.rollback();
                throw new SQLException("Migration " + file + ": " + failed.getMessage(), failed);
            } finally {
                connection.setAutoCommit(true);
            }
        }
        return version();
    }

    private int version() throws SQLException {
        try (Statement statement = connection.createStatement();
                ResultSet row = statement.executeQuery("PRAGMA user_version")) {
            return row.next() ? row.getInt(1) : 0;
        }
    }

    /** Teilt eine Datei an den Strichpunkten am Zeilenende; Kommentarzeilen fallen weg. */
    static List<String> statements(String file) {
        List<String> found = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        for (String line : file.split("\r?\n")) {
            String code = line.strip();
            if (code.isEmpty() || code.startsWith("--")) {
                continue;
            }
            current.append(line).append('\n');
            if (code.endsWith(";")) {
                found.add(current.substring(0, current.lastIndexOf(";")));
                current.setLength(0);
            }
        }
        return found;
    }

    private static String read(String file) throws SQLException {
        try (InputStream in = Migrations.class.getResourceAsStream("/db/" + file)) {
            if (in == null) {
                throw new SQLException("Schema-Datei fehlt im Jar: " + file);
            }
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException failed) {
            throw new SQLException("Schema-Datei nicht lesbar: " + file, failed);
        }
    }
}
