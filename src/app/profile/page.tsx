"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  UserRound,
  Mail,
  CalendarDays,
  Pencil,
  Save,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Camera,
  Trash2,
  Eye,
  EyeOff,
  ShieldCheck,
  LockKeyhole,
  Image as ImageIcon,
  Settings2,
} from "lucide-react";

type UserProfile = {
  id: string;
  name: string;
  email: string;
  bio: string | null;
  avatarUrl: string | null;
  createdAt: string;
};

function PasswordInput({
  label,
  value,
  onChange,
  visible,
  toggle,
  placeholder,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  toggle: () => void;
  placeholder: string;
  autoComplete: string;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold text-[var(--foreground)]">
        {label}
      </label>

      <div className="relative">
        <input
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required
          maxLength={72}
          autoComplete={autoComplete}
          placeholder={placeholder}
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-4 py-3 pr-12 text-sm text-[var(--foreground)] outline-none transition placeholder:text-[var(--muted)] focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
        />

        <button
          type="button"
          onClick={toggle}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--muted)] transition hover:text-indigo-500"
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showRemoveAvatarConfirm, setShowRemoveAvatarConfirm] = useState(false);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");

  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [removingAvatar, setRemovingAvatar] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [changingPassword, setChangingPassword] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function fetchProfile() {
      try {
        const response = await fetch("/api/users/me", {
          credentials: "include",
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to load profile.");
        }

        if (!cancelled) {
          setUser(data.user);
          setName(data.user.name);
          setBio(data.user.bio || "");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Something went wrong.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchProfile();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function showSuccess(message: string) {
    setSuccess(message);
    window.setTimeout(() => setSuccess(""), 3500);
  }

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError("");
    setSuccess("");

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (!allowedTypes.includes(file.type)) {
      setError("Only JPEG, PNG, and WebP images are allowed.");
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Image size cannot exceed 5 MB.");
      event.target.value = "";
      return;
    }

    setPreview(URL.createObjectURL(file));

    try {
      setUploadingAvatar(true);

      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/users/me/avatar", {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to upload picture.");
      }

      setUser(data.user);
      setPreview(null);
      showSuccess("Profile picture updated successfully.");
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingAvatar(false);
      event.target.value = "";
    }
  }

  async function handleRemoveAvatar() {
    if (!user?.avatarUrl) return;

    setError("");
    setSuccess("");

    try {
      setRemovingAvatar(true);

      const response = await fetch("/api/users/me/avatar", {
        method: "DELETE",
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to remove picture.");
      }

      setUser(data.user);
      setPreview(null);

      showSuccess("Profile picture removed successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setRemovingAvatar(false);
    }
  }
  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");

    try {
      setSaving(true);

      const response = await fetch("/api/users/me", {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          bio: bio.trim() || null,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to update profile.");
      }

      setUser(data.user);
      setName(data.user.name);
      setBio(data.user.bio || "");
      setEditing(false);

      showSuccess("Your profile has been updated successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }

    if (newPassword.length < 8 || newPassword.length > 72) {
      setError("Your new password must contain between 8 and 72 characters.");
      return;
    }

    if (currentPassword === newPassword) {
      setError(
        "Your new password must be different from your current password.",
      );
      return;
    }

    try {
      setChangingPassword(true);

      const response = await fetch("/api/users/me/password", {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to change password.");
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);

      showSuccess("Your password has been changed successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setChangingPassword(false);
    }
  }

  function handleCancel() {
    if (!user) return;

    setName(user.name);
    setBio(user.bio || "");
    setEditing(false);
    setError("");
  }

  const initials =
    user?.name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "U";

  const displayedAvatar = preview || user?.avatarUrl;

  const inputClass =
    "w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-4 py-3 text-sm text-[var(--foreground)] outline-none transition placeholder:text-[var(--muted)] focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15";

  const labelClass =
    "mb-2 block text-sm font-semibold text-[var(--foreground)]";

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--background)]">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--background)] px-6 text-center">
        <AlertCircle className="h-10 w-10 text-red-500" />

        <h2 className="text-xl font-bold text-[var(--foreground)]">
          Unable to load your profile
        </h2>

        <p className="text-sm text-[var(--muted)]">
          {error || "Please try again later."}
        </p>

        <button
          onClick={() => window.location.reload()}
          className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--background)] px-4 py-7 text-[var(--foreground)] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-6xl space-y-7">
        {/* PAGE HEADER */}
        <header>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-500">
                <Settings2 size={22} />
              </div>

              <div>
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  Account Settings
                </h1>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  Manage your profile and account security.
                </p>
              </div>
            </div>

            <button
              onClick={() => router.push("/dashboard")}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold shadow-sm transition hover:border-indigo-500/40 hover:text-indigo-500"
            >
              Dashboard
            </button>
          </div>
        </header>

        {/* ALERTS */}
        {error && (
          <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
            <AlertCircle size={19} className="shrink-0" />
            <span className="flex-1">{error}</span>
            <button onClick={() => setError("")} aria-label="Dismiss error">
              <X size={17} />
            </button>
          </div>
        )}

        {success && (
          <div className="flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700 dark:border-green-900 dark:bg-green-950/30 dark:text-green-300">
            <CheckCircle2 size={19} className="shrink-0" />
            <span className="flex-1">{success}</span>
            <button onClick={() => setSuccess("")} aria-label="Dismiss success">
              <X size={17} />
            </button>
          </div>
        )}

        {/* COMPACT PROFILE HEADER */}
        <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
          {/* Professional banner */}
          <div className="relative h-20 overflow-hidden bg-gradient-to-r from-slate-100 via-slate-50 to-indigo-50 dark:from-slate-800 dark:via-slate-800 dark:to-slate-900 sm:h-24">
            <div className="absolute right-10 top-0 h-full w-32 rotate-12 border-x border-indigo-200/40 dark:border-white/5" />
            <div className="absolute right-32 top-0 h-full w-32 rotate-12 border-x border-indigo-200/40 dark:border-white/5" />
          </div>

          {/* Profile information */}
          <div className="relative z-10 flex flex-col gap-4 px-5 pb-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <div className="-mt-10 flex min-w-0 items-end gap-4">
              <div className="relative h-20 w-20 shrink-0">
                {displayedAvatar ? (
                  <img
                    src={displayedAvatar}
                    alt={user.name}
                    className="h-20 w-20 rounded-2xl border-4 border-[var(--surface)] object-cover shadow-md"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-[var(--surface)] bg-indigo-600 text-2xl font-bold text-white shadow-md">
                    {initials}
                  </div>
                )}

                {uploadingAvatar && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/50">
                    <Loader2 className="h-6 w-6 animate-spin text-white" />
                  </div>
                )}
              </div>

              <div className="min-w-0 pb-1">
                <h2 className="truncate text-lg font-bold">{user.name}</h2>
                <p className="mt-1 flex items-center gap-2 truncate text-sm text-[var(--muted)]">
                  <Mail size={14} className="shrink-0" />
                  {user.email}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 pb-1 text-xs font-semibold text-green-600 dark:text-green-400">
              <span className="h-2 w-2 rounded-full bg-green-500" />
              Active account
            </div>
          </div>
        </section>

        {/* HORIZONTAL SETTINGS NAVIGATION */}
        <nav className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-sm">
          <div className="flex min-w-max gap-2">
            <a
              href="#personal-information"
              className="flex items-center gap-2 rounded-xl bg-indigo-500/10 px-5 py-3 text-sm font-semibold text-indigo-600 dark:text-indigo-400"
            >
              <UserRound size={17} />
              Personal Information
            </a>

            <a
              href="#profile-picture"
              className="flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-medium text-[var(--muted)] transition hover:bg-[var(--background)] hover:text-[var(--foreground)]"
            >
              <ImageIcon size={17} />
              Profile Picture
            </a>

            <a
              href="#security"
              className="flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-medium text-[var(--muted)] transition hover:bg-[var(--background)] hover:text-[var(--foreground)]"
            >
              <ShieldCheck size={17} />
              Security
            </a>

            <a
              href="#account-details"
              className="flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-medium text-[var(--muted)] transition hover:bg-[var(--background)] hover:text-[var(--foreground)]"
            >
              <Settings2 size={17} />
              Account Details
            </a>
          </div>
        </nav>

        {/* SETTINGS CONTENT */}
        <div className="space-y-6">
          {/* PERSONAL INFORMATION */}
          <section
            id="personal-information"
            className="scroll-mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm sm:p-8"
          >
            <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Personal Information</h2>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  Update your name and personal introduction.
                </p>
              </div>

              {!editing && (
                <button
                  onClick={() => {
                    setEditing(true);
                    setError("");
                    setSuccess("");
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-semibold transition hover:border-indigo-500/50 hover:text-indigo-500"
                >
                  <Pencil size={15} />
                  Edit profile
                </button>
              )}
            </div>

            {editing ? (
              <form onSubmit={handleSave} className="space-y-5">
                <div>
                  <label className={labelClass}>Full name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    minLength={2}
                    maxLength={50}
                    required
                    placeholder="Enter your full name"
                    className={inputClass}
                  />
                </div>

                <div>
                  <div className="mb-2 flex justify-between">
                    <label className="text-sm font-semibold">Bio</label>
                    <span className="text-xs text-[var(--muted)]">
                      {bio.length}/250
                    </span>
                  </div>

                  <textarea
                    value={bio}
                    onChange={(event) => setBio(event.target.value)}
                    maxLength={250}
                    rows={4}
                    placeholder="Write a short introduction about yourself..."
                    className={`${inputClass} resize-none`}
                  />
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={saving || name.trim().length < 2}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {saving ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Save size={16} />
                    )}
                    {saving ? "Saving..." : "Save changes"}
                  </button>

                  <button
                    type="button"
                    onClick={handleCancel}
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-5 py-2.5 text-sm font-semibold transition hover:bg-[var(--background)]"
                  >
                    <X size={16} />
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-6">
                <div className="grid gap-6 sm:grid-cols-2">
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                      Full name
                    </p>
                    <p className="text-sm font-semibold">{user.name}</p>
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                      Email address
                    </p>
                    <p className="break-all text-sm font-semibold">
                      {user.email}
                    </p>
                  </div>
                </div>

                <div className="border-t border-[var(--border)] pt-5">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                    About me
                  </p>
                  <p className="whitespace-pre-wrap text-sm leading-7 text-[var(--muted)]">
                    {user.bio || "You haven't added a bio yet."}
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* PROFILE PICTURE */}
          <section
            id="profile-picture"
            className="scroll-mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm sm:p-8"
          >
            <div className="mb-6">
              <h2 className="text-lg font-bold">Profile Picture</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Personalize your Workify account with a profile picture.
              </p>
            </div>

            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              {displayedAvatar ? (
                <img
                  src={displayedAvatar}
                  alt={user.name}
                  className="h-20 w-20 rounded-2xl border border-[var(--border)] object-cover"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-indigo-500/10 text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                  {initials}
                </div>
              )}

              <div className="flex-1">
                <p className="text-sm font-semibold">
                  {user.avatarUrl
                    ? "Your current picture"
                    : "No picture uploaded"}
                </p>

                <p className="mt-1 text-xs text-[var(--muted)]">
                  JPG, PNG or WebP. Maximum size 5 MB.
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarChange}
                  className="hidden"
                />

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar || removingAvatar}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {uploadingAvatar ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Camera size={16} />
                    )}
                    {uploadingAvatar ? "Uploading..." : "Upload picture"}
                  </button>

                  {user.avatarUrl && (
                    <button
                      type="button"
                      onClick={async () => {
                        await handleRemoveAvatar();
                        setShowRemoveAvatarConfirm(false);
                      }}
                      disabled={uploadingAvatar || removingAvatar}
                      className="inline-flex items-center gap-2 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:hover:bg-red-950/30"
                    >
                      <Trash2 size={16} />
                      Remove picture
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* SECURITY */}
          <section
            id="security"
            className="scroll-mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm sm:p-8"
          >
            <div className="mb-7 flex items-start gap-3">
              <div className="rounded-xl bg-indigo-500/10 p-3 text-indigo-500">
                <LockKeyhole size={21} />
              </div>

              <div>
                <h2 className="text-lg font-bold">Password & Security</h2>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  Keep your account secure by using a strong password.
                </p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-5">
              <PasswordInput
                label="Current password"
                value={currentPassword}
                onChange={setCurrentPassword}
                visible={showCurrentPassword}
                toggle={() => setShowCurrentPassword(!showCurrentPassword)}
                placeholder="Enter current password"
                autoComplete="current-password"
              />

              <div className="border-t border-[var(--border)] pt-5">
                <PasswordInput
                  label="New password"
                  value={newPassword}
                  onChange={setNewPassword}
                  visible={showNewPassword}
                  toggle={() => setShowNewPassword(!showNewPassword)}
                  placeholder="Enter new password"
                  autoComplete="new-password"
                />

                <p className="mt-2 text-xs text-[var(--muted)]">
                  Your password must contain at least 8 characters.
                </p>
              </div>

              <PasswordInput
                label="Confirm new password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                visible={showConfirmPassword}
                toggle={() => setShowConfirmPassword(!showConfirmPassword)}
                placeholder="Confirm new password"
                autoComplete="new-password"
              />

              <div className="flex items-center gap-2 rounded-xl bg-[var(--background)] p-3 text-xs text-[var(--muted)]">
                <ShieldCheck size={17} className="shrink-0 text-green-500" />
                Your password is securely hashed before being stored.
              </div>

              <button
                type="submit"
                disabled={
                  changingPassword ||
                  !currentPassword ||
                  !newPassword ||
                  !confirmPassword
                }
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {changingPassword ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <LockKeyhole size={16} />
                )}
                {changingPassword ? "Updating..." : "Update password"}
              </button>
            </form>
          </section>

          {/* ACCOUNT DETAILS */}
          <section
            id="account-details"
            className="scroll-mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm sm:p-8"
          >
            <h2 className="text-lg font-bold">Account Details</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Information associated with your Workify account.
            </p>

            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                  Account ID
                </p>
                <p className="break-all text-xs font-medium">{user.id}</p>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                  Registration date
                </p>
                <p className="flex items-center gap-2 text-sm font-medium">
                  <CalendarDays size={16} className="text-[var(--muted)]" />
                  {new Date(user.createdAt).toLocaleDateString(undefined, {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              </div>
            </div>
          </section>
        </div>

        <footer className="border-t border-[var(--border)] py-5 text-center text-xs text-[var(--muted)]">
          Workify Account Settings
        </footer>
      </div>

      {showRemoveAvatarConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-500/10 dark:text-red-400">
              <Trash2 size={23} />
            </div>

            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Remove profile picture?
            </h3>

            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
              Are you sure you want to remove your profile picture? You can
              upload a new one at any time.
            </p>

            <div className="mt-7 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowRemoveAvatarConfirm(false)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={async () => {
                  setShowRemoveAvatarConfirm(false);
                  await handleRemoveAvatar();
                }}
                className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700"
              >
                Remove picture
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
