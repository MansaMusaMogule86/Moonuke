import { cookies } from "next/headers";
import type { Metadata } from "next";
import { AuthShell } from "@/components/layout/AuthShell";
import { Button } from "@/components/ui/Button";
import { getViewer, RECRUIT_COOKIE } from "@/server/auth/request";
import { requestMeta } from "@/server/auth/request";
import { isAppError } from "@/server/errors";
import { inspectInvitation } from "@/server/services/accounts";
import { hitIp, LIMITS } from "@/server/services/rateLimit";
import { ActivateForm } from "./ActivateForm";
import { ApplyForm } from "./ApplyForm";
import { UpgradeForm } from "./UpgradeForm";

// The token is a credential: never index it, never leak it in a Referer.
export const metadata: Metadata = { title: "Your invitation", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const meta = await requestMeta();

  let limited = false;
  try {
    await hitIp("invite:view", meta.ipHash, LIMITS.inviteView);
  } catch (e) {
    if (!isAppError(e)) throw e;
    limited = true;
  }
  const invitation = limited ? null : await inspectInvitation(token);

  if (!invitation) {
    return (
      <AuthShell
        eyebrow="Invitation"
        title={
          <>
            This invitation is <em className="text-metal">closed.</em>
          </>
        }
        lede={
          <p>
            {limited
              ? "Too many attempts from this connection. Please wait a few minutes and try again."
              : "This invitation is no longer valid. It may have expired, been used, or been withdrawn. Ask the person who invited you to request a new one."}
          </p>
        }
      >
        <div className="flex flex-wrap gap-3">
          <Button href="/signin" variant="outline">
            I already have an account
          </Button>
          <Button href="/#creators" variant="ghost">
            Creator Access
          </Button>
          <Button href="/" variant="ghost">
            Back home
          </Button>
        </div>
      </AuthShell>
    );
  }

  const roleLabel = invitation.role === "creator" ? "creator" : "member";
  if (invitation.activation) {
    return (
      <AuthShell
        eyebrow="Invitation · creator"
        title={<>Activate your <em className="text-metal">creator account.</em></>}
        lede={
          <p>
            Creator accounts are by invitation only. Enter the temporary password you were given separately, then
            choose your own. Then sign in to open your studio. Two-step sign-in is optional; you can turn it on in Account security.
          </p>
        }
      >
        <ActivateForm token={token} />
      </AuthShell>
    );
  }
  // A signed-in fan opening a creator link for their own address upgrades that account (A27).
  const viewer = invitation.role === "creator" && invitation.emailLocked ? await getViewer() : null;
  if (viewer && viewer.role === "member" && viewer.status === "active" && viewer.mfa !== "pending") {
    return (
      <AuthShell
        eyebrow="Invitation · creator"
        title={<>Turn your account into a <em className="text-metal">creator account.</em></>}
        lede={
          <p>
            {invitation.approvedApplicant
              ? "You're signed in as a fan, and your creator application is approved. Confirm your Diva name and your Studio opens straight away. This link only works for the address it was sent to."
              : "You're signed in as a fan. Choose your creator name and your account becomes a creator account. Our team then reviews it, and Studio opens once it's approved. This link only works for the address it was sent to."}
          </p>
        }
      >
        <UpgradeForm token={token} defaultName={invitation.approvedApplicant?.name} approved={!!invitation.approvedApplicant} />
      </AuthShell>
    );
  }
  return (
    <AuthShell
      eyebrow={`Invitation · ${roleLabel}`}
      title={
        invitation.approvedApplicant ? (
          <>
            You&apos;re <em className="text-metal">approved.</em>
          </>
        ) : (
          <>
            You&apos;ve been <em className="text-metal">invited.</em>
          </>
        )
      }
      lede={
        <p>
          {invitation.approvedApplicant
            ? "Welcome to DivaFans. Check your Diva name, choose a password, and your Studio opens straight away."
            : "Choose the name creators will see. Your email stays private. After you apply, our team reviews your request, and your account opens once it's approved."}
        </p>
      }
    >
      <ApplyForm token={token} emailLocked={invitation.emailLocked} role={invitation.role} recruitCode={(await cookies()).get(RECRUIT_COOKIE)?.value ?? null} approvedApplicant={invitation.approvedApplicant} />
    </AuthShell>
  );
}
