"use client";

import {
  AlertTriangle,
  Check,
  Clipboard,
  Eye,
  Plus,
  RefreshCw,
  Save,
  Search,
  Shield,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { normalizePhoneNumber } from "@/lib/phone";

type UserRole = "ADMIN" | "STAFF";

type ManagedUser = {
  id: number;
  phone: string;
  name: string | null;
  username: string | null;
  dealership: string;
  role: UserRole;
  isActivated: boolean;
  isDeleted: boolean;
  deletedAt: string | null;
  deletionReason: string | null;
  activationExpiresAt: string | null;
  membershipType: "NONE" | "MONTHLY" | "PERMANENT";
  membershipExpiresAt: string | null;
  reportStats: {
    submitted: number;
    against: number;
    dismissed: number;
    upheld: number;
  };
  createdAt: string;
  activationCode?: string | null;
};

type NumberConflict = {
  kind: "registered" | "deleted" | "permanentlyDeleted";
  phone: string;
  name: string | null;
  username: string | null;
  dealership: string | null;
  role: UserRole | null;
  isActivated: boolean | null;
  reason: string | null;
  deletedAt: string | null;
};

type ApiResult = {
  error?: string;
  users?: ManagedUser[];
  activationCode?: string;
  expiresAt?: string;
  conflict?: NumberConflict;
};

const MONTH_CHOICES = Array.from({ length: 12 }, (_, index) => index + 1);

type Dialog =
  | { kind: "issued" }
  | { kind: "codes" }
  | { kind: "duplicate"; conflict: NumberConflict; message: string }
  | { kind: "delete"; user: ManagedUser }
  | { kind: "permanent"; user: ManagedUser };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isManagedUser(value: unknown): value is ManagedUser {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "number" &&
    typeof value.phone === "string" &&
    (typeof value.name === "string" || value.name === null) &&
    (typeof value.username === "string" || value.username === null) &&
    typeof value.dealership === "string" &&
    (value.role === "ADMIN" || value.role === "STAFF") &&
    typeof value.isActivated === "boolean" &&
    typeof value.isDeleted === "boolean" &&
    (typeof value.deletedAt === "string" || value.deletedAt === null) &&
    (typeof value.deletionReason === "string" ||
      value.deletionReason === null) &&
    (typeof value.activationExpiresAt === "string" ||
      value.activationExpiresAt === null) &&
    (value.membershipType === "NONE" ||
      value.membershipType === "MONTHLY" ||
      value.membershipType === "PERMANENT") &&
    (typeof value.membershipExpiresAt === "string" ||
      value.membershipExpiresAt === null) &&
    isRecord(value.reportStats) &&
    typeof value.reportStats.submitted === "number" &&
    typeof value.reportStats.against === "number" &&
    typeof value.reportStats.dismissed === "number" &&
    typeof value.reportStats.upheld === "number" &&
    typeof value.createdAt === "string" &&
    (typeof value.activationCode === "string" ||
      value.activationCode === null ||
      value.activationCode === undefined)
  );
}

function getNumberConflict(
  record: Record<string, unknown>,
): NumberConflict | undefined {
  const deletedUser = isRecord(record.deletedUser) ? record.deletedUser : null;
  const deletedNumber = isRecord(record.deletedNumber)
    ? record.deletedNumber
    : null;
  const existingUser = isRecord(record.existingUser)
    ? record.existingUser
    : null;
  const source = deletedUser ?? deletedNumber ?? existingUser;
  if (!source || typeof source.phone !== "string") return undefined;

  const kind: NumberConflict["kind"] = deletedNumber
    ? "permanentlyDeleted"
    : deletedUser || source.isDeleted === true
      ? "deleted"
      : "registered";

  return {
    kind,
    phone: source.phone,
    name: typeof source.name === "string" ? source.name : null,
    username: typeof source.username === "string" ? source.username : null,
    dealership:
      typeof source.dealership === "string" ? source.dealership : null,
    role:
      source.role === "ADMIN" || source.role === "STAFF" ? source.role : null,
    isActivated:
      typeof source.isActivated === "boolean" ? source.isActivated : null,
    reason:
      typeof source.reason === "string"
        ? source.reason
        : typeof source.deletionReason === "string"
          ? source.deletionReason
          : null,
    deletedAt:
      source.deletedAt instanceof Date
        ? source.deletedAt.toISOString()
        : typeof source.deletedAt === "string"
          ? source.deletedAt
          : null,
  };
}

