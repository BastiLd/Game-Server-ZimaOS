package net.eichenhain.vaultlog.text;

import java.io.IOException;
import java.io.InputStreamReader;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Properties;
import java.util.Set;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.minimessage.MiniMessage;
import net.kyori.adventure.text.minimessage.tag.resolver.TagResolver;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;

/**
 * Alle Texte im Spiel, auf Deutsch und Englisch. Jede Person sieht die Sprache, die in ihrem
 * Minecraft eingestellt ist; Blöcke, Items und Wesen übersetzt das Spiel selbst. (Opus 5.6)
 */
public final class Messages {

    private static final MiniMessage MINI = MiniMessage.miniMessage();
    private static final Messages GERMAN = new Messages("de");
    private static final Messages ENGLISH = new Messages("en");

    private final Properties texts = new Properties();

    private Messages(String language) {
        try (Reader in = new InputStreamReader(
                Messages.class.getResourceAsStream("/lang/" + language + ".properties"), StandardCharsets.UTF_8)) {
            texts.load(in);
        } catch (IOException | NullPointerException missing) {
            throw new IllegalStateException("Sprachdatei fehlt: " + language, missing);
        }
    }

    public static Messages of(CommandSender sender) {
        return of(sender instanceof Player player ? player.locale() : Locale.getDefault());
    }

    public static Messages of(Locale locale) {
        return locale.getLanguage().equals("de") ? GERMAN : ENGLISH;
    }

    /** Text mit Formatierung; Werte immer über {@code Placeholder.unparsed} oder {@code component}. */
    public Component get(String key, TagResolver... values) {
        return MINI.deserialize(raw(key), values);
    }

    public String raw(String key) {
        String text = texts.getProperty(key);
        return text == null ? key : text;
    }

    public boolean has(String key) {
        return texts.containsKey(key);
    }

    Set<String> keys() {
        return texts.stringPropertyNames();
    }
}
