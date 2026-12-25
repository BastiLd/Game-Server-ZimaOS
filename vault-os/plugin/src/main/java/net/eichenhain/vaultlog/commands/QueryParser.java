package net.eichenhain.vaultlog.commands;

import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import net.eichenhain.vaultlog.log.LogQuery;
import net.eichenhain.vaultlog.log.LogQuery.Area;
import net.eichenhain.vaultlog.log.LogQuery.Kind;
import net.eichenhain.vaultlog.log.Spot;

/**
 * Versteht {@code u:Steve t:2h r:10 a:break i:diamond_ore e:stone}. Die Kürzel sind dieselben
 * wie bei CoreProtect, damit Umsteiger nichts neu lernen müssen. (Opus 5.6)
 */
public final class QueryParser {

    /** Ein Tippfehler; {@code key} ist der Schlüssel der Meldung, {@code value} das falsche Stück. */
    public static final class Mistake extends Exception {
        private static final long serialVersionUID = 1L;
        public final String key;
        public final String value;

        Mistake(String key, String value) {
            super(key + ": " + value);
            this.key = key;
            this.value = value;
        }
    }

    static final Map<String, Set<Kind>> ACTIONS = Map.ofEntries(
            Map.entry("block", Kind.BLOCKS),
            Map.entry("break", EnumSet.of(Kind.BREAK, Kind.EXPLOSION)),
            Map.entry("place", EnumSet.of(Kind.PLACE)),
            Map.entry("click", EnumSet.of(Kind.STATE, Kind.OPEN)),
            Map.entry("explosion", EnumSet.of(Kind.EXPLOSION)),
            Map.entry("container", Kind.CONTAINERS),
            Map.entry("take", EnumSet.of(Kind.TAKE, Kind.SPILL)),
            Map.entry("put", EnumSet.of(Kind.PUT)),
            Map.entry("kill", EnumSet.of(Kind.KILL)),
            Map.entry("entity", Kind.ENTITIES),
            Map.entry("chat", EnumSet.of(Kind.CHAT)),
            Map.entry("command", EnumSet.of(Kind.COMMAND)),
            Map.entry("session", EnumSet.of(Kind.SESSION)));

    static final List<String> KEYS = List.of("u:", "t:", "r:", "a:", "i:", "e:");

    private static final Pattern PART = Pattern.compile("(\\d+(?:[.,]\\d+)?)(mo|[smhdwy])");
    private static final Map<String, Long> UNITS = Map.of(
            "s", 1_000L, "m", 60_000L, "h", 3_600_000L, "d", 86_400_000L, "w", 604_800_000L, "mo", 2_592_000_000L,
            "y", 31_536_000_000L);

    private QueryParser() {}

    /**
     * @param args Wörter nach {@code /vl lookup}
     * @param here Standort für {@code r:}, {@code null} in der Konsole
     * @param now jetzt in Epoch-Millisekunden
     * @param isMaterial kennt das Spiel diesen Block, dieses Item oder dieses Wesen?
     */
    public static LogQuery parse(List<String> args, Spot here, long now, Predicate<String> isMaterial) throws Mistake {
        Set<Kind> kinds = EnumSet.noneOf(Kind.class);
        List<String> players = new ArrayList<>();
        List<String> sources = new ArrayList<>();
        List<String> materials = new ArrayList<>();
        List<String> without = new ArrayList<>();
        Area area = null;
        long from = 0;
        long to = now;
        for (String arg : args) {
            int colon = arg.indexOf(':');
            if (colon <= 0) {
                if (!arg.matches("[A-Za-z0-9_.*]{1,17}")) {
                    throw new Mistake("bad-word", arg);
                }
                players.add(arg); // "/vl l Steve" geht auch ohne u:
                continue;
            }
            String key = arg.substring(0, colon).toLowerCase(Locale.ROOT);
            String value = arg.substring(colon + 1);
            if (value.isEmpty()) {
                throw new Mistake("empty-value", key + ":");
            }
            switch (key) {
                case "u", "user", "users", "p" -> {
                    for (String name : value.split(",")) {
                        if (name.startsWith("#")) {
                            sources.add(name.substring(1).toLowerCase(Locale.ROOT));
                        } else {
                            players.add(name);
                        }
                    }
                }
                case "t", "time" -> {
                    String[] range = value.split("-", 2);
                    long older = duration(range[0]);
                    long younger = range.length > 1 ? duration(range[1]) : 0;
                    from = now - Math.max(older, younger);
                    to = now - Math.min(older, younger);
                }
                case "r", "radius" -> area = area(value, here);
                case "a", "action" -> {
                    for (String name : value.toLowerCase(Locale.ROOT).split(",")) {
                        Set<Kind> found = ACTIONS.get(name);
                        if (found == null) {
                            throw new Mistake("bad-action", name);
                        }
                        kinds.addAll(found);
                    }
                }
                case "i", "include", "b", "block", "item" -> materials.addAll(names(value, isMaterial));
                case "e", "exclude" -> {
                    for (String name : value.split(",")) {
                        without.add(name.startsWith("#") ? name.substring(1) : plain(name));
                    }
                }
                default -> throw new Mistake("bad-key", key + ":");
            }
        }
        if (kinds.isEmpty()) {
            kinds.addAll(EnumSet.allOf(Kind.class));
        }
        return new LogQuery(kinds, players, sources, materials, without, area, from, to);
    }

    /** {@code 1h30m}, {@code 2,5h}, {@code 3d}, {@code 2w}. */
    static long duration(String text) throws Mistake {
        String lower = text.toLowerCase(Locale.ROOT);
        Matcher matcher = PART.matcher(lower);
        double total = 0;
        int end = 0;
        while (matcher.find() && matcher.start() == end) {
            total += Double.parseDouble(matcher.group(1).replace(',', '.')) * UNITS.get(matcher.group(2));
            end = matcher.end();
        }
        if (end == 0 || end != lower.length()) {
            throw new Mistake("bad-time", text);
        }
        return (long) total;
    }

    private static Area area(String value, Spot here) throws Mistake {
        if (value.equals("#global") || value.equals("global")) {
            return null;
        }
        if (here == null) {
            throw new Mistake("radius-console", value);
        }
        try {
            int radius = Integer.parseInt(value);
            if (radius < 0 || radius > 1_000) {
                throw new Mistake("bad-radius", value);
            }
            return Area.around(here, radius);
        } catch (NumberFormatException notANumber) {
            throw new Mistake("bad-radius", value);
        }
    }

    private static List<String> names(String value, Predicate<String> isMaterial) throws Mistake {
        List<String> found = new ArrayList<>();
        for (String name : value.split(",")) {
            String plain = plain(name);
            if (!isMaterial.test(plain)) {
                throw new Mistake("bad-material", name);
            }
            found.add(plain);
        }
        return found;
    }

    private static String plain(String name) {
        String lower = name.toLowerCase(Locale.ROOT);
        return lower.startsWith("minecraft:") ? lower.substring("minecraft:".length()) : lower;
    }
}