async function readApiResult(response: Response): Promise<ApiResult> {
  let value: unknown;
  try {
    value = await response.json();
  } catch {
    return { error: "The server returned an invalid response." };
  }
  if (!isRecord(value)) {
    return { error: "The server returned an invalid response." };
  }

  return {
    error: typeof value.error === "string" ? value.error : undefined,
    users: Array.isArray(value.users)
      ? value.users.filter(isManagedUser)
      : undefined,
    activationCode:
      typeof value.activationCode === "string"
        ? value.activationCode
        : undefined,
    expiresAt:
      typeof value.expiresAt === "string" ? value.expiresAt : undefined,
    conflict: getNumberConflict(value),
  };
}

function getStatus(user: ManagedUser, now: number) {
  if (user.isDeleted) return { label: "Deleted", className: "text-red-300" };
  if (user.isActivated) {
    if (user.membershipType === "PERMANENT") {
      return { label: "Permanent", className: "text-accent" };
    }
    if (
      user.membershipType === "MONTHLY" &&
      user.membershipExpiresAt &&
      new Date(user.membershipExpiresAt).getTime() > now
    ) {
      return { label: "Monthly member", className: "text-accent" };
    }
    return { label: "Membership expired", className: "text-red-300" };
  }
  if (
    user.activationExpiresAt &&
    new Date(user.activationExpiresAt).getTime() > now
  ) {
    return { label: "Awaiting activation", className: "text-amber-300" };
  }
  return { label: "Code expired", className: "text-zinc-400" };
}

