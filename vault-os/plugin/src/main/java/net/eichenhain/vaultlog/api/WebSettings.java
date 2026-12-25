package net.eichenhain.vaultlog.api;

import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.UnknownHostException;
import java.nio.file.Path;
import org.bukkit.configuration.file.YamlConfiguration;

/**
 * Die Werte aus {@code web.yml}. Sie stehen nicht in {@code config.yml}, weil sie zum Rechner
 * gehören und nicht zum Protokoll. (Opus 5.6)
 *
 * @param address Adresse, auf der gelauscht wird
 * @param gamePort ob Browser auch über den Port des Spiels hereinkommen
 * @param publicUrl Adresse für den Link aus dem Spiel ohne Schrägstrich am Ende, leer für automatisch
 */
public record WebSettings(boolean enabled, String address, int port, boolean gamePort, String publicUrl) {

    public static WebSettings read(Path file) {
        YamlConfiguration yaml = YamlConfiguration.loadConfiguration(file.toFile());
        int port = yaml.getInt("port", 8095);
        String url = yaml.getString("public-url", "").strip();
        return new WebSettings(
                yaml.getBoolean("enabled", true), yaml.getString("address", "127.0.0.1").strip(),
                port < 1 || port > 65_535 ? 8095 : port, yaml.getBoolean("game-port", false),
                url.matches("https?://\\S+") ? url.replaceAll("/+$", "") : "");
    }

    /** Ob die Oberfläche nur auf dem Rechner des Servers selbst erreichbar ist. */
    public boolean local() {
        return !gamePort && loopback();
    }

    /** Wohin sich das Plugin selbst verbindet, um den Webserver zu erreichen. */
    public InetSocketAddress inside() {
        InetSocketAddress own = new InetSocketAddress(address, port);
        return own.isUnresolved() || own.getAddress().isAnyLocalAddress()
                ? new InetSocketAddress(InetAddress.getLoopbackAddress(), port) : own;
    }

    private boolean loopback() {
        try {
            return InetAddress.getByName(address).isLoopbackAddress();
        } catch (UnknownHostException unknown) {
            return false;
        }
    }

    /**
     * Anfang des Links aus dem Spiel.
     *
     * @param joined womit sich die Person auf den Server verbunden hat, darf {@code null} sein
     */
    public String base(InetSocketAddress joined) {
        if (!publicUrl.isEmpty()) {
            return publicUrl;
        }
        String host = local() || joined == null ? "localhost" : joined.getHostString();
        // Manche Clients und Proxys hängen Marken an ("name.\0FML\0") oder einen Punkt.
        int mark = host.indexOf('\0');
        host = (mark < 0 ? host : host.substring(0, mark)).replaceAll("\\.$", "");
        if (!host.matches("[A-Za-z0-9.-]{1,253}|[0-9A-Fa-f:.%]{2,64}")) {
            host = "localhost";
        }
        int open = gamePort && joined != null ? joined.getPort() : port;
        return "http://" + (host.contains(":") ? "[" + host + "]" : host) + ":" + open;
    }
}
