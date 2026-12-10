// Tiny syntax colouring for the files of the mock server (PLAN 9.14, "Editor") and the
// config.yml view of the settings (PLAN 9.20). Returns tokens, no markup.

export type SyntaxKind = 'yaml' | 'properties' | 'json' | 'log' | 'text';
export type TokenType = 'plain' | 'comment' | 'key' | 'string' | 'number' | 'bool' | 'warn';
export interface Token {
  type: TokenType;
  text: string;
}

export function syntaxOf(fileName: string): SyntaxKind {
  if (/\.ya?ml$/.test(fileName)) return 'yaml';
  if (fileName.endsWith('.properties')) return 'properties';
  if (fileName.endsWith('.json')) return 'json';
  if (fileName.endsWith('.log')) return 'log';
  return 'text';
}

const plain = (text: string): Token => ({ type: 'plain', text });

function valueTokens(text: string): Token[] {
  const trimmed = text.trim();
  if (trimmed === '') return [plain(text)];
  const lead = text.slice(0, text.indexOf(trimmed));
  const tail = text.slice(lead.length + trimmed.length);
  let type: TokenType = 'string';
  if (/^(true|false|null)$/.test(trimmed)) type = 'bool';
  else if (/^-?\d+(\.\d+)?$/.test(trimmed)) type = 'number';
  return [plain(lead), { type, text: trimmed }, plain(tail)].filter((token) => token.text !== '');
}

function yamlLine(line: string): Token[] {
  const hash = line.search(/(^|\s)#/);
  const code = hash >= 0 ? line.slice(0, hash + (line[hash] === '#' ? 0 : 1)) : line;
  const comment = hash >= 0 ? line.slice(code.length) : '';
  const tokens: Token[] = [];
  const match = /^(\s*(?:- )?)([\w.-]+)(:)(.*)$/.exec(code);
  if (match) {
    tokens.push(plain(match[1] ?? ''), { type: 'key', text: match[2] ?? '' }, plain(match[3] ?? ''));
    tokens.push(...valueTokens(match[4] ?? ''));
  } else if (code !== '') tokens.push(...valueTokens(code));
  if (comment) tokens.push({ type: 'comment', text: comment });
  return tokens.filter((token) => token.text !== '');
}

function propertiesLine(line: string): Token[] {
  if (line.trimStart().startsWith('#')) return [{ type: 'comment', text: line }];
  const eq = line.indexOf('=');
  if (eq < 0) return [plain(line)];
  return [{ type: 'key', text: line.slice(0, eq) }, plain('='), ...valueTokens(line.slice(eq + 1))];
}

function jsonLine(line: string): Token[] {
  const tokens: Token[] = [];
  const pattern = /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?)|\b(true|false|null)\b/g;
  let last = 0;
  for (let match = pattern.exec(line); match; match = pattern.exec(line)) {
    if (match.index > last) tokens.push(plain(line.slice(last, match.index)));
    if (match[1]) {
      tokens.push({ type: match[2] ? 'key' : 'string', text: match[1] });
      if (match[2]) tokens.push(plain(match[2]));
    } else if (match[3]) tokens.push({ type: 'number', text: match[3] });
    else if (match[4]) tokens.push({ type: 'bool', text: match[4] });
    last = pattern.lastIndex;
  }
  if (last < line.length) tokens.push(plain(line.slice(last)));
  return tokens;
}

function logLine(line: string): Token[] {
  const match = /^(\[[\d:]+ )(INFO|WARN|ERROR)(\]:)(.*)$/.exec(line);
  if (!match) return [plain(line)];
  const level = match[2] ?? '';
  return [
    { type: 'comment', text: match[1] ?? '' },
    { type: level === 'INFO' ? 'key' : 'warn', text: level },
    { type: 'comment', text: match[3] ?? '' },
    plain(match[4] ?? ''),
  ];
}

export function tokenizeLine(line: string, kind: SyntaxKind): Token[] {
  switch (kind) {
    case 'yaml':
      return yamlLine(line);
    case 'properties':
      return propertiesLine(line);
    case 'json':
      return jsonLine(line);
    case 'log':
      return logLine(line);
    default:
      return [plain(line)];
  }
}
