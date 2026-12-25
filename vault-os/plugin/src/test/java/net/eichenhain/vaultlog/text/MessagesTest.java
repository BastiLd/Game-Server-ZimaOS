package net.eichenhain.vaultlog.text;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Locale;
import java.util.TreeSet;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

class MessagesTest {

    private static final Pattern VALUES = Pattern.compile(
            "<(?!/|red|green|gray|white|yellow|aqua|gold|dark_|bold)[a-z]+>");

    /** Beide Sprachen haben dieselben Texte mit denselben Platzhaltern. */
    @Test
    void languagesMatch() {
        Messages german = Messages.of(Locale.GERMANY);
        Messages english = Messages.of(Locale.FRANCE);
        assertEquals(new TreeSet<>(german.keys()), new TreeSet<>(english.keys()));
        for (String key : german.keys()) {
            assertEquals(values(german.raw(key)), values(english.raw(key)), key);
        }
    }

    private static TreeSet<String> values(String text) {
        return VALUES.matcher(text).results().map(found -> found.group()).collect(Collectors.toCollection(TreeSet::new));
    }
}
