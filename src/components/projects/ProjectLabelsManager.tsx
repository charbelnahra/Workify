"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, Pencil, Trash2, X } from "lucide-react";
import { useWebSocket } from "@/components/providers/WebSocketProvider";

type Label = {
  id: string;
  name: string;
  color: string;
  projectId: string;
  _count?: {
    tasks: number;
  };
};

type ProjectLabelsManagerProps = {
  projectId: string;
  onLabelCreated: (label: Label) => void;
  onLabelDeleted: (label: Label) => void;
  onLabelUpdated: (label: Label) => void;
};

const PRESET_COLORS = [
  "#6366F1",
  "#3B82F6",
  "#06B6D4",
  "#10B981",
  "#84CC16",
  "#EAB308",
  "#F97316",
  "#EF4444",
  "#EC4899",
  "#A855F7",
];

export default function ProjectLabelsManager({
  projectId,
  onLabelCreated,
  onLabelDeleted,
  onLabelUpdated,
}: ProjectLabelsManagerProps) {
  const [labels, setLabels] = useState<Label[]>([]);
  const [name, setName] = useState("");
  const [color, setColor] = useState("#6366F1");

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("#6366F1");

  const [labelToDelete, setLabelToDelete] = useState<Label | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const { lastEvent } = useWebSocket();

  const loadLabels = useCallback(async () => {
    try {
      setError("");

      const response = await fetch(`/api/projects/${projectId}/labels`, {
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to load labels.");
      }

      setLabels(data.labels);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadLabels();
  }, [loadLabels]);

  useEffect(() => {
    if (!lastEvent) return;

    const payload = lastEvent.payload as
      | {
          label?: Label;
          labelId?: string;
        }
      | undefined;

    if (!payload) return;

    if (lastEvent.type === "LABEL_CREATED" && payload.label) {
      setLabels((previous) => {
        if (previous.some((label) => label.id === payload.label!.id)) {
          return previous;
        }

        return [...previous, payload.label!].sort((a, b) =>
          a.name.localeCompare(b.name),
        );
      });

      onLabelCreated(payload.label);
    }

    if (lastEvent.type === "LABEL_UPDATED" && payload.label) {
      setLabels((previous) =>
        previous
          .map((label) =>
            label.id === payload.label!.id
              ? { ...label, ...payload.label }
              : label,
          )
          .sort((a, b) => a.name.localeCompare(b.name)),
      );

      onLabelUpdated(payload.label);
    }

    if (lastEvent.type === "LABEL_DELETED" && payload.labelId) {
      setLabels((previous) =>
        previous.filter((label) => label.id !== payload.labelId),
      );

      onLabelDeleted({
        id: payload.labelId,
        name: "",
        color: "",
        projectId,
      });
    }
  }, [lastEvent, onLabelCreated, onLabelDeleted, onLabelUpdated, projectId]);

  async function handleCreateLabel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setCreating(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/projects/${projectId}/labels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: name.trim(), color }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to create label.");
      }

      const createdLabel: Label = {
        ...data.label,
        projectId,
        _count: { tasks: 0 },
      };

      setLabels((previous) => {
        if (previous.some((label) => label.id === createdLabel.id)) {
          return previous;
        }

        return [...previous, createdLabel].sort((a, b) =>
          a.name.localeCompare(b.name),
        );
      });

      onLabelCreated(createdLabel);

      setName("");
      setColor("#6366F1");
      setMessage("Label created successfully!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setCreating(false);
    }
  }

  function startEditing(label: Label) {
    setEditingId(label.id);
    setEditName(label.name);
    setEditColor(label.color);
    setError("");
    setMessage("");
  }

  function cancelEditing() {
    setEditingId(null);
    setEditName("");
    setEditColor("#6366F1");
  }

  async function handleUpdateLabel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editingId || !editName.trim()) return;

    setSavingEdit(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `/api/projects/${projectId}/labels/${editingId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            name: editName.trim(),
            color: editColor,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to update label.");
      }

      setLabels((previous) =>
        previous
          .map((label) =>
            label.id === editingId
              ? { ...label, ...data.label, _count: label._count }
              : label,
          )
          .sort((a, b) => a.name.localeCompare(b.name)),
      );

      onLabelUpdated(data.label);

      cancelEditing();
      setMessage("Label updated successfully!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteLabel() {
    if (!labelToDelete || deletingId) return;

    const label = labelToDelete;

    setDeletingId(label.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `/api/projects/${projectId}/labels/${label.id}`,
        {
          method: "DELETE",
          credentials: "include",
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to delete label.");
      }

      setLabels((previous) => previous.filter((item) => item.id !== label.id));

      onLabelDeleted(label);

      if (editingId === label.id) {
        cancelEditing();
      }

      setLabelToDelete(null);
      setMessage(`"${label.name}" was deleted successfully.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <>
      <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors duration-200 dark:border-slate-700 dark:bg-slate-900 sm:p-6">
        <div className="mb-5">
          <h2 className="text-lg font-bold text-[#202C45] dark:text-slate-100">
            Project labels
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create and manage labels to organize your tasks.
          </p>
        </div>

        {/* CREATE LABEL */}
        <form onSubmit={handleCreateLabel} className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Label name
            </label>
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Bug, Feature, Design..."
              maxLength={30}
              required
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div>
            <label className="mb-3 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Choose a color
            </label>

            <div className="flex flex-wrap items-center gap-3">
              {PRESET_COLORS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setColor(preset)}
                  aria-label={`Choose ${preset}`}
                  aria-pressed={color === preset}
                  className={`h-8 w-8 rounded-full transition ${
                    color === preset
                      ? "ring-2 ring-slate-800 ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-slate-900"
                      : "hover:scale-110"
                  }`}
                  style={{ backgroundColor: preset }}
                />
              ))}

              <input
                type="color"
                value={color}
                onChange={(event) => setColor(event.target.value)}
                aria-label="Custom label color"
                className="h-9 w-10 cursor-pointer rounded border-0 bg-transparent"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Preview:
            </span>

            <span
              className="rounded-full border px-3 py-1 text-xs font-semibold"
              style={{
                backgroundColor: `${color}20`,
                color,
                borderColor: `${color}50`,
              }}
            >
              {name.trim() || "Label preview"}
            </span>
          </div>

          <button
            type="submit"
            disabled={creating || !name.trim()}
            className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {creating ? "Creating..." : "+ Create label"}
          </button>
        </form>

        {/* FEEDBACK */}
        {error && (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </p>
        )}

        {message && (
          <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
            {message}
          </p>
        )}

        {/* EXISTING LABELS */}
        <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-700">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">
              Existing labels
            </h3>
            <span className="text-xs text-slate-400 dark:text-slate-500">
              {labels.length} labels
            </span>
          </div>

          {loading ? (
            <p className="text-sm text-slate-400 dark:text-slate-500">
              Loading labels...
            </p>
          ) : labels.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-400 dark:bg-slate-800 dark:text-slate-500">
              No labels created yet.
            </p>
          ) : (
            <div className="space-y-3">
              {labels.map((label) => (
                <div
                  key={label.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800"
                >
                  {editingId === label.id ? (
                    <form onSubmit={handleUpdateLabel} className="space-y-4">
                      <div>
                        <label className="mb-2 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Label name
                        </label>
                        <input
                          type="text"
                          value={editName}
                          onChange={(event) => setEditName(event.target.value)}
                          maxLength={30}
                          required
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </div>

                      <div>
                        <label className="mb-2 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Label color
                        </label>

                        <div className="flex flex-wrap items-center gap-3">
                          {PRESET_COLORS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setEditColor(preset)}
                              aria-label={`Choose ${preset}`}
                              aria-pressed={editColor === preset}
                              className={`h-7 w-7 rounded-full transition ${
                                editColor === preset
                                  ? "ring-2 ring-slate-800 ring-offset-2 ring-offset-slate-800 dark:ring-white dark:ring-offset-slate-800"
                                  : "hover:scale-110"
                              }`}
                              style={{ backgroundColor: preset }}
                            />
                          ))}

                          <input
                            type="color"
                            value={editColor}
                            onChange={(event) =>
                              setEditColor(event.target.value)
                            }
                            aria-label="Custom label color"
                            className="h-8 w-9 cursor-pointer rounded border-0 bg-transparent"
                          />
                        </div>
                      </div>

                      <span
                        className="inline-block rounded-full border px-3 py-1 text-xs font-semibold"
                        style={{
                          backgroundColor: `${editColor}20`,
                          color: editColor,
                          borderColor: `${editColor}50`,
                        }}
                      >
                        {editName.trim() || "Label preview"}
                      </span>

                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={savingEdit || !editName.trim()}
                          className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          {savingEdit ? "Saving..." : "Save changes"}
                        </button>

                        <button
                          type="button"
                          onClick={cancelEditing}
                          disabled={savingEdit}
                          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: label.color }}
                        />

                        <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                          {label.name}
                        </span>

                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          {label._count?.tasks ?? 0} tasks
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEditing(label)}
                          disabled={deletingId !== null}
                          className="flex items-center gap-1.5 rounded-lg border border-indigo-100 bg-white px-3 py-2 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50 disabled:opacity-50 dark:border-indigo-900 dark:bg-slate-900 dark:text-indigo-300 dark:hover:bg-indigo-950"
                        >
                          <Pencil size={13} />
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => setLabelToDelete(label)}
                          disabled={deletingId !== null}
                          className="flex items-center gap-1.5 rounded-lg border border-red-100 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/40"
                        >
                          <Trash2 size={13} />
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* DELETE CONFIRMATION MODAL */}
      {labelToDelete && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setLabelToDelete(null);
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-label-title"
            aria-describedby="delete-label-description"
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
          >
            <div className="p-6">
              <div className="mb-5 flex items-start justify-between">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
                  <AlertTriangle size={24} />
                </div>

                <button
                  type="button"
                  onClick={() => setLabelToDelete(null)}
                  className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  aria-label="Close confirmation"
                >
                  <X size={20} />
                </button>
              </div>

              <h3
                id="delete-label-title"
                className="text-lg font-bold text-[#202C45] dark:text-slate-100"
              >
                Delete this label?
              </h3>

              <p
                id="delete-label-description"
                className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400"
              >
                Are you sure you want to delete{" "}
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {labelToDelete.name}
                </span>
                ? This label will also be removed from all tasks. This action
                cannot be undone.
              </p>

              <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: labelToDelete.color }}
                />
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {labelToDelete.name}
                </span>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4 dark:border-slate-700 dark:bg-slate-800 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setLabelToDelete(null)}
                className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleDeleteLabel}
                disabled={deletingId !== null}
                className="flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 size={16} />
                {deletingId ? "Deleting..." : "Delete label"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
