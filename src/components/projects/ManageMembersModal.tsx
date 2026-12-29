"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useWebSocket } from "@/components/providers/WebSocketProvider";
import {
  X,
  Users,
  UserPlus,
  Trash2,
  Crown,
  UserRound,
  Loader2,
  AlertCircle,
  Mail,
} from "lucide-react";

type ProjectMember = {
  userId: string;
  role: string;
  joinedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    createdAt?: string;
  };
};

type ManageMembersModalProps = {
  projectId: string;
  projectName: string;
  onClose: () => void;
  onMembersChanged?: () => void;
};

export default function ManageMembersModal({
  projectId,
  projectName,
  onClose,
  onMembersChanged,
}: ManageMembersModalProps) {
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const { lastEvent } = useWebSocket();
  const [memberToRemove, setMemberToRemove] = useState<ProjectMember | null>(
    null,
  );

  const fetchMembers = useCallback(async () => {
    const response = await fetch(`/api/projects/${projectId}/members`, {
      credentials: "include",
      cache: "no-store",
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Failed to load members.");
    }

    setMembers(Array.isArray(result.members) ? result.members : []);
  }, [projectId]);

  useEffect(() => {
    if (!lastEvent) return;

    if (
      (lastEvent.type === "MEMBER_ADDED" ||
        lastEvent.type === "MEMBER_REMOVED") &&
      lastEvent.projectId === projectId
    ) {
      fetchMembers();
    }
  }, [lastEvent, projectId, fetchMembers]);

  useEffect(() => {
    async function load() {
      try {
        await fetchMembers();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load members.",
        );
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [fetchMembers]);

  async function handleAddMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setAdding(true);

    try {
      const response = await fetch(`/api/projects/${projectId}/members`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ email }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to add member.");
      }

      setMembers((current) => [...current, result.member]);
      setEmail("");
      setSuccess("Member added successfully.");
      onMembersChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add member.");
    } finally {
      setAdding(false);
    }
  }

  async function handleRemoveMember(memberId: string) {
    const member = members.find((item) => item.userId === memberId);

    if (!member) return;

    setError("");
    setSuccess("");
    setRemovingId(memberId);

    try {
      const response = await fetch(`/api/projects/${projectId}/members`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ memberId }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to remove member.");
      }

      setMembers((current) =>
        current.filter((item) => item.userId !== memberId),
      );

      setSuccess("Member removed successfully.");
      onMembersChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove member.");
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl transition-colors duration-200 dark:bg-slate-900 sm:p-8">
        <div className="mb-6 flex items-start justify-between">
          <div>
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
              <Users size={22} />
            </div>

            <h2 className="text-xl font-bold text-[#202C45] dark:text-slate-100">
              Manage members
            </h2>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Manage the team in {projectName}.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            <AlertCircle size={17} className="mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        {success && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
            {success}
          </div>
        )}

        <form onSubmit={handleAddMember} className="mb-7">
          <label
            htmlFor="memberEmail"
            className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
          >
            Invite a team member
          </label>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Mail
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                id="memberEmail"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Enter their email address"
                maxLength={254}
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
              />
            </div>

            <button
              type="submit"
              disabled={adding || !email.trim()}
              className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {adding ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <UserPlus size={16} />
              )}
              {adding ? "Adding..." : "Add member"}
            </button>
          </div>

          <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
            The user must already have a Workify account.
          </p>
        </form>

        <div className="mb-3 flex items-center justify-between border-t border-slate-100 pt-5 dark:border-slate-700">
          <h3 className="text-sm font-bold text-[#202C45] dark:text-slate-100">
            Project members
          </h3>

          <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
            {members.length} members
          </span>
        </div>

        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 size={25} className="animate-spin text-indigo-600" />
          </div>
        ) : members.length === 0 ? (
          <div className="rounded-xl bg-slate-50 py-8 text-center dark:bg-slate-800">
            <Users
              size={27}
              className="mx-auto text-slate-300 dark:text-slate-600"
            />
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              No members found.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {members.map((member) => {
              const isOwner = member.role === "OWNER";

              return (
                <div
                  key={member.userId}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                        isOwner
                          ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                          : "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300"
                      }`}
                    >
                      {isOwner ? <Crown size={18} /> : <UserRound size={18} />}
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                        {member.user.name}
                      </p>

                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {member.user.email}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        isOwner
                          ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                          : "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300"
                      }`}
                    >
                      {isOwner ? "Owner" : "Member"}
                    </span>

                    {!isOwner && (
                      <button
                        type="button"
                        onClick={() => setMemberToRemove(member)}
                        disabled={removingId === member.userId}
                        title="Remove member"
                        aria-label={`Remove ${member.user.name}`}
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      >
                        {removingId === member.userId ? (
                          <Loader2 size={16} className="animate-spin" />
                        ) : (
                          <Trash2 size={16} />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-6 flex justify-end border-t border-slate-100 pt-5 dark:border-slate-700">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Close
          </button>
        </div>
      </div>

      {memberToRemove && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !removingId) {
              setMemberToRemove(null);
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="remove-member-title"
            aria-describedby="remove-member-description"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:p-7"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
              <Trash2 size={23} />
            </div>

            <h3
              id="remove-member-title"
              className="mt-5 text-lg font-bold text-slate-900 dark:text-white"
            >
              Remove team member?
            </h3>

            <p
              id="remove-member-description"
              className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400"
            >
              Are you sure you want to remove{" "}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {memberToRemove.user.name}
              </span>{" "}
              from <span className="font-semibold">{projectName}</span>? They
              will lose access to this project.
            </p>

            <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={!!removingId}
                onClick={() => setMemberToRemove(null)}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={!!removingId}
                onClick={async () => {
                  const memberId = memberToRemove.userId;
                  await handleRemoveMember(memberId);
                  setMemberToRemove(null);
                }}
                className="flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {removingId ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Removing...
                  </>
                ) : (
                  <>
                    <Trash2 size={16} />
                    Remove member
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
