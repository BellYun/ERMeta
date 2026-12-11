// Install the same fixtures in the CLI subprocess before it imports node:fs.
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { forecastSnapshotFs } from "./forecastSnapshot.mjs";

Object.assign(fs, forecastSnapshotFs(fs));
syncBuiltinESMExports();
