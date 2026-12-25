/**
 * (Opus 5.6) Two builds come out of the same source: the preview with its invented case, and the
 * interface that the VaultLog plugin serves with the recordings of a real server (`npm run
 * build:plugin`). In the second one nothing of the invented case may ever appear on screen.
 */
export const LIVE = process.env.NEXT_PUBLIC_VAULT_LIVE === '1';
