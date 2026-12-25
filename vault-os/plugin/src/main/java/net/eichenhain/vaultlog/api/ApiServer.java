package net.eichenhain.vaultlog.api;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;
import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.function.IntFunction;
import java.util.function.UnaryOperator;
import java.util.jar.JarEntry;
import java.util.jar.JarFile;
import java.util.logging.Level;
import java.util.logging.Logger;
import java.util.zip.GZIPOutputStream;

/**
 * Der Webserver im Plugin (Entscheidung 12). Er liefert VAULT-OS aus dem Jar und die Daten unter
 * {@code /api}. Wer etwas sehen darf, entscheidet {@link Api}; ohne Anmeldung gibt es hier nur die
 * leere Oberfläche. Er ist Teil von Java, das Plugin bringt nichts Fremdes mit. (Opus 5.6)
 */
public final class ApiServer {

    private static final int BODY = 16_384;
    private static final int AT_ONCE = 64;
    private static final Gson GSON = new GsonBuilder().serializeNulls().disableHtmlEscaping().create();
    private static final Map<String, String> TYPES = Map.ofEntries(
            Map.entry("html", "text/html; charset=utf-8"), Map.entry("js", "text/javascript; charset=utf-8"),
            Map.entry("css", "text/css; charset=utf-8"), Map.entry("json", "application/json"),
            Map.entry("svg", "image/svg+xml"), Map.entry("png", "image/png"), Map.entry("ico", "image/x-icon"),
            Map.entry("woff2", "font/woff2"), Map.entry("woff", "font/woff"), Map.entry("wasm", "application/wasm"),
            Map.entry("webp", "image/webp"), Map.entry("jpg", "image/jpeg"), Map.entry("txt", "text/plain; charset=utf-8"));
    /** Next.js schreibt kleine Skripte direkt in die Seite, darum 'unsafe-inline'; Fremdes lädt nie. */
    private static final String POLICY = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self'"
            + " 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:;"
            + " worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

    /** Eine Datei der Oberfläche, wenn es sich lohnt gepackt. */
    private record Asset(byte[] bytes, boolean packed, String type, boolean forever) {}

    /** Eine Anfrage an {@code /api}. */
    public record Request(
            String method, String path, Map<String, String> query, JsonObject body, String session, boolean active,
            String address) {}

    private final Logger logger;
    private final java.util.function.Function<Request, JsonElement> api;
    private final Map<String, Asset> assets;
    private final Semaphore places = new Semaphore(AT_ONCE);
    private IntFunction<String> guests = port -> null;
    private HttpServer server;
    private ExecutorService workers;

    private ApiServer(
            Logger logger, Map<String, Asset> assets, java.util.function.Function<Request, JsonElement> api) {
        this.logger = logger;
        this.assets = assets;
        this.api = api;
    }

    /**
     * Liest die Oberfläche aus dem Ordner {@code web/} des Jars.
     *
     * @param api beantwortet Anfragen an {@code /api}; wirft {@link ApiError} für Absagen
     */
    public static ApiServer create(
            Logger logger, java.io.File jar, java.util.function.Function<Request, JsonElement> api) throws IOException {
        Map<String, Asset> assets = new HashMap<>();
        try (JarFile file = new JarFile(jar)) {
            for (JarEntry entry : java.util.Collections.list(file.entries())) {
                if (!entry.isDirectory() && entry.getName().startsWith("web/")) {
                    try (InputStream in = file.getInputStream(entry)) {
                        String path = entry.getName().substring(3);
                        assets.put(path, asset(path, in.readAllBytes()));
                    }
                }
            }
        }
        return new ApiServer(logger, assets, api);
    }

