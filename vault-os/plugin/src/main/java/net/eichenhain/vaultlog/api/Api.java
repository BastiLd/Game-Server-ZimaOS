package net.eichenhain.vaultlog.api;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import java.io.IOException;
import java.nio.file.Files;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import net.eichenhain.vaultlog.api.ApiServer.Request;
import net.eichenhain.vaultlog.commands.QueryParser;
import net.eichenhain.vaultlog.log.LogQuery;
import net.eichenhain.vaultlog.log.LogQuery.Area;
import net.eichenhain.vaultlog.log.LogQuery.Kind;
import net.eichenhain.vaultlog.log.Spot;
import net.eichenhain.vaultlog.rollback.RollbackService;
import net.eichenhain.vaultlog.security.AuditLog;
import net.eichenhain.vaultlog.security.SessionGuard;
import net.eichenhain.vaultlog.security.SessionGuard.Staff;
import net.eichenhain.vaultlog.security.TwoFactorService;
import net.eichenhain.vaultlog.storage.ItemCodec;
import net.eichenhain.vaultlog.watch.PlayerListener;
import org.bukkit.World;
import org.bukkit.entity.Player;
import org.bukkit.inventory.ItemStack;
import org.bukkit.plugin.Plugin;

/**
 * Die Antworten der Weboberfläche und die einzige Stelle, an der sie Rechte prüft: Jede Anfrage
 * außer der Anmeldung braucht eine Sitzung und das Recht, das auch der Befehl im Spiel braucht.
 * Angesehenes steht im Audit-Log. Ändern lässt sich von hier aus nichts; ein Zurücksetzen wird nur
 * vorgeschlagen und im Spiel bestätigt. (Opus 5.6)
 */
final class Api {

    static final String WEB = "vaultlog.web";
    private static final String LOOKUP = "vaultlog.lookup";
    private static final String INVENTORY = "vaultlog.inventory";
    private static final String ROLLBACK = "vaultlog.rollback";
    private static final String ADMIN = "vaultlog.admin";
    /** Rechte, die eine Sitzung aus dem Spiel mitnimmt. */
    static final List<String> RIGHTS = List.of(WEB, LOOKUP, INVENTORY, ROLLBACK, ADMIN);

    private static final int PREVIEW = 1_000;
    private static final long DAY = 86_400_000L;

    private final Plugin plugin;
    private final WebReader reader;
    private final LiveView live;
    private final Terrain terrain;
    private final SessionGuard sessions;
    private final TwoFactorService pins;
    private final AuditLog audit;
    private final RollbackService rollbacks;
    private final Predicate<String> isMaterial;
    private final int pinLength;
    private final String salt;

    Api(
            Plugin plugin, WebReader reader, LiveView live, SessionGuard sessions, TwoFactorService pins, AuditLog audit,
            RollbackService rollbacks, Predicate<String> isMaterial, int pinLength, String salt) {
        this.plugin = plugin;
        this.reader = reader;
        this.live = live;
        this.terrain = new Terrain(plugin);
        this.sessions = sessions;
        this.pins = pins;
        this.audit = audit;
        this.rollbacks = rollbacks;
        this.isMaterial = isMaterial;
        this.pinLength = pinLength;
        this.salt = salt;
    }

    static Staff staff(Player player) {
        return new Staff(
                player.getUniqueId(), player.getName(),
                RIGHTS.stream().filter(player::hasPermission).collect(java.util.stream.Collectors.toUnmodifiableSet()));
    }

