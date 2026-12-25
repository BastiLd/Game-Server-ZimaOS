#!/usr/bin/env node
// Stage 8 check (PLAN 13.7), static, needs no dev server. (Opus 5.5)
// Since VaultLog stage 1 the plugin records for real; its behaviour is tested by "gradlew build"
// and plugin/dev, this check covers what those can't see. (Opus 5.6)
// - plugin/ has the tree of 13.1, Gradle reads paperVersion and javaVersion, nothing is bundled
// - packages that are still a skeleton say so: every method body throws
// - config.yml equals the YAML block of PLAN 9.20 and the sync script writes the same text
// - DB-SCHEMA.md: the 20 tables of 13.5 with their columns, same columns as V001__init.sql,
//   index rule, Mermaid erDiagram, every interface of types.ts mapped
// - ARCHITEKTUR.md: 13 decisions with config keys and tables, the five extra parts, one row per
//   registry entry
// - plugin/README.md short, no jar in the repository
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.resolve(WEB, '..');
const PLUGIN = path.join(ROOT, 'plugin');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');

let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` – ${detail}` : ''}`);
};

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

// ---- 13.1 tree ---------------------------------------------------------------------------
const JAVA = 'src/main/java/net/eichenhain/vaultlog';
const TREE = [
  'settings.gradle.kts',
  'build.gradle.kts',
  'gradle.properties',
  'README.md',
  `${JAVA}/VaultLogPlugin.java`,
  `${JAVA}/config/PluginSettings.java`,
  `${JAVA}/dna/ItemDna.java`,
  `${JAVA}/dna/DnaTagger.java`,
  `${JAVA}/dna/BatchLedger.java`,
  `${JAVA}/log/EventLog.java`,
  `${JAVA}/log/LogEntry.java`,
  `${JAVA}/log/LogWriter.java`,
  `${JAVA}/radar/WitnessRadar.java`,
  `${JAVA}/radar/RadarQuery.java`,
  `${JAVA}/replay/MovementSampler.java`,
  `${JAVA}/replay/ReplayExporter.java`,
  `${JAVA}/voice/VoiceMetadataLogger.java`,
  `${JAVA}/security/TwoFactorService.java`,
  `${JAVA}/security/SessionGuard.java`,
  `${JAVA}/security/AuditLog.java`,
  `${JAVA}/lockdown/LockdownManager.java`,
  `${JAVA}/lockdown/InterrogationRoom.java`,
  `${JAVA}/vanish/VanishRegistry.java`,
  `${JAVA}/cases/CaseFileService.java`,
  `${JAVA}/storage/Database.java`,
  `${JAVA}/storage/Migrations.java`,
  `${JAVA}/storage/RetentionJob.java`,
  `${JAVA}/api/ApiServer.java`,
  `${JAVA}/commands/VaultLogCommand.java`,
  'src/main/resources/plugin.yml',
  'src/main/resources/config.yml',
  'src/main/resources/db/V001__init.sql',
];
const missing = TREE.filter((rel) => !existsSync(path.join(PLUGIN, rel)));
check('Baum aus 13.1', missing.length === 0, missing.join(', '));
const javaFiles = walk(path.join(PLUGIN, 'src')).filter((f) => f.endsWith('.java'));
check(
  'Gradle-Wrapper',
  existsSync(path.join(PLUGIN, 'gradlew')) &&
    existsSync(path.join(PLUGIN, 'gradle/wrapper/gradle-wrapper.properties')),
);

// ---- 13.2 Gradle and plugin.yml ----------------------------------------------------------
const props = read('plugin/gradle.properties');
const paperVersion = props.match(/^paperVersion=(.+)$/m)?.[1];
const javaVersion = props.match(/^javaVersion=(\d+)$/m)?.[1];
check(
  'gradle.properties',
  Boolean(paperVersion && javaVersion),
  `paperVersion=${paperVersion}, javaVersion=${javaVersion}`,
);
const build = read('plugin/build.gradle.kts');
const deps = [...build.matchAll(/^\s*(implementation|api|compileOnly|runtimeOnly|testImplementation)\(/gm)];
check(
  'build.gradle.kts',
  /mavenCentral\(\)/.test(build) &&
    build.includes('https://repo.papermc.io/repository/maven-public/') &&
    build.includes('io.papermc.paper:paper-api:$paperVersion') &&
    /JavaLanguageVersion\.of\(javaVersion/.test(build) &&
    deps.every((d) => d[1] === 'compileOnly' || d[1].startsWith('test')),
  `${deps.length} Abhängigkeit(en)`,
);
const pluginYml = read('plugin/src/main/resources/plugin.yml');
const apiVersion = pluginYml.match(/^api-version: '([^']+)'$/m)?.[1];
const permissions = [...pluginYml.matchAll(/^ {2}(vaultlog\.\w+):/gm)].map((m) => m[1]);
check(
  'plugin.yml',
  /^main: net\.eichenhain\.vaultlog\.VaultLogPlugin$/m.test(pluginYml) &&
    Boolean(apiVersion) &&
    Boolean(paperVersion?.startsWith(`${apiVersion}.`)) &&
    /^ {2}vaultlog:$/m.test(pluginYml) &&
    permissions.length === 11,
  `api-version ${apiVersion}, ${permissions.length} Rechte`,
);

// ---- 13.3 what is still a skeleton -----------------------------------------------------------
const SKELETON = /\/(cases|dna|lockdown|radar|vanish|voice)\/|ReplayExporter/;
const THROW = 'throw new UnsupportedOperationException("Skelett, noch nicht umgesetzt");';
const bodyProblems = [];
let methods = 0;
for (const file of javaFiles.filter((f) => f.includes('/main/'))) {
  const text = readFileSync(file, 'utf8');
  const name = path.basename(file, '.java');
  const afterImports = text.replace(/^package [^\n]+\n+(import [^\n]+\n+)*/, '');
  if (!afterImports.startsWith('/**')) bodyProblems.push(`${name}: Javadoc fehlt am Anfang`);
  if (!SKELETON.test(file)) {
    if (text.includes(THROW)) bodyProblems.push(`${name}: noch ein Skelett`);
    continue;
  }
  for (const m of text.matchAll(
    /^ {4}public (?!record|enum|final class|static final)[^=;(]*\b(\w+)\([^)]*\)\s*\{\n([^\n]*)/gm,
  )) {
    methods += 1;
    if (m[2].trim() !== THROW) bodyProblems.push(`${name}.${m[1]}`);
  }
}
check(
  'Fertige Klassen ohne Lücken, unfertige werfen',
  bodyProblems.length === 0 && methods > 20,
  `${methods} offene Methoden ${bodyProblems.join(', ')}`,
);
const records = ['dna/ItemDna', 'log/LogQuery', 'radar/RadarQuery'].filter(
  (rel) => !/public record /.test(read(`plugin/${JAVA}/${rel}.java`)),
);
check('Datenklassen als record', records.length === 0, records.join(', '));

// ---- 13.4 config.yml -------------------------------------------------------------------------
const plan = read('PLAN.md');
const planYaml = plan.slice(plan.indexOf('**9.20 ')).match(/```yaml\n([\s\S]*?)```/)?.[1];
const configYml = read('plugin/src/main/resources/config.yml');
check('config.yml gleich PLAN 9.20', planYaml === configYml, `${configYml.length} Zeichen`);
execFileSync(process.execPath, [path.join(WEB, 'scripts/sync-config.mjs')], { stdio: 'ignore' });
const generated = read('web/src/data/mock/configYml.generated.ts');
const synced = JSON.parse(generated.match(/CONFIG_YML: string = (".*");/)?.[1] ?? '""');
check('Sync-Skript', synced === configYml);

// ---- 13.5 DB-SCHEMA.md and V001__init.sql ---------------------------------------------------
const sql = read('plugin/src/main/resources/db/V001__init.sql');
const sqlTables = new Map(
  [...sql.matchAll(/CREATE TABLE (\w+) \(([\s\S]*?)\n\);/g)].map((m) => [
    m[1],
    m[2]
      .split('\n')
      .map((line) => line.trim().match(/^(\w+)\s+[A-Z]/)?.[1])
      .filter((col) => col && col !== 'PRIMARY' && col !== 'CHECK'),
  ]),
);
const schema = read('docs/DB-SCHEMA.md');
const section135 = plan.slice(plan.indexOf('**13.5 '), plan.indexOf('**13.6 '));
const required = [...section135.matchAll(/^\| `(\w+)` \| [^|]+\| ([^|]+)\|/gm)].map((m) => ({
  table: m[1],
  columns: [...m[2].matchAll(/`(\w+)`/g)].map((c) => c[1]),
}));
const schemaGaps = [];
for (const { table, columns } of required) {
  const cols = sqlTables.get(table);
  if (!cols) {
    schemaGaps.push(`${table} fehlt im SQL`);
    continue;
  }
  for (const col of columns) if (!cols.includes(col)) schemaGaps.push(`${table}.${col}`);
}
check(
  `Tabellen aus 13.5 (${required.length})`,
  required.length === 20 && schemaGaps.length === 0,
  schemaGaps.join(', '),
);
const mdGaps = [];
for (const [table, cols] of sqlTables) {
  const part = schema.split(`### \`${table}\`\n`)[1]?.split(/\n##+ /)[0];
  if (!part) {
    mdGaps.push(`${table} fehlt in DB-SCHEMA.md`);
    continue;
  }
  const mdCols = [...part.matchAll(/^\| `(\w+)` \|/gm)].map((m) => m[1]);
  if (mdCols.join() !== cols.join()) mdGaps.push(`${table}: Spalten weichen ab`);
}
check(
  `DB-SCHEMA.md gleich V001__init.sql (${sqlTables.size} Tabellen)`,
  mdGaps.length === 0,
  mdGaps.join(', '),
);

