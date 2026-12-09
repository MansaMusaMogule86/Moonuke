"use client";

import { useActionState } from "react";
import { FormMessage, Submit } from "@/components/forms";
import { Field } from "@/components/ui/Field";
import { CREATOR_CHOSEN_NAME_MAX_LENGTH, CREATOR_NAME_PREFIX } from "@/lib/creatorName";
import { idle } from "@/lib/forms";
import { upgradeToCreatorAction } from "@/server/actions/auth";

/** Shown to a signed-in fan who opens a creator invitation issued to their address. */
export function UpgradeForm({ token }: { token: string }) {
  const [state, action] = useActionState(upgradeToCreatorAction.bind(null, token), idle);
  return (
    <form action={action} className="space-y-8" noValidate>
      <FormMessage state={state} />
      <Field
        label="Your creator name"
        name="alias"
        required
        maxLength={CREATOR_CHOSEN_NAME_MAX_LENGTH}
        placeholder="Miriam"
        defaultValue={state.values?.alias}
        hint={`Shown publicly as "${CREATOR_NAME_PREFIX} <name>". Your fan alias stays as it is in Fan View.`}
        error={state.fields?.alias}
      />
      <Submit>Become a creator</Submit>
    </form>
  );
}
