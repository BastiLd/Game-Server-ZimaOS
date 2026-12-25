package net.eichenhain.vaultlog.text;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import net.eichenhain.vaultlog.log.LogQuery.Row;
import net.eichenhain.vaultlog.log.Spot;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.event.HoverEvent;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextDecoration;
import net.kyori.adventure.text.minimessage.tag.resolver.Placeholder;
import net.kyori.adventure.text.minimessage.tag.resolver.TagResolver;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Registry;
import org.bukkit.entity.EntityType;

/** Macht aus einem Treffer eine Zeile im Chat, mit Einzelheiten beim Darüberfahren. (Opus 5.6) */
public final class RowText {

    private static final DateTimeFormatter EXACT =
            DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm:ss").withZone(ZoneId.systemDefault());

    private final Messages messages;
    private final long now;

    public RowText(Messages messages, long now) {
        this.messages = messages;
        this.now = now;
    }

    /** @param place {@code true}, wenn der Ort dazugehört, weil die Suche mehrere Blöcke umfasst */
    public Component line(Row row, boolean place) {
        String shown = row.table() == 'b' && row.action() == 2 ? row.after() : row.before();
        Component text = messages.get(
                "row." + row.table() + "." + row.action(),
                Placeholder.component("who", who(row)),
                Placeholder.component("what", what(row, shown)),
                Placeholder.component("item", thing(row.item())),
                Placeholder.unparsed("amount", String.valueOf(row.amount())),
                Placeholder.unparsed("text", spoken(row)));
        if (row.undone()) {
            text = text.decorate(TextDecoration.STRIKETHROUGH);
        }
        Component line = Component.textOfChildren(
                ago(row.at()).color(NamedTextColor.DARK_GRAY), Component.space(), text);
        Spot spot = row.spot();
        if (place && spot != null) {
            line = line.append(Component.text(
                    " " + spot.x() + "/" + spot.y() + "/" + spot.z(), NamedTextColor.DARK_GRAY));
        }
        line = line.hoverEvent(HoverEvent.showText(details(row)));
        if (spot != null) {
            line = line.clickEvent(ClickEvent.runCommand(
                    "/vaultlog tp " + spot.world() + " " + spot.x() + " " + spot.y() + " " + spot.z()));
        }
        return line;
    }

    private Component details(Row row) {
        Component text = Component.text(EXACT.format(Instant.ofEpochMilli(row.at())), NamedTextColor.WHITE);
        if (row.table() == 'b') {
            text = text.appendNewline().append(small("hover.before", value(row.before())))
                    .appendNewline().append(small("hover.after", value(row.after())));
        }
        if (row.undone()) {
            text = text.appendNewline().append(small("hover.undone"));
        }
        Spot spot = row.spot();
        if (spot != null) {
            text = text.appendNewline()
                    .append(Component.text(
                            spot.world() + "  " + spot.x() + " / " + spot.y() + " / " + spot.z(), NamedTextColor.GRAY))
                    .appendNewline().append(small("hover.teleport"));
        }
        return text;
    }

    private Component small(String key, TagResolver... values) {
        return messages.get(key, values).colorIfAbsent(NamedTextColor.GRAY);
    }

    private static TagResolver value(String text) {
        return Placeholder.unparsed("value", text == null ? "" : text);
    }

    private String spoken(Row row) {
        String text = row.text() == null ? "" : row.text();
        return row.table() == 's' && messages.has("leave." + text) ? messages.raw("leave." + text) : text;
    }

    private Component who(Row row) {
        Component source = row.source() == null || row.source().equals("player") ? null : source(row.source());
        if (row.player() == null) {
            return source != null
                    ? source.colorIfAbsent(NamedTextColor.GOLD)
                    : messages.get(row.table() == 'k' ? "who.console" : "source.unknown").color(NamedTextColor.GOLD);
        }
        Component name = Component.text(row.player(), NamedTextColor.AQUA);
        return source == null
                ? name
                : messages.get("who.with", Placeholder.component("player", name), Placeholder.component("source", source));
    }

    private Component source(String source) {
        return messages.has("source." + source) ? messages.get("source." + source) : thing(source);
    }

    private Component what(Row row, String shown) {
        Component thing = thing(shown);
        return row.table() == 'e' && row.text() != null
                ? thing.append(Component.text(" " + row.text(), NamedTextColor.GRAY, TextDecoration.ITALIC))
                : thing;
    }

    /** Name in der Sprache des Spielers, übersetzt vom Spiel selbst. */
    static Component thing(String state) {
        if (state == null) {
            return Component.empty();
        }
        int bracket = state.indexOf('[');
        String key = bracket < 0 ? state : state.substring(0, bracket);
        Material material = Material.matchMaterial(key);
        if (material != null) {
            return Component.translatable(material.translationKey(), NamedTextColor.WHITE);
        }
        NamespacedKey name = NamespacedKey.fromString(key);
        EntityType type = name == null ? null : Registry.ENTITY_TYPE.get(name);
        return type == null
                ? Component.text(key, NamedTextColor.WHITE)
                : Component.translatable(type.translationKey(), NamedTextColor.WHITE);
    }

    /** Wie lange etwas her ist, mit der genauen Uhrzeit beim Darüberfahren. */
    public Component time(long at) {
        return ago(at).color(NamedTextColor.DARK_GRAY).hoverEvent(HoverEvent.showText(
                Component.text(EXACT.format(Instant.ofEpochMilli(at)), NamedTextColor.WHITE)));
    }

    private Component ago(long at) {
        double seconds = Math.max(0, now - at) / 1000.0;
        if (seconds < 60) {
            return ago("s", String.valueOf((int) seconds));
        }
        if (seconds < 3_600) {
            return ago("m", String.valueOf((int) (seconds / 60)));
        }
        if (seconds < 86_400) {
            return ago("h", String.format(Locale.ROOT, "%.1f", seconds / 3_600));
        }
        return ago("d", String.format(Locale.ROOT, "%.1f", seconds / 86_400));
    }

    private Component ago(String unit, String number) {
        return messages.get("ago." + unit, Placeholder.unparsed("n", number));
    }
}