const indexes = [...sql.matchAll(/CREATE INDEX \w+ ON (\w+) \(([^)]*)\)/g)].map((m) => ({
  table: m[1],
  cols: m[2].split(',').map((c) => c.trim()),
}));
const primaryKeys = [...sql.matchAll(/CREATE TABLE (\w+) \(([\s\S]*?)\n\);/g)].flatMap((m) => {
  const pk = m[2].match(/^\s*PRIMARY KEY \(([^)]*)\)/m);
  return pk ? [{ table: m[1], cols: pk[1].split(',').map((c) => c.trim()) }] : [];
});
const indexGaps = [];
for (const [table, cols] of sqlTables) {
  const time = ['at', 'minute_at', 'started_at', 'joined_at', 'opened_at', 'tagged_at'].find((c) =>
    cols.includes(c),
  );
  const person = [
    'player_uuid',
    'actor_uuid',
    'speaker_uuid',
    'target_uuid',
    'subject_uuid',
    'author_uuid',
    'last_owner_uuid',
  ].find((c) => cols.includes(c));
  if (!time) continue;
  const all = [...indexes, ...primaryKeys].filter((i) => i.table === table);
  if (
    !all.some((i) => i.cols[0] === time) &&
    !indexes.some((i) => i.table === table && i.cols.includes(time))
  )
    indexGaps.push(`${table}: Zeit`);
  if (person && !all.some((i) => i.cols[0] === person && i.cols.includes(time)))
    indexGaps.push(`${table}: ${person}+Zeit`);
}
check('Indizes auf Zeit und Person+Zeit', indexGaps.length === 0, indexGaps.join(', '));