    JsonElement answer(Request request) {
        String ip = PlayerListener.hash(salt, request.address());
        String route = request.method() + " " + request.path();
        try {
            switch (route) {
                case "POST /login/start" -> {
                    return invitation(request);
                }
                case "POST /login" -> {
                    return login(request, ip);
                }
                default -> {}
            }
            Staff staff = sessions.touch(request.session(), request.active());
            if (staff == null || !staff.rights().contains(WEB)) {
                throw new ApiError(401, "login");
            }
            return switch (route) {
                case "POST /logout" -> {
                    sessions.close(request.session());
                    audit.append(staff.uuid(), "web.logout", null, true, ip);
                    yield new JsonObject();
                }
                case "GET /session" -> session(staff);
                case "GET /server" -> live.server("1".equals(request.query().get("history")));
                case "GET /players" -> reader.read(c -> LogReports.players(c, System.currentTimeMillis()));
                case "GET /online" -> live.online();
                case "GET /sessions" -> {
                    need(staff, LOOKUP);
                    long from = number(request, "from");
                    long to = number(request, "to");
                    audit.viewed(staff.uuid(), "web.presence", null, ip);
                    yield reader.read(c -> LogReports.sessions(c, from, to));
                }
                case "GET /player" -> {
                    need(staff, LOOKUP);
                    UUID player = uuid(request);
                    audit.viewed(staff.uuid(), "web.player", player.toString(), ip);
                    yield found(reader.read(c -> LogReports.dossier(c, player, System.currentTimeMillis())));
                }
                case "GET /chat" -> {
                    need(staff, LOOKUP);
                    UUID player = request.query().containsKey("player") ? uuid(request) : null;
                    long from = number(request, "from");
                    long to = number(request, "to");
                    audit.viewed(staff.uuid(), "web.chat", player == null ? null : player.toString(), ip);
                    yield reader.read(c -> LogReports.chat(
                            c, from, to, player == null ? null : player.toString(), "1".equals(request.query().get("chat")),
                            "1".equals(request.query().get("system"))));
                }
                case "GET /search" -> search(request, staff, ip);
                case "GET /block" -> {
                    need(staff, LOOKUP);
                    Spot spot = new Spot(
                            text(request, "world"), whole(request, "x"), whole(request, "y"), whole(request, "z"));
                    audit.viewed(staff.uuid(), "web.block",
                            spot.world() + " " + spot.x() + "/" + spot.y() + "/" + spot.z(), ip);
                    Set<Kind> kinds = EnumSet.copyOf(Kind.BLOCKS);
                    kinds.addAll(Kind.CONTAINERS);
                    kinds.addAll(Kind.ENTITIES);
                    yield reader.read(c -> LogReports.search(c, new LogQuery(
                            kinds, List.of(), List.of(), List.of(), List.of(), Area.around(spot, 0), 0,
                            System.currentTimeMillis()), 0, 100));
                }
                case "GET /moments" -> {
                    need(staff, INVENTORY);
                    UUID player = uuid(request);
                    yield reader.read(c -> LogReports.moments(c, player));
                }
                case "GET /inventory" -> inventory(request, staff, ip);
                case "GET /map" -> {
                    need(staff, LOOKUP);
                    String world = text(request, "world");
                    long from = number(request, "from");
                    long to = Math.min(number(request, "to"), from + 7 * DAY);
                    audit.viewed(staff.uuid(), "web.map", world, ip);
                    yield reader.read(c -> LogReports.map(c, world, from, to));
                }
                case "GET /terrain" -> terrain(request, staff);
                case "GET /rollback" -> {
                    need(staff, ROLLBACK);
                    JsonObject json = new JsonObject();
                    RollbackService.State state = live.onMain(() -> rollbacks.state(staff.uuid()));
                    json.addProperty("state", state.name().toLowerCase(java.util.Locale.ROOT));
                    json.addProperty("online", live.onMain(() -> plugin.getServer().getPlayer(staff.uuid()) != null));
                    json.add("rows", reader.read(LogReports::rollbacks));
                    yield json;
                }
                case "POST /rollback/preview" -> {
                    need(staff, ROLLBACK);
                    LogQuery query = plan(request.body());
                    audit.append(staff.uuid(), "web.rollback.preview", query.describe(), true, ip);
                    yield reader.read(c -> LogReports.preview(c, query, PREVIEW));
                }
                case "POST /rollback/start" -> start(request, staff, ip);
                case "POST /rollback/undo" -> {
                    need(staff, ROLLBACK);
                    audit.append(staff.uuid(), "web.rollback.undo", null, true, ip);
                    yield live.onMain(() -> {
                        rollbacks.undo(present(staff));
                        return new JsonObject();
                    });
                }
                case "GET /audit" -> {
                    need(staff, ADMIN);
                    yield reader.read(LogReports::audit);
                }
                case "GET /config" -> {
                    need(staff, ADMIN);
                    try {
                        yield new JsonPrimitive(Files.readString(plugin.getDataPath().resolve("config.yml")));
                    } catch (IOException unreadable) {
                        throw new ApiError(404, "missing");
                    }
                }
                case "GET /size" -> reader.read(LogReports::size);
                default -> throw new ApiError(404, "missing");
            };
        } catch (SQLException failed) {
            throw new IllegalStateException(failed);
        }
    }

    // ---- Anmeldung -------------------------------------------------------------------------------------

    private JsonObject invitation(Request request) throws SQLException {
        Staff staff = sessions.invited(string(request.body(), "token"));
        if (staff == null) {
            throw new ApiError(401, "expired");
        }
        JsonObject json = new JsonObject();
        json.addProperty("name", staff.name());
        json.addProperty("uuid", staff.uuid().toString());
        json.addProperty("first", !pins.enrolled(staff.uuid()));
        json.addProperty("pinLength", pinLength);
        return json;
    }

