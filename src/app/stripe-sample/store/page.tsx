import { Submit } from "@/components/forms";
import { requireViewer } from "@/server/auth/request";
import { buyAction } from "@/server/actions/stripeSample";
import { listAccounts, listProducts } from "@/server/stripeSample/connect";
import { PLATFORM_FEE_PERCENT } from "@/server/stripeSample/stripe";

/** Storefront: every product and every connected account, with a Buy button that opens Stripe's hosted checkout. */
export default async function StripeSampleStore({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireViewer();
  const { error } = await searchParams;

  // Both lists come straight from Stripe. A failure (for example a missing key) is shown, not thrown.
  let products: Awaited<ReturnType<typeof listProducts>> = [];
  let accounts: Awaited<ReturnType<typeof listAccounts>> = [];
  let loadError: string | null = null;
  try {
    [products, accounts] = await Promise.all([listProducts(), listAccounts()]);
  } catch (e) {
    loadError = e instanceof Error ? e.message : "Stripe couldn't be reached.";
  }
  const sellerName = new Map(accounts.map((a) => [a.id, a.displayName]));
  const money = (cents: number, currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);

  return (
    <>
      <h1 className="font-display text-[32px] leading-tight">Storefront</h1>
      {(error ?? loadError) && (
        <p role="alert" className="rounded-[var(--radius-md)] border border-danger/40 bg-danger/[0.06] px-4 py-3 text-[14px] text-danger">{error ?? loadError}</p>
      )}

      <section>
        <h2 className="mb-4 font-display text-[22px]">Products</h2>
        {products.length === 0 ? (
          <p className="text-[14px] text-stone">No products yet. Create one from the seller dashboard.</p>
        ) : (
          <ul className="space-y-4">
            {products.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-md)] border border-line-strong bg-ink-2/70 p-5">
                <div className="min-w-0">
                  <p className="text-[17px] text-ivory">{p.name}</p>
                  {p.description && <p className="text-[14px] text-stone">{p.description}</p>}
                  <p className="mt-1 text-[13px] text-ash">Sold by {sellerName.get(p.accountId) ?? p.accountId}</p>
                </div>
                <form action={buyAction} className="flex items-center gap-4">
                  <input type="hidden" name="productId" value={p.id} />
                  <span className="text-[17px] text-gold">{money(p.unitAmount, p.currency)}</span>
                  <Submit>Buy</Submit>
                </form>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-[13px] text-ash">The platform keeps {PLATFORM_FEE_PERCENT}% of each sale; the rest goes to the seller.</p>
      </section>

      <section>
        <h2 className="mb-4 font-display text-[22px]">Connected accounts</h2>
        {accounts.length === 0 ? (
          <p className="text-[14px] text-stone">No connected accounts yet.</p>
        ) : (
          <ul className="space-y-2 text-[14px]">
            {accounts.map((a) => (
              <li key={a.id}>{a.displayName} <code className="text-ash">{a.id}</code></li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