const er = schema.match(/```mermaid\n(erDiagram[\s\S]*?)```/)?.[1] ?? '';
const erMissing = ['players', 'cases', 'items', 'item_events', 'position_blocks', 'lockdowns'].filter(
  (e) => !new RegExp(`^\\s+${e} \\{`, 'm').test(er),
);
check('Mermaid-erDiagram', er.length > 0 && erMissing.length === 0, erMissing.join(', '));

const types = read('web/src/data/types.ts');
const entities = [...types.matchAll(/^export interface (\w+)/gm)]
  .map((m) => m[1])
  .concat(['PageSpec', 'SystemEvent']);
const mapping = schema.slice(schema.indexOf('## Zuordnung zu `types.ts`'));
const unmapped = entities.filter((e) => !mapping.includes(`\`${e}\``));
check(`Entitäten aus types.ts zugeordnet (${entities.length})`, unmapped.length === 0, unmapped.join(', '));

// V002 stores blocks and containers in numbers, V003 adds rollbacks, V004 makes room for accounts
// without an authenticator; the document has a table for each of them.
const compact = ['V002__compact_log', 'V003__rollback', 'V004__web']
  .map((name) => read(`plugin/src/main/resources/db/${name}.sql`))
  .join('\n');
const compactGaps = [...compact.matchAll(/CREATE TABLE (\w+) \(([\s\S]*?)\n\);/g)].filter(
  ([, table, body]) => {
    const part = schema.split(`### \`${table}\`\n`)[1]?.split(/\n##+ /)[0] ?? '';
    const cols = [...body.matchAll(/^ {4}([a-z_]+)\s+[A-Z]/gm)].map((m) => m[1]);
    return [...part.matchAll(/^\| `(\w+)` \|/gm)].map((m) => m[1]).join() !== cols.join();
  },
);
check('DB-SCHEMA.md gleich V002 bis V004', compactGaps.length === 0, compactGaps.map((m) => m[1]).join(', '));

// ---- 13.6 ARCHITEKTUR.md --------------------------------------------------------------------
const arch = read('docs/ARCHITEKTUR.md');
const decisions = arch.split(/^### /m).slice(1);
const decisionGaps = [];
for (let n = 1; n <= 13; n += 1) {
  const d = decisions.find((part) => part.startsWith(`${n}. `));
  if (!d) decisionGaps.push(`${n} fehlt`);
  else if (
    !['**Entscheidung**', '**Warum**', '**Folge**', '**Config**', '**Tabellen**'].every((k) => d.includes(k))
  )
    decisionGaps.push(`${n} unvollständig`);
}
check('13 Entscheidungen', decisions.length === 13 && decisionGaps.length === 0, decisionGaps.join(', '));
const parts = [
  '## Datenfluss',
  '## Fenster, Paket, Tabellen',
  '## Datenschutz vor dem Echtbetrieb',
  '## Empfohlene Reihenfolge der späteren Umsetzung',
  '## Offen',
];
const partGaps = parts.filter((p) => !arch.includes(`\n${p}\n`));
check(
  'fünf Zusatzteile',
  partGaps.length === 0 &&
    arch.includes('keine Rechtsberatung') &&
    /## Datenfluss\n\n```mermaid\nflowchart/.test(arch),
  partGaps.join(', '),
);
const registry = read('web/src/apps/registry.ts');
const ids = [...registry.matchAll(/^ {4}id: '(\w+)',$/gm)].map((m) => m[1]);
const windowTable = arch.slice(arch.indexOf('## Fenster, Paket, Tabellen'), arch.indexOf('## Datenschutz'));
const rows = [...windowTable.matchAll(/^\| [^|]+\(`(\w+)`\) \|/gm)].map((m) => m[1]);
const rowGaps = ids.filter((id) => !rows.includes(id));
check(
  `Fenster-Tabelle (${ids.length} Einträge)`,
  ids.length > 20 && rowGaps.length === 0 && rows.length === ids.length,
  rowGaps.join(', '),
);

// ---- README and jar ------------------------------------------------------------------------
const readme = read('plugin/README.md');
const intro = readme.split('\n## ')[0].trim().split('\n').slice(2);
check(
  'plugin/README.md',
  intro.length <= 10 && /Noch nicht fertig/.test(readme) && readme.includes('ARCHITEKTUR.md'),
  `${intro.length} Zeilen Einleitung`,
);
const tracked = execFileSync('git', ['ls-files', 'plugin'], { cwd: ROOT, encoding: 'utf8' }).split('\n');
const jars = tracked.filter((f) => f.endsWith('.jar') && !f.endsWith('gradle/wrapper/gradle-wrapper.jar'));
check('kein Jar im Repository', jars.length === 0, jars.join(', '));

console.log(failures === 0 ? '\ncheck:plugin PASS' : `\ncheck:plugin FAIL (${failures})`);
process.exit(failures === 0 ? 0 : 1);