    private JsonObject login(Request request, String ip) throws SQLException {
        String token = string(request.body(), "token");
        String pin = string(request.body(), "pin");
        Staff staff = sessions.invited(token);
        if (staff == null) {
            throw new ApiError(401, "expired");
        }
        if (!pins.enrolled(staff.uuid())) {
            if (!pins.acceptable(pin)) {
                throw new ApiError(400, "weak").with("pinLength", pinLength);
            }
            if (!pins.enroll(staff.uuid(), staff.rights().contains(ADMIN) ? "admin" : "staff", pin)) {
                throw new ApiError(401, "expired");
            }
            audit.append(staff.uuid(), "web.pin", null, true, ip);
        } else {
            switch (pins.verify(staff.uuid(), pin)) {
                case OK -> {}
                case WRONG -> {
                    audit.append(staff.uuid(), "web.login", null, false, ip);
                    throw new ApiError(401, "pin");
                }
                case LOCKED -> {
                    // Weiterraten geht nur mit einem neuen Link, also nur mit dem Minecraft-Konto.
                    sessions.revoke(token);
                    audit.append(staff.uuid(), "web.login", "locked", false, ip);
                    throw new ApiError(429, "locked");
                }
            }
        }
        String session = sessions.open(token);
        if (session == null) {
            throw new ApiError(401, "expired");
        }
        audit.append(staff.uuid(), "web.login", null, true, ip);
        JsonObject json = session(staff);
        json.addProperty("session", session);
        return json;
    }

    private JsonObject session(Staff staff) {
        JsonObject json = new JsonObject();
        json.addProperty("name", staff.name());
        json.addProperty("uuid", staff.uuid().toString());
        json.addProperty("now", System.currentTimeMillis());
        JsonArray rights = new JsonArray();
        staff.rights().stream().sorted().forEach(right -> rights.add(right.substring("vaultlog.".length())));
        json.add("rights", rights);
        return json;
    }

    // ---- Suchen und Ansehen ----------------------------------------------------------------------------

    private JsonElement search(Request request, Staff staff, String ip) {
        need(staff, LOOKUP);
        String text = request.query().getOrDefault("q", "").strip();
        LogQuery query;
        try {
            query = QueryParser.parse(
                    text.isEmpty() ? List.of() : Arrays.asList(text.split("\\s+")), null, System.currentTimeMillis(), isMaterial);
        } catch (QueryParser.Mistake mistake) {
            throw new ApiError(400, "search").with("key", mistake.key).with("value", mistake.value);
        }
        int offset = request.query().containsKey("offset") ? Math.clamp(number(request, "offset"), 0, 100_000) : 0;
        audit.viewed(staff.uuid(), "web.search", text, ip);
        return reader.read(c -> LogReports.search(c, query, offset, 100));
    }

    private JsonElement inventory(Request request, Staff staff, String ip) {
        need(staff, INVENTORY);
        UUID player = uuid(request);
        String moment = text(request, "moment");
        audit.viewed(staff.uuid(), "web.inventory", player.toString(), ip);
        if (moment.equals("live")) {
            return found(live.carried(player));
        }
        long id = number(request, "moment");
        byte[] data = found(reader.read(c -> LogReports.snapshot(c, player, id)));
        return LiveView.items(ItemStack.deserializeItemsFromBytes(ItemCodec.inflate(data)));
    }

    private JsonElement terrain(Request request, Staff staff) {
        need(staff, LOOKUP);
        String name = text(request, "world");
        List<int[]> chunks = new ArrayList<>();
        for (String part : text(request, "chunks").split(";")) {
            String[] xz = part.split(",");
            try {
                int x = Integer.parseInt(xz[0]);
                int z = Integer.parseInt(xz[1]);
                if (Math.abs(x) > 1_875_000 || Math.abs(z) > 1_875_000) {
                    throw new ApiError(400, "query");
                }
                chunks.add(new int[] {x, z});
            } catch (NumberFormatException | ArrayIndexOutOfBoundsException wrong) {
                throw new ApiError(400, "query");
            }
        }
        if (chunks.size() > Terrain.MOST) {
            throw new ApiError(400, "query");
        }
        World world = found(live.onMain(() -> plugin.getServer().getWorld(name)));
        return terrain.read(world, chunks);
    }

    // ---- Zurücksetzen ----------------------------------------------------------------------------------

