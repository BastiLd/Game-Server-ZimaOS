package net.eichenhain.vaultlog.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.jar.JarEntry;
import java.util.jar.JarOutputStream;
import java.util.logging.Logger;
import net.eichenhain.vaultlog.log.LogEntry;
import net.eichenhain.vaultlog.log.LogEntry.BlockAction;
import net.eichenhain.vaultlog.log.LogEntry.ContainerAction;
import net.eichenhain.vaultlog.log.LogQuery;
import net.eichenhain.vaultlog.log.LogQuery.Area;
import net.eichenhain.vaultlog.log.LogQuery.Kind;
import net.eichenhain.vaultlog.log.Spot;
import net.eichenhain.vaultlog.replay.Track;
import net.eichenhain.vaultlog.storage.Database;
import net.eichenhain.vaultlog.storage.ItemCodec;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** Webserver, Adressen und Abfragen der Weboberfläche, ohne laufendes Spiel. (Opus 5.6) */
class ApiTest {

    private static final long NOW = 1_800_000_000_000L;
    private static final UUID STEVE = new UUID(1, 1);
    private static final UUID ALEX = new UUID(2, 2);

    @TempDir
    Path folder;

    private WebSettings settings(String yaml) throws IOException {
        Path file = folder.resolve("web.yml");
        Files.writeString(file, yaml);
        return WebSettings.read(file);
    }

    @Test
    void theLinkFitsHowThePersonJoined() throws IOException {
        WebSettings home = settings("address: 0.0.0.0\nport: 8123\n");
        assertEquals("http://192.168.1.5:8123", home.base(InetSocketAddress.createUnresolved("192.168.1.5", 25565)));
        assertEquals("http://mc.example.org:8123", home.base(InetSocketAddress.createUnresolved("mc.example.org.", 25565)));
        assertEquals("http://mc.example.org:8123", home.base(InetSocketAddress.createUnresolved("mc.example.org\0FML2\0", 1)));
        assertEquals("http://[fe80::1]:8123", home.base(InetSocketAddress.createUnresolved("fe80::1", 1)));
        assertEquals("http://localhost:8123", home.base(InetSocketAddress.createUnresolved("böse/<x>", 1)));
        assertEquals("http://localhost:8123", home.base(null));
        WebSettings standard = settings("");
        assertTrue(standard.enabled());
        assertTrue(standard.local());
        assertEquals("http://localhost:8095", standard.base(InetSocketAddress.createUnresolved("mc.example.org", 1)));
        WebSettings shared = settings("game-port: true\n");
        assertFalse(shared.local());
        assertEquals("http://mc.example.org:25570", shared.base(InetSocketAddress.createUnresolved("mc.example.org", 25570)));
        assertEquals("http://localhost:8095", shared.base(null));
        assertEquals(new InetSocketAddress("127.0.0.1", 8123), home.inside());
        assertEquals("https://vault.example.org", settings("public-url: https://vault.example.org/\n").base(null));
        assertEquals("http://localhost:8095", settings("public-url: javascript:alert(1)\nport: 99999\n").base(null));
    }

    @Test
    void queryStringsAreDecoded() {
        assertEquals(Map.of("q", "u:Steve t:2h", "leer", ""), ApiServer.query("q=u%3ASteve+t:2h&leer=&ohne&=x"));
        assertEquals(Map.of(), ApiServer.query(null));
        assertEquals("query", assertThrows(ApiError.class, () -> ApiServer.query("q=%zz")).body.get("error").getAsString());
    }