function getRemainingTime(expiresAt: string, now: number) {
  const remaining = Math.max(0, new Date(expiresAt).getTime() - now);
  const hours = Math.floor(remaining / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  return `${hours}h ${minutes}m remaining`;
}

function getActivationLink(phone: string, activationCode: string) {
  const details = new URLSearchParams({ phone, activationCode });
  return `/activate#${details.toString()}`;
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="presentation"
    >
      <button
        aria-label="Close dialog"
        className="absolute inset-0 w-full cursor-default"
        onClick={onClose}
        type="button"
      />
      <section
        aria-labelledby="admin-dialog-title"
        aria-modal="true"
        className="relative z-10 max-h-[min(85vh,48rem)] w-full max-w-xl overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-900 p-5 shadow-2xl sm:p-6"
        role="dialog"
      >
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2
            className="text-lg font-semibold text-zinc-100"
            id="admin-dialog-title"
          >
            {title}
          </h2>
          <button
            aria-label="Close dialog"
            className="rounded-lg p-2 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

export default function AdminUsersPanel() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [savingUserId, setSavingUserId] = useState<number | null>(null);
  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [phone, setPhone] = useState("");
  const [dealership, setDealership] = useState("");
  const [reissueUserId, setReissueUserId] = useState<number | null>(null);
  const [issuingCode, setIssuingCode] = useState(false);
  const [issuedCode, setIssuedCode] = useState<{
    phone: string;
    code: string;
    expiresAt: string;
  } | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [search, setSearch] = useState("");
  const [showroom, setShowroom] = useState("all");
  const [deletionReason, setDeletionReason] = useState("");
  const [permanentConfirmation, setPermanentConfirmation] = useState("");
  const [copied, setCopied] = useState(false);

  const loadUsers = useCallback(async (includeCodes = false) => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch(
        `/api/admin/whitelist${includeCodes ? "?revealCodes=true" : ""}`,
        { cache: "no-store" },
      );
      const result = await readApiResult(response);
      if (!response.ok) {
        setLoadError(result.error || "Could not load user accounts.");
        return false;
      }

      setUsers(result.users ?? []);
      return true;
    } catch {
      setLoadError("Could not reach the server. Please try again.");
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const showrooms = useMemo(
    () =>
      [...new Set(users.map((user) => user.dealership))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [users],
  );
  const filteredUsers = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return users.filter((user) => {
      const matchesSearch =
        !normalizedSearch ||
        user.phone.toLocaleLowerCase().includes(normalizedSearch) ||
        user.name?.toLocaleLowerCase().includes(normalizedSearch) ||
        user.username?.toLocaleLowerCase().includes(normalizedSearch);
      return (
        matchesSearch && (showroom === "all" || user.dealership === showroom)
      );
    });
  }, [search, showroom, users]);
  const activeUsers = filteredUsers.filter((user) => !user.isDeleted);
  const deletedUsers = filteredUsers.filter((user) => user.isDeleted);

  const inputClassName =
    "w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-accent/70 focus:ring-2 focus:ring-accent/15";
  const buttonClassName =
    "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-zinc-700 px-3 py-2 text-sm text-zinc-200 transition hover:border-accent/50 hover:text-accent disabled:cursor-not-allowed disabled:opacity-60";

  function closeDialog() {
    if (dialog?.kind === "codes") {
      setUsers((current) =>
        current.map((user) => {
          const sanitized = { ...user };
          delete sanitized.activationCode;
          return sanitized;
        }),
      );
    }
    if (dialog?.kind === "issued") setIssuedCode(null);
    setDialog(null);
  }

  async function issueCodeFor(phoneToIssue: string, overrideDeleted = false) {
    setActionError("");
    setActionNotice("");
    setIssuedCode(null);
    setIssuingCode(true);
    try {
      const response = await fetch("/api/admin/whitelist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: phoneToIssue,
          dealership,
          ...(overrideDeleted
            ? { overrideDeleted: true }
            : reissueUserId
              ? { reissue: true }
              : {}),
        }),
      });
      const result = await readApiResult(response);
      if (!response.ok || !result.activationCode || !result.expiresAt) {
        if (result.conflict) {
          setDialog({
            kind: "duplicate",
            conflict: result.conflict,
            message: result.error || "This number is already registered.",
          });
        } else {
          setDialog(null);
          setActionError(result.error || "Could not issue an activation code.");
        }
        return;
      }

      setIssuedCode({
        phone: phoneToIssue.trim(),
        code: result.activationCode,
        expiresAt: result.expiresAt,
      });
      setDialog({ kind: "issued" });
      setPhone("");
      setDealership("");
      setReissueUserId(null);
      await loadUsers();
    } catch {
      setDialog(null);
      setActionError("Could not reach the server. Please try again.");
    } finally {
      setIssuingCode(false);
    }
  }

  async function handleIssueCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await issueCodeFor(phone);
  }

  async function handleAddDeletedNumberAnyway() {
    if (dialog?.kind !== "duplicate" || dialog.conflict.kind === "registered") {
      return;
    }

    await issueCodeFor(dialog.conflict.phone, true);
  }

  async function handleSaveUser(
    event: FormEvent<HTMLFormElement>,
    userId: number,
  ) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setActionError("");
    setActionNotice("");
    setSavingUserId(userId);
    const update = {
      name: String(formData.get("name") ?? ""),
      phone: normalizePhoneNumber(String(formData.get("phone") ?? "")),
      dealership: String(formData.get("dealership") ?? ""),
      role: String(formData.get("role") ?? ""),
    };

    try {
      const response = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(update),
      });
      const result = await readApiResult(response);
      if (!response.ok) {
        setActionError(result.error || "Could not update this account.");
        return;
      }

      setEditingUserId(null);
      setActionNotice("Account details updated.");
      await loadUsers();
    } catch {
      setActionError("Could not reach the server. Please try again.");
    } finally {
      setSavingUserId(null);
    }
  }

  async function handleMembershipChange(
    event: FormEvent<HTMLFormElement>,
    userId: number,
  ) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const membershipOption = String(formData.get("membershipOption") ?? "NONE");
    const isMonthly = membershipOption.startsWith("MONTHLY:");
    const membershipType = isMonthly
      ? "MONTHLY"
      : membershipOption === "PERMANENT"
        ? "PERMANENT"
        : "NONE";
    const membershipMonths = isMonthly
      ? Number(membershipOption.slice("MONTHLY:".length))
      : undefined;
    setSavingUserId(userId);
    setActionError("");
    setActionNotice("");
    try {
      const response = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          membershipType,
          ...(membershipMonths !== undefined ? { membershipMonths } : {}),
        }),
      });
      const result = await readApiResult(response);
      if (!response.ok) {
        setActionError(result.error || "Could not update membership.");
        return;
      }
      setActionNotice("Membership updated and the user was notified.");
      await loadUsers();
    } catch {
      setActionError("Could not reach the server. Please try again.");
    } finally {
      setSavingUserId(null);
    }
  }

  async function handleSoftDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (dialog?.kind !== "delete") return;
    const user = dialog.user;
    setSavingUserId(user.id);
    setActionError("");
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDeleted: true, deletionReason }),
      });
      const result = await readApiResult(response);
      if (!response.ok) {
        setActionError(result.error || "Could not delete this account.");
        return;
      }

      setDialog(null);
      setDeletionReason("");
      setActionNotice("Account deleted and its sessions revoked.");
      await loadUsers();
    } catch {
      setActionError("Could not reach the server. Please try again.");
    } finally {
      setSavingUserId(null);
    }
  }

  async function handleRestore(user: ManagedUser) {
    setSavingUserId(user.id);
    setActionError("");
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDeleted: false }),
      });
      const result = await readApiResult(response);
      if (!response.ok) {
        setActionError(result.error || "Could not restore this account.");
        return;
      }

      setActionNotice("Account restored. The user can sign in again.");
      await loadUsers();
    } catch {
      setActionError("Could not reach the server. Please try again.");
    } finally {
      setSavingUserId(null);
    }
  }

  async function handlePermanentDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (dialog?.kind !== "permanent") return;
    const user = dialog.user;
    setSavingUserId(user.id);
    setActionError("");
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: permanentConfirmation }),
      });
      const result = await readApiResult(response);
      if (!response.ok) {
        setActionError(result.error || "Could not permanently delete account.");
        return;
      }

      setDialog(null);
      setPermanentConfirmation("");
      setActionNotice(
        "Account permanently removed. Its phone number remains blocked.",
      );
      await loadUsers();
    } catch {
      setActionError("Could not reach the server. Please try again.");
    } finally {
      setSavingUserId(null);
    }
  }

  async function handleShowCodes() {
    setActionError("");
    const loaded = await loadUsers(true);
    if (loaded) setDialog({ kind: "codes" });
  }

  async function handleCopyLink(phoneToCopy: string, code: string) {
    try {
      const link = new URL(
        getActivationLink(phoneToCopy, code),
        window.location.origin,
      );
      await navigator.clipboard.writeText(link.toString());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setActionError("Could not copy the activation link. Please try again.");
    }
  }

  const validCodes = users.filter(
    (user) =>
      !user.isDeleted &&
      !user.isActivated &&
      user.activationCode &&
      user.activationExpiresAt &&
      new Date(user.activationExpiresAt).getTime() > now,
  );

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-accent">Administration</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Manage users
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Manage member access and issue one-time activation codes.
          </p>
        </div>
        <button
          className={buttonClassName}
          disabled={loading}
          onClick={() => void loadUsers()}
          type="button"
        >
          <RefreshCw
            aria-hidden="true"
            className={`size-4 ${loading ? "animate-spin" : ""}`}
          />
          Refresh
        </button>
      </header>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 sm:p-6">
        <div className="mb-5">
          <h2 className="text-lg font-semibold">Add a member</h2>
          <p className="mt-1 text-sm leading-6 text-zinc-400">
            Verify the member in person, then give them the one-time code. It
            expires after 24 hours.
          </p>
        </div>
        <form
          className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={handleIssueCode}
        >
          <label className="space-y-1.5">
            <span className="block text-sm font-medium text-zinc-300">
              Phone number
            </span>
            <input
              autoComplete="tel"
              className={inputClassName}
              maxLength={32}
              onChange={(event) =>
                setPhone(normalizePhoneNumber(event.target.value))
              }
              placeholder="01700000000"
              required
              type="tel"
              value={phone}
            />
          </label>
          <label className="space-y-1.5">
            <span className="block text-sm font-medium text-zinc-300">
              Showroom
            </span>
            <input
              className={inputClassName}
              maxLength={120}
              onChange={(event) => setDealership(event.target.value)}
              required
              value={dealership}
            />
          </label>
          <button
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-60"
            disabled={issuingCode}
            type="submit"
          >
            <Plus aria-hidden="true" className="size-4" />
            {issuingCode
              ? "Issuing…"
              : reissueUserId
                ? "Issue replacement code"
                : "Issue code"}
          </button>
        </form>
      </section>

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Member accounts</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Search by username or phone, and filter by showroom.
            </p>
          </div>
          <button
            className={buttonClassName}
            disabled={loading}
            onClick={() => void handleShowCodes()}
            type="button"
          >
            <Eye aria-hidden="true" className="size-4" />
            View valid codes
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_16rem]">
          <label className="relative">
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500"
            />
            <input
              aria-label="Search users by username or phone number"
              className={`${inputClassName} pl-9`}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search username or phone"
              value={search}
            />
          </label>
          <label>
            <span className="sr-only">Filter by showroom</span>
            <select
              className={`${inputClassName} appearance-none`}
              onChange={(event) => setShowroom(event.target.value)}
              value={showroom}
            >
              <option value="all">All showrooms</option>
              {showrooms.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {(loadError || actionError) && (
          <p
            className="rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300"
            role="alert"
          >
            {actionError || loadError}
          </p>
        )}
        {actionNotice && (
          <output className="block rounded-xl border border-accent/20 bg-accent/5 px-4 py-3 text-sm text-accent">
            {actionNotice}
          </output>
        )}

        {loading ? (
          <p className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 text-sm text-zinc-400">
            Loading accounts…
          </p>
        ) : (
          <>
            <div className="space-y-3">
              {activeUsers.length === 0 && (
                <p className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 text-sm text-zinc-400">
                  No active accounts match these filters.
                </p>
              )}
              {activeUsers.map((user) => {
                const status = getStatus(user, now);
                const isEditing = editingUserId === user.id;
                const canReissue = !user.isActivated;
                const codeIsValid =
                  user.activationExpiresAt !== null &&
                  new Date(user.activationExpiresAt).getTime() > now &&
                  !user.isActivated;

                return (
                  <article
                    className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 sm:p-5"
                    key={user.id}
                  >
                    {isEditing ? (
                      <form
                        className="grid gap-4 sm:grid-cols-2"
                        onSubmit={(event) =>
                          void handleSaveUser(event, user.id)
                        }
                      >
                        <label className="space-y-1.5">
                          <span className="block text-xs font-medium text-zinc-400">
                            Name
                          </span>
                          <input
                            className={inputClassName}
                            defaultValue={user.name ?? ""}
                            maxLength={100}
                            name="name"
                            required
                          />
                        </label>
                        <label className="space-y-1.5">
                          <span className="block text-xs font-medium text-zinc-400">
                            Phone
                          </span>
                          <input
                            className={inputClassName}
                            defaultValue={user.phone}
                            maxLength={32}
                            name="phone"
                            onChange={(event) => {
                              event.currentTarget.value = normalizePhoneNumber(
                                event.currentTarget.value,
                              );
                            }}
                            required
                          />
                        </label>
                        <label className="space-y-1.5">
                          <span className="block text-xs font-medium text-zinc-400">
                            Showroom
                          </span>
                          <input
                            className={inputClassName}
                            defaultValue={user.dealership}
                            maxLength={120}
                            name="dealership"
                            required
                          />
                        </label>
                        <label className="space-y-1.5">
                          <span className="block text-xs font-medium text-zinc-400">
                            Role
                          </span>
                          <select
                            className={`${inputClassName} appearance-none`}
                            defaultValue={user.role}
                            name="role"
                          >
                            <option value="STAFF">Staff</option>
                            <option value="ADMIN">Administrator</option>
                          </select>
                        </label>
                        <div className="flex gap-2 sm:col-span-2">
                          <button
                            className="inline-flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-zinc-950 hover:bg-accent/90 disabled:opacity-60"
                            disabled={savingUserId === user.id}
                            type="submit"
                          >
                            <Save aria-hidden="true" className="size-4" />
                            {savingUserId === user.id ? "Saving…" : "Save"}
                          </button>
                          <button
                            className={buttonClassName}
                            onClick={() => setEditingUserId(null)}
                            type="button"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
                            {user.role === "ADMIN" ? (
                              <Shield aria-hidden="true" className="size-5" />
                            ) : (
                              <UserRound
                                aria-hidden="true"
                                className="size-5"
                              />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <h3 className="truncate font-semibold text-zinc-100">
                                {user.name || user.username || "Name not set"}
                              </h3>
                              <span className={`text-xs ${status.className}`}>
                                {status.label}
                              </span>
                            </div>
                            <p className="mt-1 text-sm text-zinc-400">
                              {user.phone} · {user.dealership}
                            </p>
                            {user.username && (
                              <p className="mt-1 text-xs text-zinc-500">
                                @{user.username}
                              </p>
                            )}
                            <p className="mt-1 text-xs text-zinc-500">
                              {user.role === "ADMIN"
                                ? "Administrator"
                                : "Staff"}
                            </p>
                            <p className="mt-2 text-xs text-zinc-400">
                              Reports: {user.reportStats.submitted} submitted ·{" "}
                              {user.reportStats.against} against ·{" "}
                              {user.reportStats.dismissed} dismissed ·{" "}
                              {user.reportStats.upheld} upheld
                            </p>
                            {user.membershipType === "MONTHLY" &&
                              user.membershipExpiresAt && (
                                <p className="mt-1 text-xs text-zinc-500">
                                  Membership ends{" "}
                                  {new Date(
                                    user.membershipExpiresAt,
                                  ).toLocaleDateString()}
                                </p>
                              )}
                            {codeIsValid && user.activationExpiresAt && (
                              <p className="mt-2 text-xs text-amber-300">
                                {getRemainingTime(
                                  user.activationExpiresAt,
                                  now,
                                )}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {canReissue && (
                            <button
                              className={buttonClassName}
                              onClick={() => {
                                setReissueUserId(user.id);
                                setPhone(user.phone);
                                setDealership(user.dealership);
                                document
                                  .querySelector<HTMLInputElement>(
                                    'input[type="tel"]',
                                  )
                                  ?.focus();
                              }}
                              type="button"
                            >
                              Reissue code
                            </button>
                          )}
                          <button
                            className={buttonClassName}
                            onClick={() => setEditingUserId(user.id)}
                            type="button"
                          >
                            Edit
                          </button>
                          <button
                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-red-900/70 px-3 py-2 text-sm text-red-300 transition hover:border-red-700 hover:bg-red-950/30"
                            onClick={() => {
                              setDeletionReason("");
                              setDialog({ kind: "delete", user });
                            }}
                            type="button"
                          >
                            <Trash2 aria-hidden="true" className="size-4" />
                            Delete
                          </button>
                        </div>
                      </div>
                    )}
                    {!isEditing && !user.isDeleted && (
                      <form
                        className="mt-4 flex flex-wrap items-end gap-2 border-t border-zinc-800 pt-4"
                        onSubmit={(event) =>
                          void handleMembershipChange(event, user.id)
                        }
                      >
                        <label className="min-w-40 flex-1 text-xs text-zinc-400">
                          Membership
                          <select
                            name="membershipOption"
                            defaultValue={
                              user.membershipType === "MONTHLY"
                                ? "MONTHLY:1"
                                : user.membershipType
                            }
                            className={`${inputClassName} mt-1`}
                          >
                            <option value="NONE">No membership</option>
                            <option value="PERMANENT">Permanent</option>
                            {MONTH_CHOICES.map((month) => (
                              <option key={month} value={`MONTHLY:${month}`}>
                                {month} month{month === 1 ? "" : "s"}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          className={`${buttonClassName} bg-zinc-950`}
                          disabled={savingUserId === user.id}
                          type="submit"
                        >
                          {savingUserId === user.id
                            ? "Saving…"
                            : "Update membership"}
                        </button>
                      </form>
                    )}
                  </article>
                );
              })}
            </div>

            <section className="space-y-3 pt-6">
              <div>
                <h3 className="text-base font-semibold text-zinc-200">
                  Deleted users
                </h3>
                <p className="mt-1 text-sm text-zinc-500">
                  Deleted accounts remain recoverable until permanently removed.
                </p>
              </div>
              {deletedUsers.length === 0 ? (
                <p className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 text-sm text-zinc-500">
                  No deleted accounts match these filters.
                </p>
              ) : (
                deletedUsers.map((user) => (
                  <article
                    className="rounded-2xl border border-red-950/70 bg-zinc-900/40 p-4 sm:p-5"
                    key={user.id}
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h4 className="font-medium text-zinc-200">
                          {user.name || user.username || "Name not set"}
                        </h4>
                        <p className="mt-1 text-sm text-zinc-400">
                          {user.phone} · {user.dealership}
                        </p>
                        <p className="mt-2 text-sm text-red-300">
                          Reason: {user.deletionReason || "No reason recorded"}
                        </p>
                        {user.deletedAt && (
                          <p className="mt-1 text-xs text-zinc-500">
                            Deleted {new Date(user.deletedAt).toLocaleString()}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          className={buttonClassName}
                          disabled={savingUserId === user.id}
                          onClick={() => void handleRestore(user)}
                          type="button"
                        >
                          Restore
                        </button>
                        <button
                          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-red-900/70 px-3 py-2 text-sm text-red-300 transition hover:border-red-700 hover:bg-red-950/30"
                          onClick={() => {
                            setPermanentConfirmation("");
                            setDialog({ kind: "permanent", user });
                          }}
                          type="button"
                        >
                          <Trash2 aria-hidden="true" className="size-4" />
                          Permanently delete
                        </button>
                      </div>
                    </div>
                  </article>
                ))
              )}
            </section>
          </>
        )}
      </section>

      {dialog?.kind === "issued" && issuedCode && (
        <Modal onClose={closeDialog} title="Activation code issued">
          <p className="text-sm text-zinc-400">
            Share this one-time activation link with {issuedCode.phone}. It
            expires {new Date(issuedCode.expiresAt).toLocaleString()}.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-zinc-950 p-3">
            <a
              className="min-w-0 flex-1 break-all font-mono text-sm text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
              href={getActivationLink(issuedCode.phone, issuedCode.code)}
            >
              Open activation page
            </a>
            <button
              aria-label="Copy activation link"
              className={buttonClassName}
              onClick={() =>
                void handleCopyLink(issuedCode.phone, issuedCode.code)
              }
              type="button"
            >
              {copied ? (
                <Check aria-hidden="true" className="size-4" />
              ) : (
                <Clipboard aria-hidden="true" className="size-4" />
              )}
              {copied ? "Copied" : "Copy link"}
            </button>
          </div>
        </Modal>
      )}

      {dialog?.kind === "codes" && (
        <Modal onClose={closeDialog} title="Valid activation codes">
          {validCodes.length === 0 ? (
            <p className="text-sm text-zinc-400">
              There are no valid activation codes.
            </p>
          ) : (
            <div className="space-y-3">
              {validCodes.map((user) => (
                <div
                  className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4"
                  key={user.id}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-zinc-100">
                        {user.name || user.phone}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {user.phone} · {user.dealership}
                      </p>
                    </div>
                    {user.activationExpiresAt && (
                      <span className="text-xs text-amber-300">
                        {getRemainingTime(user.activationExpiresAt, now)}
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <a
                      className="min-w-0 flex-1 break-all rounded-lg bg-zinc-900 px-3 py-2 font-mono text-sm text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
                      href={getActivationLink(
                        user.phone,
                        user.activationCode ?? "",
                      )}
                    >
                      Open activation page
                    </a>
                    {user.activationCode && (
                      <button
                        aria-label={`Copy activation link for ${user.phone}`}
                        className={buttonClassName}
                        onClick={() =>
                          void handleCopyLink(
                            user.phone,
                            user.activationCode ?? "",
                          )
                        }
                        type="button"
                      >
                        <Clipboard aria-hidden="true" className="size-4" />
                        <span className="sr-only">Copy link</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}

      {dialog?.kind === "duplicate" && (
        <Modal
          onClose={closeDialog}
          title={
            dialog.conflict.kind === "registered"
              ? "Phone number already used"
              : "Deleted phone number"
          }
        >
          <div className="flex gap-3 rounded-xl border border-amber-900/50 bg-amber-950/20 p-4">
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-amber-300"
            />
            <div>
              <p className="text-sm font-medium text-zinc-100">
                {dialog.message}
              </p>
              <p className="mt-1 text-sm text-zinc-400">
                Phone: {dialog.conflict.phone}
              </p>
              {dialog.conflict.kind === "registered" && (
                <>
                  {dialog.conflict.name && (
                    <p className="mt-1 text-sm text-zinc-400">
                      Name: {dialog.conflict.name}
                    </p>
                  )}
                  {dialog.conflict.username && (
                    <p className="mt-1 text-sm text-zinc-400">
                      Username: {dialog.conflict.username}
                    </p>
                  )}
                  {dialog.conflict.dealership && (
                    <p className="mt-1 text-sm text-zinc-400">
                      Showroom: {dialog.conflict.dealership}
                    </p>
                  )}
                </>
              )}
              {dialog.conflict.kind !== "registered" && (
                <>
                  {dialog.conflict.reason && (
                    <p className="mt-2 text-sm text-red-300">
                      Deletion reason: {dialog.conflict.reason}
                    </p>
                  )}
                  <p className="mt-2 text-sm text-zinc-300">
                    Add anyway will create a fresh pending account and clear the
                    previous account’s name, username, and password.
                  </p>
                </>
              )}
            </div>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            {dialog.conflict.kind !== "registered" ? (
              <>
                <button
                  className={buttonClassName}
                  disabled={issuingCode}
                  onClick={closeDialog}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="inline-flex min-h-10 items-center justify-center rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-accent/90 disabled:cursor-wait disabled:opacity-60"
                  disabled={issuingCode}
                  onClick={() => void handleAddDeletedNumberAnyway()}
                  type="button"
                >
                  {issuingCode ? "Adding…" : "Add anyway"}
                </button>
              </>
            ) : (
              <button
                className={buttonClassName}
                onClick={closeDialog}
                type="button"
              >
                Close
              </button>
            )}
          </div>
        </Modal>
      )}

      {dialog?.kind === "delete" && (
        <Modal
          onClose={closeDialog}
          title={`Delete ${dialog.user.name || dialog.user.phone}?`}
        >
          <form className="space-y-4" onSubmit={handleSoftDelete}>
            <p className="text-sm text-zinc-400">
              This blocks sign-in and revokes existing sessions. You can restore
              the account later.
            </p>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-zinc-300">
                Reason for deletion
              </span>
              <textarea
                className={`${inputClassName} min-h-24 resize-y`}
                maxLength={500}
                onChange={(event) => setDeletionReason(event.target.value)}
                required
                value={deletionReason}
              />
            </label>
            <button
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-600 disabled:opacity-60"
              disabled={
                !deletionReason.trim() || savingUserId === dialog.user.id
              }
              type="submit"
            >
              {savingUserId === dialog.user.id ? "Deleting…" : "Delete account"}
            </button>
          </form>
        </Modal>
      )}

      {dialog?.kind === "permanent" && (
        <Modal onClose={closeDialog} title="Permanently delete account">
          <form className="space-y-4" onSubmit={handlePermanentDelete}>
            <p className="text-sm leading-6 text-zinc-400">
              This removes the user account and sessions from the database. Only
              the phone number, deletion reason, and deletion date remain to
              prevent re-registration.
            </p>
            <p className="rounded-lg bg-zinc-950 p-3 font-mono text-sm text-zinc-200">
              {dialog.user.phone}
            </p>
            <label className="block space-y-1.5">
              <span className="text-sm text-zinc-300">
                Type the phone number to confirm
              </span>
              <input
                autoComplete="off"
                className={inputClassName}
                onChange={(event) =>
                  setPermanentConfirmation(event.target.value)
                }
                value={permanentConfirmation}
              />
            </label>
            <button
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-600 disabled:opacity-60"
              disabled={
                permanentConfirmation.trim() !== dialog.user.phone ||
                savingUserId === dialog.user.id
              }
              type="submit"
            >
              Permanently delete
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
