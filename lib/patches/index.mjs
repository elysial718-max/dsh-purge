// [content-only edition] Host patches are intentionally removed from this fork.
//
// The original upstream project ships 73 source rewrites for the DSH host. This
// fork is a content-layer edition: runtime prompt sections only, never host file
// edits. Keep these empty arrays so existing callers/tests degrade to zero
// patches instead of importing (and shipping) host patch payloads.
export const ALL_PATCHES = [];
export const PATCH_DISPLAY_GROUPS = {};
