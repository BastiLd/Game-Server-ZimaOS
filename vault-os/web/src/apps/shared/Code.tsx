import { tokenizeLine, type SyntaxKind, type TokenType } from '@/lib/syntax';
import s from './shared.module.css';

const CLASS: Record<TokenType, string | undefined> = {
  plain: undefined,
  comment: s.synComment,
  key: s.synKey,
  string: s.synString,
  number: s.synNumber,
  bool: s.synBool,
  warn: s.synWarn,
};

/** One line of a file with syntax colours. */
export function CodeLine({ text, kind }: { text: string; kind: SyntaxKind }) {
  return (
    <>
      {tokenizeLine(text, kind).map((token, i) => (
        <span key={i} className={CLASS[token.type]}>
          {token.text}
        </span>
      ))}
    </>
  );
}
