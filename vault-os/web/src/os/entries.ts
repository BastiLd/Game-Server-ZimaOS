// The entry points into ARCHIV_2026 and REPLAY (PLAN 10 and 11.1). Every window that
// opens a case file or a replay calls these functions and nothing else.
import { launch } from './launch';

export interface ReplayRequest {
  caseId: string;
  /** Time window in epoch ms; omitted means the window of the case. */
  from?: number;
  to?: number;
  /** Position of the playhead. */
  at?: number;
  /** Camera 1 to 5. */
  camera?: number;
  /** Auto-direction is on unless a caller asks otherwise (PLAN 11.6). */
  autoDirector?: boolean;
  /** (Opus 5.5) Part C: scene file of the crime scene (URL under public/ or "mem:<id>"). */
  scene?: string;
}

/** The only way to open REPLAY.exe. An open replay window is reused with the new parameters. */
export function openReplay(request: ReplayRequest): Promise<string | null> {
  const params: Record<string, string> = { caseId: request.caseId };
  if (request.from !== undefined) params.from = String(request.from);
  if (request.to !== undefined) params.to = String(request.to);
  if (request.at !== undefined) params.at = String(request.at);
  if (request.camera !== undefined) params.camera = String(request.camera);
  params.autoDirector = request.autoDirector === false ? '0' : '1';
  if (request.scene !== undefined) params.scene = request.scene;
  return launch('replay', params);
}

/** Opens ARCHIV_2026 at a case file (drawer opens, folder is lifted). */
export function openCase(caseId: string): Promise<string | null> {
  return launch('archive', { case: caseId });
}

/** Opens ARCHIV_2026 with a search for a case id or item id. */
export function openArchiveSearch(query: string): Promise<string | null> {
  return launch('archive', { q: query });
}
