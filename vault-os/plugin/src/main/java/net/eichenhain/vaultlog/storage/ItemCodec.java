package net.eichenhain.vaultlog.storage;

import java.io.ByteArrayOutputStream;
import java.util.zip.DataFormatException;
import java.util.zip.Deflater;
import java.util.zip.Inflater;
import org.bukkit.inventory.ItemStack;

/**
 * Verpackt Items mit allem, was sie tragen, in Bytes. Als Schnittstelle, damit die Datenbank
 * ohne laufenden Server getestet werden kann. (Opus 5.6)
 */
public interface ItemCodec {

    /** Material als Schlüssel, zum Beispiel {@code diamond_sword}. */
    String material(ItemStack item);

    /** Ein einzelnes Item ohne Rücksicht auf die Menge. */
    byte[] one(ItemStack item);

    /** Mehrere Plätze samt Lücken und Mengen. */
    byte[] many(ItemStack[] items);

    /** Der echte Weg über Paper; das Format enthält die Datenversion und überlebt Updates. */
    ItemCodec PAPER = new ItemCodec() {
        @Override
        public String material(ItemStack item) {
            return item.getType().getKey().getKey();
        }

        @Override
        public byte[] one(ItemStack item) {
            return item.asOne().serializeAsBytes();
        }

        @Override
        public byte[] many(ItemStack[] items) {
            return ItemStack.serializeItemsAsBytes(items);
        }
    };

    static byte[] deflate(byte[] raw) {
        Deflater deflater = new Deflater(Deflater.BEST_SPEED);
        try {
            deflater.setInput(raw);
            deflater.finish();
            ByteArrayOutputStream out = new ByteArrayOutputStream(raw.length / 2 + 16);
            byte[] chunk = new byte[4096];
            while (!deflater.finished()) {
                out.write(chunk, 0, deflater.deflate(chunk));
            }
            return out.toByteArray();
        } finally {
            deflater.end();
        }
    }

    static byte[] inflate(byte[] packed) {
        Inflater inflater = new Inflater();
        try {
            inflater.setInput(packed);
            ByteArrayOutputStream out = new ByteArrayOutputStream(packed.length * 3);
            byte[] chunk = new byte[4096];
            while (!inflater.finished()) {
                int read = inflater.inflate(chunk);
                if (read == 0 && inflater.needsInput()) {
                    throw new IllegalArgumentException("Daten sind abgeschnitten");
                }
                out.write(chunk, 0, read);
            }
            return out.toByteArray();
        } catch (DataFormatException broken) {
            throw new IllegalArgumentException("Daten sind beschädigt", broken);
        } finally {
            inflater.end();
        }
    }
}