    @Test
    void theServerOnlyServesWhatItShould() throws IOException, InterruptedException {
        Path jar = folder.resolve("test.jar");
        try (JarOutputStream out = new JarOutputStream(Files.newOutputStream(jar))) {
            for (String name : List.of("web/index.html", "web/_next/static/a.js", "plugin.yml")) {
                out.putNextEntry(new JarEntry(name));
                out.write((name + " ".repeat(2_000)).getBytes());
            }
        }
        ApiServer server = ApiServer.create(Logger.getAnonymousLogger(), jar.toFile(), request -> {
            if (request.path().equals("/no")) {
                throw new ApiError(403, "right");
            }
            JsonObject echo = new JsonObject();
            echo.addProperty("session", request.session());
            echo.addProperty("active", request.active());
            echo.add("body", request.body());
            return echo;
        });
        assertTrue(server.complete());
        int port;
        try (ServerSocket free = new ServerSocket(0)) {
            port = free.getLocalPort();
        }
        server.start("127.0.0.1", port);
        String base = "http://127.0.0.1:" + port;
        try (HttpClient client = HttpClient.newHttpClient()) {
            HttpResponse<String> page = ask(client, HttpRequest.newBuilder(URI.create(base + "/")));
            assertEquals(200, page.statusCode());
            assertTrue(page.body().startsWith("web/index.html"));
            assertTrue(page.headers().firstValue("Content-Security-Policy").orElse("").contains("frame-ancestors 'none'"));
            assertEquals("no-cache", page.headers().firstValue("Cache-Control").orElse(""));
            assertTrue(ask(client, HttpRequest.newBuilder(URI.create(base + "/_next/static/a.js")))
                    .headers().firstValue("Cache-Control").orElse("").contains("immutable"));
            for (String path : List.of("/plugin.yml", "/..%2fplugin.yml", "/%2e%2e/plugin.yml", "/web/index.html", "/_next")) {
                assertEquals(404, ask(client, HttpRequest.newBuilder(URI.create(base + path))).statusCode(), path);
            }
            assertEquals(405, ask(client, HttpRequest.newBuilder(URI.create(base + "/")).DELETE()).statusCode());

            assertEquals(403, ask(client, HttpRequest.newBuilder(URI.create(base + "/api/x"))).statusCode(), "ohne Kopf");
            assertEquals(403, ask(client, HttpRequest.newBuilder(URI.create(base + "/api/x")).header("X-VaultLog", "1")
                    .header("Sec-Fetch-Site", "cross-site")).statusCode(), "von einer fremden Seite");
            HttpResponse<String> right = ask(client, HttpRequest.newBuilder(URI.create(base + "/api/x"))
                    .header("X-VaultLog", "1").header("Sec-Fetch-Site", "same-origin").header("Authorization", "Bearer abc")
                    .POST(HttpRequest.BodyPublishers.ofString("{\"a\":1}")));
            assertEquals("{\"session\":\"abc\",\"active\":true,\"body\":{\"a\":1}}", right.body());
            assertEquals("no-store", right.headers().firstValue("Cache-Control").orElse(""));
            assertEquals("{\"error\":\"right\"}", ask(client, HttpRequest.newBuilder(URI.create(base + "/api/no"))
                    .header("X-VaultLog", "1")).body());
            assertEquals(413, ask(client, HttpRequest.newBuilder(URI.create(base + "/api/x")).header("X-VaultLog", "1")
                    .POST(HttpRequest.BodyPublishers.ofString("{\"a\":\"" + "x".repeat(20_000) + "\"}"))).statusCode());
            assertEquals(400, ask(client, HttpRequest.newBuilder(URI.create(base + "/api/x")).header("X-VaultLog", "1")
                    .POST(HttpRequest.BodyPublishers.ofString("{kaputt"))).statusCode());
        } finally {
            server.stop();
        }
        assertFalse(server.running());
    }

