import { fileURLToPath } from 'node:url';
import { getPool, closePool } from '../database/pool.js';
import * as storage from '../services/storageService.js';

const HOUR = 60 * 60 * 1000;

// Removes (1) abandoned upload intents and their objects, and (2) orphaned objects nobody references.
// SAFETY RULES (see docs/uploads-and-observations.md):
//   - An object referenced by observation_images is NEVER deleted, whatever else is true.
//   - An intent that can still be attached (not yet expired + grace) is never touched.
//   - Only observation keys are ever deleted (the storage service refuses anything else); animals/ is out of reach.
//   - Dry run unless dryRun === false.
export async function cleanupUploads({ dryRun = true, graceMs = HOUR, orphanMinAgeMs = 24 * HOUR, log = console.log } = {}) {
  const db = getPool();
  const report = { dryRun, abandonedIntents: 0, objectsDeleted: 0, orphanObjects: 0, skippedReferenced: 0 };
  const isReferenced = async (key) =>
    (await db.query('SELECT 1 FROM observation_images WHERE object_key = $1 LIMIT 1', [key])).rowCount > 0;

  // 1) Intents past expiry (+ grace) that never became part of an observation.
  const { rows: stale } = await db.query(
    `SELECT ui.id, ui.object_key FROM upload_intents ui
      WHERE ui.expires_at < now() - ($1 * interval '1 millisecond')
        AND NOT EXISTS (SELECT 1 FROM observation_images oi WHERE oi.upload_intent_id = ui.id OR oi.object_key = ui.object_key)`,
    [graceMs]
  );
  for (const intent of stale) {
    report.abandonedIntents++;
    if (await isReferenced(intent.object_key)) { report.skippedReferenced++; continue; }
    if (dryRun) { log(`[dry-run] would remove abandoned upload ${intent.object_key}`); continue; }
    if (await storage.headObject(intent.object_key)) { await storage.deleteObject(intent.object_key); report.objectsDeleted++; }
    // Re-check in the DELETE itself: it only removes the row if nothing references it.
    await db.query(
      'DELETE FROM upload_intents ui WHERE ui.id = $1 AND NOT EXISTS (SELECT 1 FROM observation_images oi WHERE oi.upload_intent_id = ui.id)',
      [intent.id]
    );
  }

  // 2) Objects in storage that no database record points to (e.g. intent rows were removed, or a user was deleted).
  const cutoff = Date.now() - orphanMinAgeMs;
  const old = (await storage.listObjects(storage.OBSERVATION_PREFIX)).filter((o) => storage.isObservationKey(o.key) && o.lastModified.getTime() < cutoff);
  for (let i = 0; i < old.length; i += 500) {
    const batch = old.slice(i, i + 500).map((o) => o.key);
    const { rows } = await db.query(
      `SELECT object_key FROM observation_images WHERE object_key = ANY($1)
       UNION
       SELECT object_key FROM upload_intents WHERE object_key = ANY($1) AND expires_at >= now() - ($2 * interval '1 millisecond')`,
      [batch, graceMs]
    );
    const keep = new Set(rows.map((r) => r.object_key));
    for (const key of batch) {
      if (keep.has(key)) continue;
      report.orphanObjects++;
      if (dryRun) { log(`[dry-run] would delete orphan ${key}`); continue; }
      if (await isReferenced(key)) { report.skippedReferenced++; continue; } // last-moment re-check
      await storage.deleteObject(key);
      report.objectsDeleted++;
    }
  }
  return report;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const apply = process.argv.includes('--apply');
  try {
    const r = await cleanupUploads({ dryRun: !apply });
    console.log(`${apply ? 'Cleanup done' : 'Dry run (nothing deleted; add --apply to delete)'}:`, JSON.stringify(r));
  } catch (err) {
    console.error(`Cleanup failed: ${err.message}`);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}
