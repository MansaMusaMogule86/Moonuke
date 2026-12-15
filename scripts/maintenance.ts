/**
 * Delete dead operational rows (see src/server/ops/maintenance.ts).
 * Run daily in production:  pnpm maintenance
 */
import { closePool } from "@/server/db";
import { log } from "@/server/log";
import { runMaintenance } from "@/server/ops/maintenance";
import { settleOpenWithdrawals } from "@/server/payments/stripePayouts";

runMaintenance()
  .then(async (r) => log("info", "maintenance.done", { ...r, withdrawals: await settleOpenWithdrawals() }))
  .catch((e) => {
    log("error", "maintenance.failed", { message: (e as Error).message });
    process.exitCode = 1;
  })
  .finally(() => closePool());
