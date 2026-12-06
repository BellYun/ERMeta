// Only these two fields select remote objects. Other manifest metadata stays bundled.
export function isSnapshotPointer(value) {
  return (
    typeof value?.version === "string" &&
    /^[0-9a-f]{16}$/.test(value.version) &&
    Array.isArray(value.statsPatches) &&
    value.statsPatches.length > 0 &&
    value.statsPatches.every((patch) => typeof patch === "string" && /^\d+\.\d+$/.test(patch))
  );
}
