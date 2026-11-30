// npm run simulate and npm run fuzz both save failures in reports/failures/.
// Each clears only its own old files before a run, so neither deletes the
// other's. This file decides which files belong to which tool. Pure logic: the
// scripts do the actual deleting.

/** File name prefixes in reports/failures/: simulator files are seed-<seed>.json, fuzz files fuzz-seed-<seed>.json. */
export const SIMULATE_PREFIX = 'seed-'
export const FUZZ_PREFIX = 'fuzz-'

/** The names among files that start with prefix: the old failure files one tool should delete. */
export function ownFailureFiles(files: readonly string[], prefix: string): string[] {
  return files.filter((file) => file.startsWith(prefix))
}
