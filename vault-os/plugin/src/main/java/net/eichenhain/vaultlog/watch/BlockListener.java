package net.eichenhain.vaultlog.watch;

import com.destroystokyo.paper.event.block.BlockDestroyEvent;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import net.eichenhain.vaultlog.log.LogEntry.BlockAction;
import net.eichenhain.vaultlog.log.Spot;
import net.eichenhain.vaultlog.watch.CauseTracker.Cause;
import org.bukkit.ExplosionResult;
import org.bukkit.Material;
import org.bukkit.Tag;
import org.bukkit.block.Block;
import org.bukkit.block.BlockFace;
import org.bukkit.block.BlockState;
import org.bukkit.block.Container;
import org.bukkit.block.data.type.Dispenser;
import org.bukkit.entity.Creeper;
import org.bukkit.entity.Entity;
import org.bukkit.entity.FallingBlock;
import org.bukkit.entity.Player;
import org.bukkit.entity.Projectile;
import org.bukkit.entity.Sheep;
import org.bukkit.entity.TNTPrimed;
import org.bukkit.entity.Tameable;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.block.BlockBurnEvent;
import org.bukkit.event.block.BlockDispenseEvent;
import org.bukkit.event.block.BlockExplodeEvent;
import org.bukkit.event.block.BlockFertilizeEvent;
import org.bukkit.event.block.BlockFormEvent;
import org.bukkit.event.block.BlockFromToEvent;
import org.bukkit.event.block.BlockIgniteEvent;
import org.bukkit.event.block.BlockMultiPlaceEvent;
import org.bukkit.event.block.BlockPistonExtendEvent;
import org.bukkit.event.block.BlockPistonRetractEvent;
import org.bukkit.event.block.BlockPlaceEvent;
import org.bukkit.event.block.BlockSpreadEvent;
import org.bukkit.event.block.LeavesDecayEvent;
import org.bukkit.event.block.SignChangeEvent;
import org.bukkit.event.block.SpongeAbsorbEvent;
import org.bukkit.event.block.TNTPrimeEvent;
import org.bukkit.event.entity.EntityChangeBlockEvent;
import org.bukkit.event.entity.EntityExplodeEvent;
import org.bukkit.event.entity.EntitySpawnEvent;
import org.bukkit.event.player.PlayerBucketEmptyEvent;
import org.bukkit.event.player.PlayerBucketFillEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.world.PortalCreateEvent;
import org.bukkit.event.world.StructureGrowEvent;

/**
 * Alles, was Blöcke verändert. Hört als Letzter zu ({@code MONITOR}) und nur auf Ereignisse, die
 * kein anderes Plugin abgebrochen hat. (Opus 5.6)
 */
public final class BlockListener implements Listener {

    /** Kolben und Kobble-Generatoren laufen im Kreis: dieselbe Änderung höchstens alle 5 Minuten. */
    private static final long REPEAT_MS = 300_000;

