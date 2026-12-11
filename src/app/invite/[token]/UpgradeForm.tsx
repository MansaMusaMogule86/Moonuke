"use client";

import { useActionState } from "react";
import { FormMessage, Submit } from "@/components/forms";
import { DivaNameField } from "@/components/forms/DivaNameField";
import { idle } from "@/lib/forms";
import { upgradeToCreatorAction } from "@/server/actions/auth";

/** Shown to a signed-in fan who opens a creator invitation issued to their address. */
export function UpgradeForm({ token, defaultName, approved }: { token: string; defaultName?: string; approved?: boolean }) {
  const [state, action] = useActionState(upgradeToCreatorAction.bind(null, token), idle);
  return (
    <form action={action} className="space-y-8" noValidate>
      <FormMessage state={state} />
      <DivaNameField
        label="Your creator name"
        name="alias"
        required
        placeholder="Miriam"
        defaultValue={state.values?.alias ?? defaultName}
        hint="Only the part after Diva is yours to choose. Your fan alias stays as it is in Fan View."
        error={state.fields?.alias}
      />
      <Submit>{approved ? "Open my Studio" : "Become a creator"}</Submit>
    </form>
  );
}
