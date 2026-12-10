// A small reader for the one config.yml of the project (PLAN 9.20, 13.4). It understands
// exactly the shapes that file uses: nested maps by indentation, scalars, inline lists
// and one inline map. Comments are kept, because they carry the allowed range and the
// word "gesperrt" for switches that cannot be changed.

export type ConfigScalar = string | number | boolean;
export type ConfigValue = ConfigScalar | string[] | Record<string, ConfigScalar>;

export interface ConfigEntry {
  /** Zero-based line in the file. */
  line: number;
  /** Dotted key, e.g. "radar.horizontal-chunks". */
  key: string;
  section: string;
  name: string;
  value: ConfigValue;
  comment: string;
  /** Range from the comment ("1–16"), when it names one. */
  min?: number;
  max?: number;
  locked: boolean;
  /** Allowed words from a comment like "freeze oder interrogation-room". */
  choices?: string[];
}

export interface ParsedConfig {
  lines: string[];
  entries: ConfigEntry[];
}

function scalar(text: string): ConfigScalar {
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  return text;
}

function parseValue(raw: string): ConfigValue {
  if (raw.startsWith('[') && raw.endsWith(']')) {
    const inner = raw.slice(1, -1).trim();
    return inner === '' ? [] : inner.split(',').map((part) => part.trim());
  }
  if (raw.startsWith('{') && raw.endsWith('}')) {
    const map: Record<string, ConfigScalar> = {};
    for (const part of raw.slice(1, -1).split(',')) {
      const [name, value] = part.split(':').map((piece) => piece.trim());
      if (name && value !== undefined) map[name] = scalar(value);
    }
    return map;
  }
  return scalar(raw);
}

export function formatValue(value: ConfigValue): string {
  if (Array.isArray(value)) return `[${value.join(', ')}]`;
  if (typeof value === 'object') {
    return `{${Object.entries(value)
      .map(([name, v]) => `${name}: ${String(v)}`)
      .join(', ')}}`;
  }
  return String(value);
}

const LINE = /^(\s*)([\w-]+):(\s*)(.*?)(\s*)(#.*)?$/;

export function parseConfig(text: string): ParsedConfig {
  const lines = text.replace(/\n$/, '').split('\n');
  const entries: ConfigEntry[] = [];
  let section = '';
  lines.forEach((line, index) => {
    if (line.trim() === '' || line.trimStart().startsWith('#')) return;
    const match = LINE.exec(line);
    if (!match) return;
    const indent = match[1] ?? '';
    const name = match[2] ?? '';
    const raw = match[4] ?? '';
    const comment = (match[6] ?? '').replace(/^#\s*/, '');
    if (raw === '') {
      section = name;
      return;
    }
    const inSection = indent.length > 0 ? section : '';
    const range = /^(\d+)–(\d+)/.exec(comment);
    const words = /^([\w-]+) oder ([\w-]+)$/.exec(comment);
    entries.push({
      line: index,
      key: inSection ? `${inSection}.${name}` : name,
      section: inSection,
      name,
      value: parseValue(raw),
      comment,
      min: range ? Number(range[1]) : undefined,
      max: range ? Number(range[2]) : undefined,
      locked: /gesperrt/.test(comment),
      choices: words ? [words[1] ?? '', words[2] ?? ''] : undefined,
    });
  });
  return { lines, entries };
}

export const sameValue = (a: ConfigValue | undefined, b: ConfigValue | undefined): boolean =>
  a !== undefined && b !== undefined && formatValue(a) === formatValue(b);

export interface RenderedLine {
  text: string;
  changed: boolean;
}

/** The file with the given values written into their lines; comments keep their column. */
export function renderConfig(
  parsed: ParsedConfig,
  values: Readonly<Record<string, ConfigValue>>,
): RenderedLine[] {
  const byLine = new Map(parsed.entries.map((entry) => [entry.line, entry]));
  return parsed.lines.map((line, index) => {
    const entry = byLine.get(index);
    const next = entry ? values[entry.key] : undefined;
    if (!entry || next === undefined || sameValue(next, entry.value)) return { text: line, changed: false };
    const match = LINE.exec(line);
    if (!match) return { text: line, changed: false };
    const head = `${match[1] ?? ''}${match[2] ?? ''}:${match[3] ?? ''}`;
    const comment = match[6] ?? '';
    const oldWidth = (match[4] ?? '').length + (match[5] ?? '').length;
    const raw = formatValue(next);
    const body = comment ? raw.padEnd(Math.max(oldWidth, raw.length + 2)) : raw;
    return { text: `${head}${body}${comment}`, changed: true };
  });
}
