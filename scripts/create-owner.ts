/**
 * Bootstrap one of the two platform owners on a fresh database. Run once per owner:
 *   OWNER_SLOT=OWNER_001 OWNER_EMAIL=… OWNER_PASSWORD=… pnpm owner:create   (Jade)
 *   OWNER_SLOT=OWNER_002 OWNER_EMAIL=… OWNER_PASSWORD=… pnpm owner:create   (Kael Veyre)
 * Each slot has a reserved account id; only those ids may hold the owner role.
 * After the second run both are registered (50/50). Re-running a slot fails safely.
 */
import { createOwner } from "@/server/services/accounts";
import { VERIFIED_OWNER_USER_IDS } from "@/server/auth/permissions";
import { closePool } from "@/server/db";
import { alias, email, password } from "@/server/validation";

const SLOTS = { OWNER_001: "Jade", OWNER_002: "Kael Veyre" } as const;

async function main() {
  const slot = process.env.OWNER_SLOT;
  if (slot !== "OWNER_001" && slot !== "OWNER_002") {
    console.error("Set OWNER_SLOT to OWNER_001 (Jade) or OWNER_002 (Kael Veyre). Nothing was changed.");
    process.exitCode = 1;
    return;
  }
  const input = {
    id: VERIFIED_OWNER_USER_IDS[slot],
    email: email.parse(process.env.OWNER_EMAIL),
    alias: alias.parse(process.env.OWNER_ALIAS ?? SLOTS[slot]),
    password: password.parse(process.env.OWNER_PASSWORD),
  };
  try {
    const r = await createOwner(input);
    console.log(`Owner created: ${SLOTS[slot]} (${slot}) <${input.email}>`);
    console.log(r.registered ? "Both owners are registered with the 50/50 split." : "Now create the other owner; both are registered after the second one.");
  } catch (e) {
    if ((e as { code?: string }).code === "23505") {
      console.error("This owner (or this email/alias) already exists. Nothing was changed.");
      process.exitCode = 1;
    } else throw e;
  } finally {
    await closePool();
  }
}

main();
