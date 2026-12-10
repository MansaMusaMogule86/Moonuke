import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { migrate } from "../../scripts/migrate";
import { createOwner } from "@/server/services/accounts";
import { VERIFIED_OWNER_USER_IDS } from "@/server/auth/permissions";
import { closePool, system } from "./helpers";

// Production starts from an empty database (no seed): this is that path.
beforeEach(async () => {
  await closePool();
  await migrate(process.env.DATABASE_URL!, { reset: true, quiet: true });
});
afterAll(closePool);

const PW = "a-long-enough-test-password-1";
const count = (sql: string) => system((q) => q.one<{ n: number }>(sql)).then((r) => r!.n);

describe("owner bootstrap on an empty database", () => {
  it("creates both owners on their reserved ids and registers them 50/50 after the second", async () => {
    const jade = await createOwner({ id: VERIFIED_OWNER_USER_IDS.OWNER_001, email: "jad@example.test", password: PW, alias: "Jade" });
    expect(jade).toEqual({ id: VERIFIED_OWNER_USER_IDS.OWNER_001, registered: false });
    expect(await count(`select count(*)::int as n from app.platform_owners`)).toBe(0);

    const kael = await createOwner({ id: VERIFIED_OWNER_USER_IDS.OWNER_002, email: "kael@example.test", password: PW, alias: "Kael Veyre" });
    expect(kael.registered).toBe(true);
    const rows = await system((q) =>
      q.query<{ id: string; email: string; bps: number }>(
        `select po.id, u.email::text as email, a.percentage_basis_points as bps
           from app.platform_owners po join app.users u on u.id = po.auth_user_id
           join app.ownership_allocations a on a.owner_id = po.id and a.effective_to is null
          order by po.id`,
      ),
    );
    expect(rows).toEqual([
      { id: "OWNER_001", email: "jad@example.test", bps: 5000 },
      { id: "OWNER_002", email: "kael@example.test", bps: 5000 },
    ]);
  });

  it("refuses an owner on any other id, and a second run of the same slot", async () => {
    await expect(createOwner({ id: randomUUID(), email: "intruder@example.test", password: PW, alias: "Intruder" })).rejects.toThrow();
    await createOwner({ id: VERIFIED_OWNER_USER_IDS.OWNER_001, email: "jad@example.test", password: PW, alias: "Jade" });
    await expect(createOwner({ id: VERIFIED_OWNER_USER_IDS.OWNER_001, email: "jad2@example.test", password: PW, alias: "Jade Two" })).rejects.toThrow();
    expect(await count(`select count(*)::int as n from app.users where role = 'owner'`)).toBe(1);
  });
});