    private final BlockWatch watch;
    private final CauseTracker causes;
    private final Map<Long, Long> repeats = new LinkedHashMap<>(256, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<Long, Long> eldest) {
            return size() > 50_000;
        }
    };

    public BlockListener(BlockWatch watch, CauseTracker causes) {
        this.watch = watch;
        this.causes = causes;
    }

    // ---- Spieler ------------------------------------------------------------------------------

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onBreak(BlockBreakEvent event) {
        byPlayer(event.getBlock(), BlockAction.BREAK, event.getPlayer(), CauseTracker.SHORT);
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onPlace(BlockPlaceEvent event) {
        if (!event.canBuild()) {
            return;
        }
        UUID player = event.getPlayer().getUniqueId();
        List<BlockState> before = event instanceof BlockMultiPlaceEvent multi
                ? multi.getReplacedBlockStates()
                : List.of(event.getBlockReplacedState());
        Material placed = event.getBlockPlaced().getType();
        for (BlockState state : before) {
            watch.changed(state, BlockAction.PLACE, player, "player");
            causes.mark(Spot.of(state.getBlock()), player, placed == Material.TNT ? "tnt" : "player",
                    lasting(placed) ? CauseTracker.LONG : CauseTracker.SHORT);
        }
    }

    private static boolean lasting(Material placed) {
        return placed == Material.TNT || placed == Material.FIRE || placed == Material.SOUL_FIRE;
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onBucketEmpty(PlayerBucketEmptyEvent event) {
        byPlayer(event.getBlock(), BlockAction.PLACE, event.getPlayer(), CauseTracker.LONG);
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onBucketFill(PlayerBucketFillEvent event) {
        byPlayer(event.getBlock(), BlockAction.BREAK, event.getPlayer(), CauseTracker.SHORT);
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onSign(SignChangeEvent event) {
        byPlayer(event.getBlock(), BlockAction.STATE, event.getPlayer(), CauseTracker.SHORT);
    }

    /** Türen, Hebel, Beete, Plattenspieler, Kerzen …: Was sich dadurch ändert, zeigt der Vergleich. */
    @EventHandler(priority = EventPriority.MONITOR)
    public void onInteract(PlayerInteractEvent event) {
        Block block = event.getClickedBlock();
        if (block == null || event.useInteractedBlock() == org.bukkit.event.Event.Result.DENY) {
            return;
        }
        if (event.getAction() == Action.PHYSICAL) {
            // Druckplatten stehen sonst bei jedem Schritt im Protokoll. Die Spur bleibt für TNT.
            causes.mark(Spot.of(block), event.getPlayer().getUniqueId(), "player", CauseTracker.SHORT);
            return;
        }
        if (event.getAction() != Action.RIGHT_CLICK_BLOCK) {
            return;
        }
        causes.mark(Spot.of(block), event.getPlayer().getUniqueId(), "player", CauseTracker.SHORT);
        if (isPlainContainer(block)) {
            return; // Den Inhalt verfolgt ContainerWatch genauer.
        }
        watch.expect(block, BlockAction.STATE, event.getPlayer().getUniqueId(), "player");
    }

    private static boolean isPlainContainer(Block block) {
        return switch (block.getType()) {
            case CHEST, TRAPPED_CHEST, BARREL, HOPPER, DISPENSER, DROPPER, FURNACE, BLAST_FURNACE, SMOKER,
                    BREWING_STAND, ENDER_CHEST -> true;
            default -> Tag.SHULKER_BOXES.isTagged(block.getType()) || block.getState(false) instanceof Container;
        };
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onFertilize(BlockFertilizeEvent event) {
        Player player = event.getPlayer();
        grown(event.getBlocks(), player == null ? null : player.getUniqueId(), "bonemeal");
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onGrow(StructureGrowEvent event) {
        if (event.isFromBonemeal() && event.getPlayer() != null) {
            return; // Kommt gleich noch einmal als BlockFertilizeEvent.
        }
        grown(event.getBlocks(), event.getPlayer() == null ? null : event.getPlayer().getUniqueId(), "growth");
    }

    /** {@code blocks} sind die neuen Zustände; in der Welt steht noch das Alte. */
    private void grown(List<BlockState> blocks, UUID player, String source) {
        for (BlockState state : blocks) {
            watch.expect(state.getBlock(), BlockAction.PLACE, player, source);
        }
    }

    private void byPlayer(Block block, BlockAction action, Player player, int ticks) {
        UUID id = player.getUniqueId();
        watch.expect(block, action, id, "player");
        causes.mark(Spot.of(block), id, "player", ticks);
    }

    // ---- Kettenreaktionen ---------------------------------------------------------------------

    /** Fackeln, zweite Türhälften, Pflanzen: fallen, weil sich daneben etwas geändert hat. */
    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onDestroy(BlockDestroyEvent event) {
        if (Tag.FIRE.isTagged(event.getBlock().getType())) {
            return; // Nur eine Flamme, die ausgeht. Was sie verbrannte, steht schon im Protokoll.
        }
        Spot spot = Spot.of(event.getBlock());
        Cause cause = causes.near(spot);
        if (cause == null) {
            watch.expect(event.getBlock(), BlockAction.BREAK, null, "physics");
            return;
        }
        watch.expect(event.getBlock(), BlockAction.BREAK, cause.player(), cause.source());
        causes.mark(spot, cause.player(), cause.source(), CauseTracker.SHORT);
    }

    /** Flüssigkeiten stehen nur im Protokoll, wenn jemand sie ausgelöst hat. */
    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onFlow(BlockFromToEvent event) {
        Block to = event.getToBlock();
        Cause cause = causes.at(Spot.of(event.getBlock()));
        if (cause == null) {
            cause = causes.at(Spot.of(to));
        }
        if (cause == null) {
            return;
        }
        String source = switch (event.getBlock().getType()) {
            case LAVA -> "lava";
            case DRAGON_EGG -> "dragon_egg";
            default -> "water";
        };
        if (to.getBlockData() instanceof org.bukkit.block.data.Levelled) {
            // Schon nass: Nur die Spur wandert weiter, der Pegel ist keine Meldung wert.
            causes.mark(Spot.of(to), cause.player(), source, CauseTracker.LONG);
            return;
        }
        // Ein Eimer Wasser füllt schnell hundert Blöcke Luft. Das steht nicht im Protokoll, denn mit
        // der Quelle verschwindet auch der Rest. Lava ist langsam und richtet mehr an.
        if (!to.isEmpty() || source.equals("lava")) {
            watch.expect(to, to.isEmpty() ? BlockAction.PLACE : BlockAction.BREAK, cause.player(), source);
        }
        causes.mark(Spot.of(to), cause.player(), source, CauseTracker.LONG);
    }

    /** Lava trifft Wasser. Ein Kobble-Generator meldet sich nur alle paar Minuten. */
    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onForm(BlockFormEvent event) {
        Cause cause = causes.near(Spot.of(event.getBlock()));
        if (cause == null || cause.player() == null || repeated(event.getBlock(), event.getNewState().getType())) {
            return;
        }
        watch.expect(event.getBlock(), BlockAction.PLACE, cause.player(), "form");
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onIgnite(BlockIgniteEvent event) {
        Spot spot = Spot.of(event.getBlock());
        Player player = event.getPlayer();
        UUID who = player == null ? null : player.getUniqueId();
        if (who == null && event.getIgnitingEntity() != null) {
            who = personBehind(event.getIgnitingEntity());
        }
        if (who == null && event.getIgnitingBlock() != null) {
            Cause cause = causes.at(Spot.of(event.getIgnitingBlock()));
            who = cause == null ? null : cause.player();
        }
        causes.mark(spot, who, "fire", CauseTracker.LONG);
        if (who != null && event.getCause() != BlockIgniteEvent.IgniteCause.SPREAD) {
            watch.expect(event.getBlock(), BlockAction.PLACE, who, "fire");
        }
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onSpread(BlockSpreadEvent event) {
        if (Tag.FIRE.isTagged(event.getNewState().getType())) {
            Cause cause = causes.at(Spot.of(event.getSource()));
            causes.mark(Spot.of(event.getBlock()), cause == null ? null : cause.player(), "fire", CauseTracker.LONG);
        }
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onBurn(BlockBurnEvent event) {
        Spot spot = Spot.of(event.getBlock());
        Cause cause = event.getIgnitingBlock() == null
                ? causes.near(spot)
                : causes.at(Spot.of(event.getIgnitingBlock()));
        UUID who = cause == null ? null : cause.player();
        // Steht dort schon Feuer, erlischt es nur, siehe onDestroy.
        if (!Tag.FIRE.isTagged(event.getBlock().getType())) {
            watch.expect(event.getBlock(), BlockAction.BREAK, who, "fire");
        }
        causes.mark(spot, who, "fire", CauseTracker.LONG);
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onDecay(LeavesDecayEvent event) {
        watch.expect(event.getBlock(), BlockAction.BREAK, null, "decay");
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onSponge(SpongeAbsorbEvent event) {
        Cause cause = causes.near(Spot.of(event.getBlock()));
        for (BlockState state : event.getBlocks()) {
            watch.expect(state.getBlock(), BlockAction.BREAK, cause == null ? null : cause.player(), "sponge");
        }
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onPortal(PortalCreateEvent event) {
        UUID who = event.getEntity() == null ? null : personBehind(event.getEntity());
        if (event.getReason() != PortalCreateEvent.CreateReason.END_PLATFORM) {
            grown(event.getBlocks(), who, "portal");
        }
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onDispense(BlockDispenseEvent event) {
        if (event.getBlock().getBlockData() instanceof Dispenser dispenser
                && event.getBlock().getType() == Material.DISPENSER) {
            Block target = event.getBlock().getRelative(dispenser.getFacing());
            Cause cause = causes.near(Spot.of(event.getBlock()));
            UUID who = cause == null ? null : cause.player();
            watch.expect(target, BlockAction.PLACE, who, "dispenser");
            causes.mark(Spot.of(target), who, "dispenser", CauseTracker.LONG);
        }
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onExtend(BlockPistonExtendEvent event) {
        piston(event.getBlock(), event.getBlocks(), event.getDirection());
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onRetract(BlockPistonRetractEvent event) {
        piston(event.getBlock(), event.getBlocks(), event.getDirection());
    }

    private void piston(Block piston, List<Block> moved, BlockFace direction) {
        if (moved.isEmpty() || repeated(piston, moved.getFirst().getType())) {
            return;
        }
        Cause cause = causes.near(Spot.of(piston));
        UUID who = cause == null ? null : cause.player();
        // Während der Fahrt steht dort "moving_piston"; nach drei Ticks liegt der Block am Ziel.
        for (Block block : moved) {
            Block target = block.getRelative(direction);
            watch.later(block, BlockAction.STATE, who, "piston", 4);
            watch.later(target, BlockAction.STATE, who, "piston", 4);
        }
    }

    private boolean repeated(Block block, Material material) {
        long key = Spot.of(block).hashCode() * 31L * 1_000_003L + material.ordinal();
        long now = System.currentTimeMillis();
        Long last = repeats.get(key);
        if (last != null && now - last < REPEAT_MS) {
            return true;
        }
        repeats.put(key, now);
        return false;
    }

    // ---- TNT, Creeper und andere Wesen --------------------------------------------------------

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onPrime(TNTPrimeEvent event) {
        Spot spot = Spot.of(event.getBlock());
        UUID who = event.getPrimingEntity() == null ? null : personBehind(event.getPrimingEntity());
        if (who == null) {
            Cause cause = causes.near(spot);
            who = cause == null ? null : cause.player();
        }
        watch.expect(event.getBlock(), BlockAction.EXPLOSION, who, "player");
        causes.mark(spot, who, "tnt", CauseTracker.SHORT);
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onSpawn(EntitySpawnEvent event) {
        if (event.getEntity() instanceof TNTPrimed tnt) {
            Cause cause = causes.at(Spot.of(event.getLocation()));
            UUID who = tnt.getSource() == null ? null : personBehind(tnt.getSource());
            if (who == null && cause != null) {
                who = cause.player();
            }
            causes.mark(tnt.getUniqueId(), who, "tnt");
        }
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onEntityExplode(EntityExplodeEvent event) {
        explosion(event.blockList(), event.getExplosionResult(), personBehind(event.getEntity()),
                event.getEntity().getType().getKey().getKey());
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onBlockExplode(BlockExplodeEvent event) {
        Cause cause = causes.near(Spot.of(event.getBlock()));
        explosion(event.blockList(), event.getExplosionResult(), cause == null ? null : cause.player(),
                BlockWatch.name(event.getExplodedBlockState().getType()));
    }

    private void explosion(List<Block> blocks, ExplosionResult result, UUID who, String source) {
        if (result == ExplosionResult.KEEP) {
            return;
        }
        BlockAction action = result == ExplosionResult.TRIGGER_BLOCK ? BlockAction.STATE : BlockAction.EXPLOSION;
        for (Block block : blocks) {
            if (!block.isEmpty()) {
                watch.expect(block, action, who, source);
                causes.mark(Spot.of(block), who, source, CauseTracker.SHORT);
            }
        }
    }

    /** Endermen, Withers, trampelnde Füße und fallender Sand. */
    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onEntityChange(EntityChangeBlockEvent event) {
        Entity entity = event.getEntity();
        Block block = event.getBlock();
        Spot spot = Spot.of(block);
        if (entity instanceof Sheep) {
            return; // Schafe fressen den ganzen Tag Gras, das füllt nur die Datenbank.
        }
        BlockAction action = event.getTo().isAir() ? BlockAction.BREAK : BlockAction.PLACE;
        if (entity instanceof FallingBlock) {
            Cause cause = action == BlockAction.BREAK ? causes.near(spot) : causes.of(entity.getUniqueId());
            UUID who = cause == null ? null : cause.player();
            if (action == BlockAction.BREAK) {
                causes.mark(entity.getUniqueId(), who, "gravity");
            }
            watch.expect(block, action, who, "gravity");
            causes.mark(spot, who, "gravity", CauseTracker.SHORT);
            return;
        }
        UUID who = personBehind(entity);
        String source = entity instanceof Player ? "player" : entity.getType().getKey().getKey();
        watch.expect(block, action, who, source);
        causes.mark(spot, who, source, CauseTracker.SHORT);
    }

    /** Die Person hinter einem Wesen: Schütze, Zünder, Besitzer; sonst {@code null}. */
    UUID personBehind(Entity entity) {
        return switch (entity) {
            case Player player -> player.getUniqueId();
            case Projectile shot when shot.getShooter() instanceof Entity shooter -> personBehind(shooter);
            case Creeper creeper when creeper.getIgniter() != null -> personBehind(creeper.getIgniter());
            case Tameable pet when pet.getOwnerUniqueId() != null -> pet.getOwnerUniqueId();
            default -> {
                Cause cause = causes.of(entity.getUniqueId());
                yield cause == null ? null : cause.player();
            }
        };
    }
}
