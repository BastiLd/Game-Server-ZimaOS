// Tiny single-colour glyphs for buttons and headers. They use currentColor, so
// they follow the theme without separate variants.
const base = { fill: 'currentColor', 'aria-hidden': true, focusable: false } as const;

export const GlyphClose = () => (
  <svg viewBox="0 0 10 10" {...base} shapeRendering="crispEdges">
    <path d="M1 1h2v1h1v1h2V2h1V1h2v2H8v1H7v2h1v1h1v2H7V8H6V7H4v1H3v1H1V7h1V6h1V4H2V3H1z" />
  </svg>
);
export const GlyphMin = () => (
  <svg viewBox="0 0 10 10" {...base} shapeRendering="crispEdges">
    <path d="M1 7h8v2H1z" />
  </svg>
);
export const GlyphMax = () => (
  <svg viewBox="0 0 10 10" {...base} shapeRendering="crispEdges">
    <path d="M1 1h8v8H1zM2 3v5h6V3z" fillRule="evenodd" />
  </svg>
);
export const GlyphRestore = () => (
  <svg viewBox="0 0 10 10" {...base} shapeRendering="crispEdges">
    <path d="M3 1h6v6H7V5H5V3H3zM4 2v1h2v2h2V2zM1 4h6v5H1zM2 6v2h4V6z" fillRule="evenodd" />
  </svg>
);
export const GlyphDown = () => (
  <svg viewBox="0 0 8 5" {...base} shapeRendering="crispEdges">
    <path d="M0 0h8v1H7v1H6v1H5v1H3V3H2V2H1V1H0z" />
  </svg>
);
export const GlyphUp = () => (
  <svg viewBox="0 0 8 5" {...base} shapeRendering="crispEdges">
    <path d="M3 0h2v1h1v1h1v1h1v2H0V3h1V2h1V1h1z" />
  </svg>
);
export const GlyphRight = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 5 8" {...base} className={className} shapeRendering="crispEdges">
    <path d="M0 0h1v1h1v1h1v1h1v2H3v1H2v1H1v1H0z" />
  </svg>
);
export const GlyphX = () => (
  <svg viewBox="0 0 9 9" {...base} shapeRendering="crispEdges">
    <path d="M0 0h2v1h1v1h1v1h1V2h1V1h1V0h2v2H8v1H7v1H6v1h1v1h1v1h1v2H7V8H6V7H5V6H4v1H3v1H2v1H0V7h1V6h1V5h1V4H2V3H1V2H0z" />
  </svg>
);
export const GlyphDot = () => (
  <svg viewBox="0 0 9 9" {...base}>
    <circle cx="4.5" cy="4.5" r="3" />
  </svg>
);
export const GlyphSysBox = () => (
  <svg viewBox="0 0 10 10" {...base} shapeRendering="crispEdges">
    <path d="M1 4h8v2H1z" />
  </svg>
);