    private static HttpResponse<String> ask(HttpClient client, HttpRequest.Builder request)
            throws IOException, InterruptedException {
        return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    @Test
    void reportsMatchWhatWasRecorded() throws SQLException {
        Database database = new Database(ItemCodec.PAPER);
        database.open(folder.resolve("test.db"));
        try {
            Track track = new Track(NOW, "world");
            for (int i = 0; i < 200; i++) {
                track.add(new Track.Point(NOW + i * 250L, i < 100 ? "world" : "world_nether", i * 0.5, 64, 3, 0, 0, 16, "air"));
            }
            database.writeBatch(List.of(
                    join(NOW - 1_000, STEVE, "Steve"), join(NOW, ALEX, "Alex"),
                    block(NOW + 10, STEVE, 1, "stone", "air"), block(NOW + 20, STEVE, 2, "air", "dirt"),
                    block(NOW + 30, ALEX, 40, "stone", "air"),
                    new LogEntry.Container(NOW + 40, ALEX, new Spot("world", 5, 64, 0), "chest", ContainerAction.OPEN, null, null, 0, null),
                    new LogEntry.Chat(NOW + 50, ALEX, "global", "hallo <b>"),
                    new LogEntry.Movement(NOW, STEVE, "world", 250, track.samples(), track.payload()),
                    new LogEntry.Audit(NOW + 55, STEVE, "web.login", null, true, "ab"),
                    new LogEntry.Leave(NOW + 60_000, STEVE, "quit", "vanilla")));
            try (Connection reader = database.openReader()) {
                JsonArray players = LogReports.players(reader, NOW + 100_000);
                assertEquals(2, players.size());
                assertEquals(61_000, person(players, "Steve").get("playtimeMs").getAsLong());
                assertEquals(100_000, person(players, "Alex").get("playtimeMs").getAsLong(), "läuft noch");

                JsonArray sessions = LogReports.sessions(reader, NOW, NOW + 90_000);
                assertEquals(2, sessions.size());
                assertEquals("world_nether", sessions.get(0).getAsJsonObject().get("lastWorld").getAsString());
                assertTrue(sessions.get(1).getAsJsonObject().get("leftAt").isJsonNull());
                assertEquals(1, LogReports.sessions(reader, NOW + 70_000, NOW + 90_000).size());

                JsonObject chat = LogReports.chat(reader, NOW - 5_000, NOW + 90_000, null, true, true);
                assertEquals(List.of("join", "join", "chat", "leave"), column(chat.getAsJsonArray("rows"), "kind"));
                assertEquals(1, LogReports.chat(reader, 0, NOW * 2, ALEX.toString(), true, false).getAsJsonArray("rows").size());
                assertEquals(0, LogReports.chat(reader, 0, NOW * 2, null, false, false).getAsJsonArray("rows").size());

                JsonObject steve = LogReports.dossier(reader, STEVE, NOW + 100_000);
                assertEquals(1, steve.getAsJsonObject("figures").get("mined").getAsInt());
                assertEquals(1, steve.getAsJsonObject("figures").get("placed").getAsInt());
                assertEquals(0, steve.getAsJsonObject("figures").get("deaths").getAsInt());
                assertNull(LogReports.dossier(reader, new UUID(9, 9), NOW));

                JsonObject map = LogReports.map(reader, "world", NOW - 1, NOW + 90_000);
                JsonArray way = map.getAsJsonObject("tracks").getAsJsonArray(STEVE.toString());
                assertTrue(way.size() > 20 && way.size() < 40, "ein Punkt alle zwei Blöcke: " + way.size());
                assertTrue(way.get(way.size() - 1).isJsonNull(), "in den Nether gegangen");
                JsonArray nether = LogReports.map(reader, "world_nether", NOW - 1, NOW + 90_000)
                        .getAsJsonObject("tracks").getAsJsonArray(STEVE.toString());
                assertTrue(nether.get(nether.size() - 1).isJsonNull(), "vom Server gegangen");
                assertEquals(NOW + 60_000, nether.get(nether.size() - 2).getAsJsonArray().get(0).getAsLong());
                assertEquals(99.5, nether.get(nether.size() - 2).getAsJsonArray().get(1).getAsDouble());
                assertFalse(map.get("more").getAsBoolean());
                assertEquals(2, map.getAsJsonArray("places").size());
                assertEquals("Alex", map.getAsJsonArray("containers").get(0).getAsJsonObject().get("names").getAsString());
                assertEquals(0, LogReports.map(reader, "world_the_end", 0, NOW * 2).getAsJsonArray("places").size());

                LogQuery query = new LogQuery(
                        EnumSet.of(Kind.BREAK, Kind.PLACE), List.of("Steve"), List.of(), List.of(), List.of(),
                        Area.around(new Spot("world", 0, 64, 0), 10), NOW, NOW + 100);
                JsonObject preview = LogReports.preview(reader, query, 1);
                assertEquals(2, preview.get("total").getAsInt());
                assertEquals(1, preview.getAsJsonArray("rows").size());
                assertEquals(1, preview.get("chunks").getAsInt());

                JsonObject audit = LogReports.audit(reader).get(0).getAsJsonObject();
                assertEquals("Steve", audit.get("actor").getAsString());
                assertEquals(new JsonPrimitive(true), audit.get("web"));
                assertEquals(3, LogReports.size(reader).get("blocks").getAsInt());
                assertEquals(0, LogReports.moments(reader, STEVE).size());
                assertNull(LogReports.snapshot(reader, STEVE, 1));
            }
        } finally {
            database.close();
        }
    }

    private static List<String> column(JsonArray rows, String name) {
        List<String> values = new ArrayList<>();
        rows.forEach(row -> values.add(row.getAsJsonObject().get(name).getAsString()));
        return values;
    }

    private static JsonObject person(JsonArray players, String name) {
        return players.asList().stream().map(one -> one.getAsJsonObject())
                .filter(one -> one.get("name").getAsString().equals(name)).findFirst().orElseThrow();
    }

    private static LogEntry.Join join(long at, UUID id, String name) {
        return new LogEntry.Join(at, id, name, false, "0".repeat(64), "1.21.4", "world", 0.5, 64, -0.5);
    }

    private static LogEntry.BlockChange block(long at, UUID who, int x, String before, String after) {
        return new LogEntry.BlockChange(
                at, who, new Spot("world", x, 64, 0), after.equals("air") ? BlockAction.BREAK : BlockAction.PLACE,
                before, after, "player", null, null);
    }

    @Test
    void theServerIsCalledWhatItsListEntrySays() {
        assertEquals("Mein Server", LiveView.nameOf("Mein Server", "A Minecraft Server"));
        assertEquals("A Minecraft Server", LiveView.nameOf("EICHENHAIN", "A Minecraft Server\nzweite Zeile"));
        assertEquals("Minecraft-Server", LiveView.nameOf("", "  "));
    }
}
