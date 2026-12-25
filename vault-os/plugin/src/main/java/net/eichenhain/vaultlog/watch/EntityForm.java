package net.eichenhain.vaultlog.watch;

import io.papermc.paper.registry.RegistryAccess;
import io.papermc.paper.registry.RegistryKey;
import java.util.Locale;
import net.eichenhain.vaultlog.log.Spot;
import org.bukkit.Art;
import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.NamespacedKey;
import org.bukkit.Registry;
import org.bukkit.Rotation;
import org.bukkit.World;
import org.bukkit.attribute.Attribute;
import org.bukkit.block.BlockFace;
import org.bukkit.entity.ArmorStand;
import org.bukkit.entity.Entity;
import org.bukkit.entity.EntitySnapshot;
import org.bukkit.entity.Hanging;
import org.bukkit.entity.ItemFrame;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Painting;
import org.bukkit.inventory.ItemStack;

/**
 * Das Abbild eines Wesens als Text, und der Weg zurück. In der ersten Zeile steht der genaue
 * Ort, dahinter das Abbild des Servers. Ihm fehlt bei Rahmen und Bildern die Richtung, darum
 * haben sie eine eigene Form. (Opus 5.6)
 */
public final class EntityForm {

    private static final String AT = "at ";
    private static final String HANGING = "hanging ";

    private EntityForm() {}

    /** {@code null}, wenn sich dieses Wesen nicht festhalten lässt. */
    public static String capture(Entity entity) {
        Location at = entity.getLocation();
        String place = String.format(
                Locale.ROOT, "%s%.4f %.4f %.4f %.2f %.2f%n", AT, at.getX(), at.getY(), at.getZ(), at.getYaw(),
                at.getPitch()).replace("\r", "");
        if (entity instanceof Hanging hanging) {
            String more = switch (hanging) {
                case ItemFrame frame -> frame.isVisible() + " " + frame.isFixed() + " " + frame.getRotation().name();
                case Painting painting -> String.valueOf(arts().getKey(painting.getArt()));
                default -> "";
            };
            return place + HANGING + hanging.getFacing().name() + " " + more;
        }
        EntitySnapshot copy = entity.createSnapshot();
        return copy == null ? null : place + copy.getAsString();
    }

    private static Registry<Art> arts() {
        return RegistryAccess.registryAccess().getRegistry(RegistryKey.PAINTING_VARIANT);
    }

    /**
     * Stellt das Wesen wieder in die Welt.
     *
     * @param spot Ort aus dem Protokoll, falls das Abbild keinen genaueren kennt
     * @param framed Inhalt des Rahmens, sonst {@code null}
     * @return {@code null}, wenn das nicht geht
     */
    public static Entity spawn(World world, Spot spot, String type, String data, ItemStack framed) {
        Location at = new Location(world, spot.x() + 0.5, spot.y(), spot.z() + 0.5);
        String form = data;
        if (data.startsWith(AT)) {
            int end = data.indexOf('\n');
            String[] numbers = data.substring(AT.length(), end).split(" ");
            at = new Location(
                    world, Double.parseDouble(numbers[0]), Double.parseDouble(numbers[1]),
                    Double.parseDouble(numbers[2]), Float.parseFloat(numbers[3]), Float.parseFloat(numbers[4]));
            form = data.substring(end + 1);
        }
        try {
            if (form.startsWith(HANGING)) {
                return hang(world, at, type, form.substring(HANGING.length()).split(" "), framed);
            }
            if (type.equals("painting") || type.endsWith("item_frame")) {
                return null; // Aus VaultLog 0.2.0: Dort fehlte die Richtung.
            }
            Entity entity = Bukkit.getEntityFactory().createEntitySnapshot(form).createEntity(at);
            if (entity instanceof LivingEntity living && !(entity instanceof ArmorStand)) {
                var most = living.getAttribute(Attribute.MAX_HEALTH);
                living.setHealth(most == null ? 1 : most.getValue());
                living.setNoDamageTicks(20);
            }
            entity.setFireTicks(0);
            entity.setFallDistance(0);
            return entity;
        } catch (IllegalArgumentException | IllegalStateException unknown) {
            return null;
        }
    }

    private static Entity hang(World world, Location at, String type, String[] words, ItemStack framed) {
        BlockFace facing = BlockFace.valueOf(words[0]);
        var kind = Registry.ENTITY_TYPE.get(NamespacedKey.minecraft(type));
        if (kind == null || kind.getEntityClass() == null) {
            return null;
        }
        // Große Bilder haben ihre Mitte auf einer Kante. Zu welchem Block sie gehören, zeigt der Versuch.
        for (int step = 0; step < 8; step++) {
            Location block = new Location(
                    world, at.getBlockX() - (step & 1), at.getBlockY() - (step >> 1 & 1),
                    at.getBlockZ() - (step >> 2 & 1));
            Entity entity;
            try {
                entity = world.spawn(block, kind.getEntityClass(), fresh -> {
                    ((Hanging) fresh).setFacingDirection(facing, true);
                    if (fresh instanceof Painting painting) {
                        Art art = arts().get(NamespacedKey.fromString(words[1]));
                        if (art != null) {
                            painting.setArt(art, true);
                        }
                    }
                });
            } catch (IllegalArgumentException noRoom) {
                continue;
            }
            Location now = entity.getLocation();
            if (entity.isValid() && Math.abs(now.getX() - at.getX()) < 0.1 && Math.abs(now.getY() - at.getY()) < 0.1
                    && Math.abs(now.getZ() - at.getZ()) < 0.1) {
                if (entity instanceof ItemFrame frame) {
                    frame.setVisible(Boolean.parseBoolean(words[1]));
                    frame.setFixed(Boolean.parseBoolean(words[2]));
                    if (framed != null) {
                        frame.setItem(framed, false);
                    }
                    frame.setRotation(Rotation.valueOf(words[3]));
                }
                return entity;
            }
            entity.remove();
        }
        return null;
    }
}