    private static Asset asset(String path, byte[] raw) throws IOException {
        String ending = path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        String type = TYPES.getOrDefault(ending, "application/octet-stream");
        boolean text = type.startsWith("text/") || ending.equals("svg") || ending.equals("json") || ending.equals("wasm");
        byte[] packed = text && raw.length > 1_000 ? gzip(raw) : null;
        // Dateien unter _next/static tragen ihren Inhalt im Namen und ändern sich nie.
        return new Asset(packed == null ? raw : packed, packed != null, type, path.startsWith("/_next/static/"));
    }

    private static byte[] gzip(byte[] raw) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream(raw.length / 3);
        try (GZIPOutputStream pack = new GZIPOutputStream(out)) {
            pack.write(raw);
        }
        return out.toByteArray();
    }

    /** Ob das Jar die Oberfläche enthält; ein selbst gebautes ohne Web-Teil hat nur die Daten. */
    public boolean complete() {
        return assets.containsKey("/index.html");
    }

    /**
     * Öffnet den Webserver.
     *
     * @param bindAddress Adresse, an die gebunden wird, zum Beispiel {@code 127.0.0.1}
     * @param port Port
     */
    public void start(String bindAddress, int port) throws IOException {
        server = HttpServer.create(new InetSocketAddress(bindAddress, port), 64);
        workers = Executors.newVirtualThreadPerTaskExecutor();
        server.setExecutor(workers);
        server.createContext("/", this::handle);
        server.start();
    }

    /**
     * Woher Anfragen wirklich kommen, die {@link GamePort} weiterreicht.
     *
     * @param guests Adresse zu einem Port auf diesem Rechner oder {@code null}
     */
    void guests(IntFunction<String> guests) {
        this.guests = guests;
    }

    private String origin(HttpExchange exchange) {
        InetSocketAddress from = exchange.getRemoteAddress();
        boolean inside = from.getAddress().equals(exchange.getLocalAddress().getAddress());
        String guest = inside ? guests.apply(from.getPort()) : null;
        return guest == null ? from.getAddress().getHostAddress() : guest;
    }

    public boolean running() {
        return server != null;
    }

    /** Schließt den Webserver sofort. */
    public void stop() {
        if (server != null) {
            server.stop(0);
            workers.shutdownNow();
            server = null;
        }
    }

    private void handle(HttpExchange exchange) {
        boolean seated = places.tryAcquire();
        try (exchange) {
            Headers out = exchange.getResponseHeaders();
            out.set("X-Content-Type-Options", "nosniff");
            out.set("Referrer-Policy", "no-referrer");
            out.set("X-Frame-Options", "DENY");
            out.set("Cross-Origin-Opener-Policy", "same-origin");
            out.set("Cross-Origin-Resource-Policy", "same-origin");
            if (!seated) {
                json(exchange, 503, new ApiError(503, "busy").body);
                return;
            }
            String path = exchange.getRequestURI().getPath();
            if (path != null && path.startsWith("/api/")) {
                answer(exchange, path);
            } else {
                file(exchange, path == null || path.equals("/") ? "/index.html" : path);
            }
        } catch (IOException gone) {
            // Der Browser hat die Verbindung geschlossen.
        } finally {
            if (seated) {
                places.release();
            }
        }
    }

    private void file(HttpExchange exchange, String path) throws IOException {
        String method = exchange.getRequestMethod();
        Asset asset = assets.get(path);
        if (asset == null || !(method.equals("GET") || method.equals("HEAD"))) {
            send(exchange, asset == null ? 404 : 405, "text/plain; charset=utf-8", new byte[0]);
            return;
        }
        Headers out = exchange.getResponseHeaders();
        out.set("Cache-Control", asset.forever() ? "public, max-age=31536000, immutable" : "no-cache");
        if (asset.type().startsWith("text/html")) {
            out.set("Content-Security-Policy", POLICY);
        }
        byte[] bytes = asset.bytes();
        if (asset.packed()) {
            out.set("Vary", "Accept-Encoding");
            if (accepts(exchange)) {
                out.set("Content-Encoding", "gzip");
            } else {
                try (var in = new java.util.zip.GZIPInputStream(new java.io.ByteArrayInputStream(bytes))) {
                    bytes = in.readAllBytes();
                }
            }
        }
        send(exchange, 200, asset.type(), bytes);
    }

    private static boolean accepts(HttpExchange exchange) {
        String accepted = exchange.getRequestHeaders().getFirst("Accept-Encoding");
        return accepted != null && accepted.contains("gzip");
    }

    private void answer(HttpExchange exchange, String path) throws IOException {
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        try {
            Headers in = exchange.getRequestHeaders();
            // Eine fremde Seite kann diesen Kopf nicht mitschicken, ohne dass der Browser vorher fragt.
            String site = in.getFirst("Sec-Fetch-Site");
            if (!"1".equals(in.getFirst("X-VaultLog")) || (site != null && !site.equals("same-origin"))) {
                throw new ApiError(403, "origin");
            }
            String method = exchange.getRequestMethod();
            if (!method.equals("GET") && !method.equals("POST")) {
                throw new ApiError(405, "method");
            }
            String bearer = in.getFirst("Authorization");
            JsonElement result = api.apply(new Request(
                    method, path.substring(4), query(exchange.getRequestURI().getRawQuery()),
                    method.equals("POST") ? body(exchange) : new JsonObject(),
                    bearer != null && bearer.startsWith("Bearer ") ? bearer.substring(7) : null,
                    !"1".equals(in.getFirst("X-VaultLog-Idle")), origin(exchange)));
            json(exchange, 200, result);
        } catch (ApiError refused) {
            json(exchange, refused.status, refused.body);
        } catch (RuntimeException failed) {
            logger.log(Level.WARNING, "Weboberfläche: " + path, failed);
            json(exchange, 500, new ApiError(500, "failed").body);
        }
    }

    private static JsonObject body(HttpExchange exchange) throws IOException {
        byte[] raw = exchange.getRequestBody().readNBytes(BODY + 1);
        if (raw.length > BODY) {
            throw new ApiError(413, "large");
        }
        try {
            JsonElement parsed = JsonParser.parseString(new String(raw, StandardCharsets.UTF_8));
            return parsed.isJsonObject() ? parsed.getAsJsonObject() : new JsonObject();
        } catch (JsonParseException broken) {
            throw new ApiError(400, "body");
        }
    }

    static Map<String, String> query(String raw) {
        Map<String, String> values = new HashMap<>();
        if (raw != null) {
            UnaryOperator<String> decode = text -> URLDecoder.decode(text, StandardCharsets.UTF_8);
            try {
                for (String part : raw.split("&")) {
                    int equals = part.indexOf('=');
                    if (equals > 0) {
                        values.put(decode.apply(part.substring(0, equals)), decode.apply(part.substring(equals + 1)));
                    }
                }
            } catch (IllegalArgumentException broken) {
                throw new ApiError(400, "query");
            }
        }
        return values;
    }

    private static void json(HttpExchange exchange, int status, JsonElement value) throws IOException {
        byte[] bytes = GSON.toJson(value).getBytes(StandardCharsets.UTF_8);
        if (bytes.length > 2_000 && accepts(exchange)) {
            bytes = gzip(bytes);
            exchange.getResponseHeaders().set("Content-Encoding", "gzip");
        }
        send(exchange, status, "application/json; charset=utf-8", bytes);
    }

    private static void send(HttpExchange exchange, int status, String type, byte[] bytes) throws IOException {
        exchange.getResponseHeaders().set("Content-Type", type);
        if (exchange.getRequestMethod().equals("HEAD")) {
            exchange.getResponseHeaders().set("Content-Length", String.valueOf(bytes.length));
            exchange.sendResponseHeaders(status, -1);
            return;
        }
        exchange.sendResponseHeaders(status, bytes.length == 0 ? -1 : bytes.length);
        if (bytes.length > 0) {
            exchange.getResponseBody().write(bytes);
        }
    }
}