    private LogQuery plan(JsonObject body) {
        Set<Kind> kinds = EnumSet.noneOf(Kind.class);
        for (JsonElement action : array(body, "actions")) {
            switch (action.getAsString()) {
                case "break" -> kinds.add(Kind.BREAK);
                case "place" -> kinds.add(Kind.PLACE);
                case "state" -> kinds.add(Kind.STATE);
                case "explosion" -> kinds.add(Kind.EXPLOSION);
                case "container" -> kinds.addAll(EnumSet.of(Kind.TAKE, Kind.PUT, Kind.SPILL));
                case "entity" -> kinds.addAll(Kind.ENTITIES);
                default -> throw new ApiError(400, "query");
            }
        }
        List<String> players = new ArrayList<>();
        for (JsonElement name : array(body, "players")) {
            if (!name.getAsString().matches("[A-Za-z0-9_.*]{1,17}")) {
                throw new ApiError(400, "query");
            }
            players.add(name.getAsString());
        }
        Area area = null;
        if (body.has("area") && body.get("area").isJsonObject()) {
            JsonObject box = body.getAsJsonObject("area");
            String world = string(box, "world");
            area = Area.of(
                    new Spot(world, whole(box, "minX"), whole(box, "minY"), whole(box, "minZ")),
                    new Spot(world, whole(box, "maxX"), whole(box, "maxY"), whole(box, "maxZ")));
        }
        long from = whole64(body, "from");
        long to = whole64(body, "to");
        LogQuery query = new LogQuery(kinds, players, List.of(), List.of(), List.of(), area, from, to);
        if (kinds.isEmpty() || players.size() > 50 || from <= 0 || to < from || query.everywhere()) {
            // Wie im Spiel: Ohne Gebiet und ohne Person wäre der ganze Server gemeint.
            throw new ApiError(400, "wide");
        }
        return query;
    }

    /** Startet dieselbe Vorschau wie der Befehl. Ausgeführt wird erst mit {@code /vl confirm} im Spiel. */
    private JsonElement start(Request request, Staff staff, String ip) {
        need(staff, ROLLBACK);
        LogQuery query = plan(request.body());
        audit.append(staff.uuid(), "web.rollback.start", query.describe(), true, ip);
        return live.onMain(() -> {
            Player player = present(staff);
            if (rollbacks.state(staff.uuid()) == RollbackService.State.RUNNING) {
                throw new ApiError(409, "busy");
            }
            long now = System.currentTimeMillis();
            rollbacks.preview(player, query, now, true, false, "VAULT-OS " + query.describe());
            return new JsonObject();
        });
    }

    /** Die angemeldete Person im Spiel, mit den Rechten von jetzt. */
    private Player present(Staff staff) {
        Player player = plugin.getServer().getPlayer(staff.uuid());
        if (player == null) {
            throw new ApiError(409, "offline");
        }
        if (!player.hasPermission(ROLLBACK)) {
            throw new ApiError(403, "right");
        }
        return player;
    }

    // ---- Angaben lesen ---------------------------------------------------------------------------------

    private static void need(Staff staff, String right) {
        if (!staff.rights().contains(right)) {
            throw new ApiError(403, "right").with("right", right);
        }
    }

    private static <T> T found(T value) {
        if (value == null) {
            throw new ApiError(404, "missing");
        }
        return value;
    }

    private static String text(Request request, String name) {
        String value = request.query().get(name);
        if (value == null || value.length() > 4_096) {
            throw new ApiError(400, "query").with("value", name);
        }
        return value;
    }

    private static long number(Request request, String name) {
        try {
            return Long.parseLong(text(request, name));
        } catch (NumberFormatException wrong) {
            throw new ApiError(400, "query").with("value", name);
        }
    }

    private static int whole(Request request, String name) {
        return (int) Math.clamp(number(request, name), -30_000_000, 30_000_000);
    }

    private static UUID uuid(Request request) {
        try {
            return UUID.fromString(text(request, "player"));
        } catch (IllegalArgumentException wrong) {
            throw new ApiError(400, "query").with("value", "player");
        }
    }

    private static String string(JsonObject body, String name) {
        JsonElement value = body.get(name);
        if (value == null || !value.isJsonPrimitive() || value.getAsString().length() > 200) {
            throw new ApiError(400, "body").with("value", name);
        }
        return value.getAsString();
    }

    private static JsonArray array(JsonObject body, String name) {
        JsonElement value = body.get(name);
        if (value == null || value.isJsonNull()) {
            return new JsonArray();
        }
        if (!value.isJsonArray() || value.getAsJsonArray().size() > 100
                || !value.getAsJsonArray().asList().stream().allMatch(JsonElement::isJsonPrimitive)) {
            throw new ApiError(400, "body").with("value", name);
        }
        return value.getAsJsonArray();
    }

    private static long whole64(JsonObject body, String name) {
        try {
            return Long.parseLong(string(body, name));
        } catch (NumberFormatException wrong) {
            throw new ApiError(400, "body").with("value", name);
        }
    }

    private static int whole(JsonObject body, String name) {
        return (int) Math.clamp(whole64(body, name), -30_000_000, 30_000_000);
    }
}
