package net.eichenhain.vaultlog.commands;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import net.eichenhain.vaultlog.log.LogQuery;
import net.eichenhain.vaultlog.log.LogQuery.Area;
import net.eichenhain.vaultlog.log.LogQuery.Kind;
import net.eichenhain.vaultlog.log.Spot;
import org.junit.jupiter.api.Test;

class QueryParserTest {

    private static final long NOW = 1_800_000_000_000L;
    private static final long HOUR = 3_600_000L;
    private static final Spot HERE = new Spot("world", 10, 64, -10);

    private static LogQuery parse(String text) throws QueryParser.Mistake {
        return QueryParser.parse(List.of(text.split(" ")), HERE, NOW, Set.of("stone", "diamond_ore")::contains);
    }

    private static String mistake(String text) {
        return assertThrows(QueryParser.Mistake.class, () -> parse(text)).key;
    }

    @Test
    void allFilters() throws QueryParser.Mistake {
        LogQuery query = parse("u:Steve,#tnt t:2h r:5 a:break,put i:minecraft:Diamond_Ore e:dirt,#fire");
        assertEquals(List.of("Steve"), query.players());
        assertEquals(List.of("tnt"), query.sources());
        assertEquals(NOW - 2 * HOUR, query.fromAt());
        assertEquals(NOW, query.toAt());
        assertEquals(new Area("world", 5, 59, -15, 15, 69, -5), query.area());
        assertEquals(EnumSet.of(Kind.BREAK, Kind.EXPLOSION, Kind.PUT), query.kinds());
        assertEquals(List.of("diamond_ore"), query.materials());
        assertEquals(List.of("dirt", "fire"), query.without());
    }

    @Test
    void times() throws QueryParser.Mistake {
        assertEquals(36 * HOUR, QueryParser.duration("1d12h"));
        assertEquals(5 * HOUR / 2, QueryParser.duration("2,5h"));
        assertEquals(30 * 24 * HOUR, QueryParser.duration("1mo"));
        assertEquals(90_000, QueryParser.duration("1m30s"));
        LogQuery range = parse("t:3h-1h");
        assertEquals(NOW - 3 * HOUR, range.fromAt());
        assertEquals(NOW - HOUR, range.toAt());
        assertEquals(range, parse("t:1h-3h"));
    }

    @Test
    void shortForms() throws QueryParser.Mistake {
        assertEquals(List.of("Steve"), parse("Steve").players());
        assertEquals(EnumSet.allOf(Kind.class), parse("Steve").kinds());
        assertNull(parse("r:#global").area());
    }

    @Test
    void theWholeServerIsNeverMeantByAccident() throws QueryParser.Mistake {
        assertTrue(parse("t:2h").everywhere());
        assertTrue(parse("u:* t:2h").everywhere());
        assertTrue(parse("u:Steve,* t:2h").everywhere());
        assertFalse(parse("u:Steve t:2h").everywhere());
        assertFalse(parse("u:#creeper t:2h").everywhere());
        assertFalse(parse("u:* t:2h r:10").everywhere());
    }

    @Test
    void mistakesSayWhatIsWrong() {
        assertEquals("bad-time", mistake("t:banane"));
        assertEquals("bad-time", mistake("t:2h!"));
        assertEquals("empty-value", mistake("u:"));
        assertEquals("bad-key", mistake("q:1"));
        assertEquals("bad-action", mistake("a:fliegen"));
        assertEquals("bad-material", mistake("i:quatsch"));
        assertEquals("bad-radius", mistake("r:-1"));
        assertEquals("bad-radius", mistake("r:99999"));
        assertEquals("radius-console", assertThrows(
                QueryParser.Mistake.class, () -> QueryParser.parse(List.of("r:5"), null, NOW, name -> true)).key);
    }
}
