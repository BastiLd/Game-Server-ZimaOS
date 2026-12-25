"""Checks what the log says after play.mjs. (Opus 5.6)

python3 check.py <path to vaultlog.db>
"""
import sqlite3
import sys

db = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
names = dict(db.execute("SELECT uuid, name FROM players"))
blocks = [
    (action, names.get(who), source, before.split("[")[0], after.split("[")[0])
    for action, who, source, before, after in db.execute(
        "SELECT action, player_uuid, source, material_before, material_after FROM block_changes ORDER BY id")
]
boxes = [
    tuple([action, names.get(who), kind, *row])
    for action, who, kind, *row in db.execute(
        "SELECT action, player_uuid, container_type, json_extract(diff, '$[0].material'),"
        " json_extract(diff, '$[0].amount') FROM container_access")
]
beings = [
    (action, names.get(who), kind, name, item, bool(data))
    for action, who, kind, name, item, data in db.execute(
        "SELECT e.action, a.uuid, w.word, e.name, i.material, e.data FROM entity_log e"
        " JOIN log_words w ON w.id = e.type_id LEFT JOIN log_actors a ON a.id = e.actor_id"
        " LEFT JOIN log_items i ON i.id = e.item_id")
]
failures = 0


def check(name, ok):
    global failures
    failures += not ok
    print("PASS" if ok else "FAIL", name)


def count(row):
    return blocks.count(row)


check("Block gesetzt und abgebaut", ("break", "Steve", "player", "oak_planks", "air") in blocks)
check("Fackel fällt mit, Steve steht dabei", ("break", "Steve", "player", "wall_torch", "air") in blocks)
check("Sand: 3 weg, 3 gelandet, beides Alex",
      count(("break", "Alex", "gravity", "sand", "air")) == 3 and count(("place", "Alex", "gravity", "air", "sand")) == 3)
check("Truhe: Steve legt 10 Diamanten hinein", ("put", "Steve", "chest", "diamond", 10) in boxes)
check("Truhe: Alex nimmt unterm Strich 3", ("take", "Alex", "chest", "diamond", 3) in boxes)
check("Truhe: Alex nimmt das Schwert", ("take", "Alex", "chest", "diamond_sword", 1) in boxes)
check("Truhe: niemand sonst", sum(1 for box in boxes if box[0] in ("take", "put")) == 4)
check("Tür: beide Hälften gesetzt und weg",
      count(("place", "Steve", "player", "air", "oak_door")) == 2 and count(("break", "Steve", "player", "oak_door", "air")) == 2)
check("Tür: geöffnet", ("state", "Steve", "player", "oak_door", "oak_door") in blocks)
check("Schild: Text geändert", ("state", "Steve", "player", "oak_sign", "oak_sign") in blocks)
sign = db.execute(
    "SELECT i.data FROM block_log b JOIN log_items i ON i.id = b.after_item"
    " JOIN log_words w ON w.id = b.after_id WHERE b.action = 3 AND w.word LIKE 'oak_sign%'").fetchone()
check("Schild: neuer Text gespeichert", sign is not None and len(sign[0]) > 60)
check("Wasser: Eimer von Alex", ("place", "Alex", "player", "air", "water") in blocks)
check("Wasser: schwemmt die Fackel weg", ("break", "Alex", "water", "torch", "water") in blocks)
check("Wasser: kein Eintrag für bloße Ausbreitung", count(("place", "Alex", "water", "air", "water")) == 0)
check("TNT: Alex zündet", ("explosion", "Alex", "player", "tnt", "air") in blocks)
check("TNT: Alex sprengt Erde und Truhe",
      count(("explosion", "Alex", "tnt", "dirt", "air")) > 5 and ("explosion", "Alex", "tnt", "chest", "air") in blocks)
check("TNT: 7 Smaragde fallen heraus", ("spill", "Alex", "chest", "emerald", 7) in boxes)
check("Feuer: Alex legt es", ("place", "Alex", "fire", "air", "fire") in blocks)
check("Feuer: Wolle brennt durch Alex", ("break", "Alex", "fire", "white_wool", "air") in blocks
      or ("break", "Alex", "fire", "white_wool", "fire") in blocks)
check("Lava: von Alex, zerstört die Blume",
      ("place", "Alex", "player", "air", "lava") in blocks
      and any(row[:4] == ("break", "Alex", "lava", "poppy") for row in blocks))
check("Kolben: Goldblock verschoben, Steve am Hebel",
      ("state", "Steve", "piston", "air", "gold_block") in blocks
      and any(row[:4] == ("state", "Steve", "piston", "gold_block") for row in blocks))
check("Kuh Berta: von Steve getötet, mit Abbild", (1, "Steve", "cow", "Berta", None, True) in beings)
check("Rahmen: aufgehängt, befüllt, geleert, zerstört",
      {(2, "Steve", None), (5, "Steve", "emerald"), (4, "Steve", "emerald"), (3, "Steve", None)}
      <= {(row[0], row[1], row[4]) for row in beings if row[2] == "item_frame"})
lines = [row[0] for row in db.execute("SELECT command_line FROM commands")]
check("Passwort nicht gespeichert", "/login ***" in lines and not any("geheim" in line for line in lines))
check("Chat", db.execute("SELECT COUNT(*) FROM chat_messages WHERE text LIKE 'Hallo Alex%'").fetchone()[0] == 1)
check("Sitzungen beendet, IP nur als Hash",
      db.execute("SELECT COUNT(*) FROM sessions WHERE left_at IS NULL OR length(ip_hash) <> 64").fetchone()[0] == 0)
check("Bewegung aufgezeichnet", db.execute("SELECT SUM(sample_count) FROM position_blocks").fetchone()[0] > 50)
check("Suchen im Audit-Log", db.execute("SELECT COUNT(*) FROM audit_log WHERE action LIKE 'log.%'").fetchone()[0] >= 6)
check("Fremdschlüssel in Ordnung", not db.execute("PRAGMA foreign_key_check").fetchall())
print(f"{failures} Fehler" if failures else "Alles richtig")
sys.exit(1 if failures else 0)
