package net.eichenhain.vaultlog.watch;

import io.papermc.paper.event.player.PlayerItemFrameChangeEvent;
import java.util.UUID;
import java.util.function.Consumer;
import net.eichenhain.vaultlog.log.LogEntry;
import net.eichenhain.vaultlog.log.LogEntry.EntityAction;
import net.eichenhain.vaultlog.log.Spot;
import net.eichenhain.vaultlog.watch.CauseTracker.Cause;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.bukkit.entity.ArmorStand;
import org.bukkit.entity.EnderCrystal;
import org.bukkit.entity.Enemy;
import org.bukkit.entity.Entity;
import org.bukkit.entity.EntitySnapshot;
import org.bukkit.entity.ItemFrame;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.entity.minecart.ExplosiveMinecart;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.entity.EntityDamageByEntityEvent;
import org.bukkit.event.entity.EntityDamageEvent;
import org.bukkit.event.entity.EntityDeathEvent;
import org.bukkit.event.entity.EntityPlaceEvent;
import org.bukkit.event.hanging.HangingBreakByEntityEvent;
import org.bukkit.event.hanging.HangingBreakEvent;
import org.bukkit.event.hanging.HangingPlaceEvent;
import org.bukkit.event.player.PlayerArmorStandManipulateEvent;
import org.bukkit.event.vehicle.VehicleDestroyEvent;
import org.bukkit.inventory.ItemStack;

/**
 * Tiere, Dorfbewohner, Rahmen, Rüstungsständer, Fahrzeuge und getötete Spieler. Monster ohne
 * Namen fehlen absichtlich: Eine einzige Monsterfarm wäre sonst das halbe Protokoll. (Opus 5.6)
 */
public final class EntityListener implements Listener {

    private final Consumer<LogEntry> log;
    private final BlockListener blocks;
    private final CauseTracker causes;

    public EntityListener(Consumer<LogEntry> log, BlockListener blocks, CauseTracker causes) {
        this.log = log;
        this.blocks = blocks;
        this.causes = causes;
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onDeath(EntityDeathEvent event) {
        LivingEntity dead = event.getEntity();
        if (dead instanceof Enemy && dead.customName() == null) {
            return;
        }
        EntityDamageEvent last = dead.getLastDamageCause();
        UUID who = dead.getKiller() == null ? null : dead.getKiller().getUniqueId();
        String source = who == null ? "unknown" : "player";
        if (who == null && last instanceof EntityDamageByEntityEvent hit) {
            who = blocks.personBehind(hit.getDamager());
            source = hit.getDamager().getType().getKey().getKey();
        } else if (who == null && last != null) {
            source = last.getCause().name().toLowerCase(java.util.Locale.ROOT);
        }
        EntityAction action = dead instanceof ArmorStand ? EntityAction.BREAK : EntityAction.KILL;
        add(dead, action, who, source, null, !(dead instanceof Player));
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onDamage(EntityDamageByEntityEvent event) {
        Entity hit = event.getEntity();
        if (hit instanceof EnderCrystal || hit instanceof ExplosiveMinecart) {
            UUID who = blocks.personBehind(event.getDamager());
            if (who != null) {
                causes.mark(hit.getUniqueId(), who, "player");
            }
        }
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onPlace(EntityPlaceEvent event) {
        add(event.getEntity(), EntityAction.PLACE, id(event.getPlayer()), "player", null, false);
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onHang(HangingPlaceEvent event) {
        add(event.getEntity(), EntityAction.PLACE, id(event.getPlayer()), "player", null, false);
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onUnhang(HangingBreakEvent event) {
        UUID who = null;
        String source = event.getCause().name().toLowerCase(java.util.Locale.ROOT);
        if (event instanceof HangingBreakByEntityEvent by && by.getRemover() != null) {
            who = blocks.personBehind(by.getRemover());
            source = by.getRemover() instanceof Player ? "player" : by.getRemover().getType().getKey().getKey();
        } else {
            Cause cause = causes.near(Spot.of(event.getEntity().getLocation()));
            if (cause != null) {
                who = cause.player();
                source = cause.source();
            }
        }
        ItemStack framed = event.getEntity() instanceof ItemFrame frame ? copy(frame.getItem()) : null;
        add(event.getEntity(), EntityAction.BREAK, who, source, framed, true);
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onFrame(PlayerItemFrameChangeEvent event) {
        EntityAction action = switch (event.getAction()) {
            case PLACE -> EntityAction.PUT;
            case REMOVE -> EntityAction.TAKE;
            case ROTATE -> EntityAction.ROTATE;
        };
        add(event.getItemFrame(), action, id(event.getPlayer()), "player", copy(event.getItemStack()), false);
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onStand(PlayerArmorStandManipulateEvent event) {
        ItemStack taken = copy(event.getArmorStandItem());
        ItemStack given = copy(event.getPlayerItem());
        UUID who = id(event.getPlayer());
        if (taken != null) {
            add(event.getRightClicked(), EntityAction.TAKE, who, "player", taken, false);
        }
        if (given != null) {
            add(event.getRightClicked(), EntityAction.PUT, who, "player", given, false);
        }
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onVehicle(VehicleDestroyEvent event) {
        Entity attacker = event.getAttacker();
        UUID who = attacker == null ? null : blocks.personBehind(attacker);
        String source = attacker == null ? "unknown"
                : attacker instanceof Player ? "player" : attacker.getType().getKey().getKey();
        add(event.getVehicle(), EntityAction.BREAK, who, source, null, true);
    }

    private void add(Entity entity, EntityAction action, UUID who, String source, ItemStack item, boolean snapshot) {
        String name = entity instanceof Player player ? player.getName()
                : entity.customName() == null ? null
                : PlainTextComponentSerializer.plainText().serialize(entity.customName());
        if (name != null && name.length() > 128) {
            name = name.substring(0, 128);
        }
        String data = null;
        if (snapshot) {
            EntitySnapshot copy = entity.createSnapshot();
            data = copy == null ? null : copy.getAsString();
        }
        log.accept(new LogEntry.EntityChange(
                System.currentTimeMillis(), who, Spot.of(entity.getLocation()), action,
                entity.getType().getKey().getKey(), name, item, source, data));
    }

    private static UUID id(Player player) {
        return player == null ? null : player.getUniqueId();
    }

    private static ItemStack copy(ItemStack item) {
        return item == null || item.isEmpty() ? null : item.clone();
    }
}
