"use client";

import { Eye, EyeOff, KeyRound, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

type SettingsResponse = {
  error?: string;
  name?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readSettingsResponse(
  response: Response,
): Promise<SettingsResponse> {
  let result: unknown;
  try {
    result = await response.json();
  } catch {
    return { error: "The server returned an invalid response." };
  }

  if (!isRecord(result)) {
    return { error: "The server returned an invalid response." };
  }

  return {
    error: typeof result.error === "string" ? result.error : undefined,
    name: typeof result.name === "string" ? result.name : undefined,
  };
}

function PasswordInput({
  id,
  label,
  value,
  onChange,
  autoComplete,
  minLength,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  minLength?: number;
}) {
  const [visible, setVisible] = useState(false);
  const inputClassName =
    "w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2.5 pr-11 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-accent/70 focus:ring-2 focus:ring-accent/15";

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-zinc-300">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          required
          type={visible ? "text" : "password"}
          minLength={minLength}
          maxLength={72}
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={inputClassName}
        />
        <button
          type="button"
          aria-label={
            visible
              ? `Hide ${label.toLowerCase()}`
              : `Show ${label.toLowerCase()}`
          }
          aria-pressed={visible}
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => setVisible((current) => !current)}
          className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-zinc-50 transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {visible ? (
            <EyeOff aria-hidden="true" className="size-4" />
          ) : (
            <Eye aria-hidden="true" className="size-4" />
          )}
        </button>
      </div>
    </div>
  );
}

export default function UserSettingsForm({
  initialName,
}: {
  initialName: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [nameError, setNameError] = useState("");
  const [nameSaved, setNameSaved] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const inputClassName =
    "w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-accent/70 focus:ring-2 focus:ring-accent/15";

  async function handleNameSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setNameError("");
    setNameSaved(false);
    setSavingName(true);

    try {
      const response = await fetch("/api/user/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const result = await readSettingsResponse(response);

      if (!response.ok) {
        setNameError(result.error || "Could not update your name.");
        return;
      }

      setName(result.name ?? name.trim());
      setNameSaved(true);
      router.refresh();
    } catch {
      setNameError("Could not reach the server. Please try again.");
    } finally {
      setSavingName(false);
    }
  }

  async function handlePasswordSubmit(
    event: React.SubmitEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    setPasswordError("");
    setPasswordSaved(false);

    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    setSavingPassword(true);
    try {
      const response = await fetch("/api/user/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result = await readSettingsResponse(response);

      if (!response.ok) {
        setPasswordError(result.error || "Could not update your password.");
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSaved(true);
    } catch {
      setPasswordError("Could not reach the server. Please try again.");
    } finally {
      setSavingPassword(false);
    }
  }

  const buttonClassName =
    "inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900 disabled:cursor-not-allowed disabled:opacity-60";

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 sm:p-6">
        <div className="mb-5">
          <h2 className="text-base font-semibold text-zinc-100">Your name</h2>
          <p className="mt-1 text-sm text-zinc-400">
            This name appears on your account.
          </p>
        </div>
        <form onSubmit={handleNameSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="settings-name"
              className="block text-sm font-medium text-zinc-300"
            >
              Name
            </label>
            <input
              id="settings-name"
              required
              maxLength={100}
              autoComplete="name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setNameSaved(false);
              }}
              className={inputClassName}
            />
          </div>
          {nameError && (
            <p role="alert" className="text-sm text-red-400">
              {nameError}
            </p>
          )}
          {nameSaved && (
            <output className="text-sm text-accent">Name updated.</output>
          )}
          <button
            type="submit"
            disabled={savingName}
            className={buttonClassName}
          >
            <Save aria-hidden="true" className="size-4" />
            {savingName ? "Saving…" : "Save name"}
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 sm:p-6">
        <div className="mb-5">
          <h2 className="text-base font-semibold text-zinc-100">Password</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Confirm your current password before choosing a new one.
          </p>
        </div>
        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          <PasswordInput
            id="settings-current-password"
            label="Current password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={setCurrentPassword}
          />
          <PasswordInput
            id="settings-new-password"
            label="New password"
            autoComplete="new-password"
            minLength={8}
            value={newPassword}
            onChange={setNewPassword}
          />
          <PasswordInput
            id="settings-confirm-password"
            label="Confirm new password"
            autoComplete="new-password"
            minLength={8}
            value={confirmPassword}
            onChange={setConfirmPassword}
          />
          {passwordError && (
            <p role="alert" className="text-sm text-red-400">
              {passwordError}
            </p>
          )}
          {passwordSaved && (
            <output className="text-sm text-accent">Password updated.</output>
          )}
          <button
            type="submit"
            disabled={savingPassword}
            className={buttonClassName}
          >
            <KeyRound aria-hidden="true" className="size-4" />
            {savingPassword ? "Updating…" : "Change password"}
          </button>
        </form>
      </section>
    </div>
  );
}
