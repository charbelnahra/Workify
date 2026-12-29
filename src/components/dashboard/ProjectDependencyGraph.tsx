"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  Handle,
  Position,
  useEdgesState,
  useNodesState,
  type Node,
  type NodeProps,
  type Edge,
} from "@xyflow/react";
import {
  GitBranch,
  Plus,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Loader2,
} from "lucide-react";

import TaskDetailsModal from "@/components/projects/TaskDetailsModal";
import dagre from "dagre";
import { useWebSocket } from "@/components/providers/WebSocketProvider";

type Project = {
  id: string;
  name: string;
};

type Task = {
  id: string;
  title: string;
  description: string | null;
  status: "TODO" | "IN_PROGRESS" | "DONE";
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  dueDate: string | null;
  parentTaskId: string | null;
  assignee: {
    id: string;
    name: string;
    email: string;
  } | null;
  dependencies: {
    id: string;
    dependsOnTaskId: string;
    dependsOn: {
      id: string;
      title: string;
      status: "TODO" | "IN_PROGRESS" | "DONE";
    };
  }[];
};

type TaskNodeData = {
  title: string;
  status: string;
  priority: string;
  blocked: boolean;
  assignee: string;
  onOpen: () => void;
};

type TaskFlowNode = Node<TaskNodeData>;

type DependencyResponse = {
  project: Project;
  tasks: Task[];
};

function TaskNodeCard({ data }: NodeProps<TaskFlowNode>) {
  const statusColor =
    data.status === "DONE"
      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
      : data.status === "IN_PROGRESS"
        ? "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400"
        : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300";

  return (
    <div
      className={`w-[245px] rounded-xl border bg-white shadow-md transition hover:shadow-lg dark:bg-slate-800 ${
        data.blocked
          ? "border-amber-300 dark:border-amber-500"
          : "border-slate-200 dark:border-slate-600"
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!border-2 !border-white !bg-indigo-500 dark:!border-slate-800"
      />

      <div className="p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span
            className={`rounded-full px-2 py-1 text-[10px] font-bold ${statusColor}`}
          >
            {data.status.replace("_", " ")}
          </span>

          {data.blocked ? (
            <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
              <AlertTriangle size={12} />
              BLOCKED
            </span>
          ) : data.status === "DONE" ? (
            <CheckCircle2
              size={15}
              className="text-emerald-500 dark:text-emerald-400"
            />
          ) : null}
        </div>

        <button
          type="button"
          onClick={data.onOpen}
          className="block w-full text-left text-sm font-bold text-[#202C45] hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400"
        >
          {data.title}
        </button>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-700">
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            {data.priority} priority
          </span>

          <span className="max-w-[110px] truncate text-[11px] text-slate-500 dark:text-slate-400">
            {data.assignee || "Unassigned"}
          </span>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!border-2 !border-white !bg-indigo-500 dark:!border-slate-800"
      />
    </div>
  );
}

const nodeTypes = {
  task: TaskNodeCard,
};

const NODE_WIDTH = 245;
const NODE_HEIGHT = 125;

function getLayoutedElements(nodes: TaskFlowNode[], edges: Edge[]) {
  const graph = new dagre.graphlib.Graph();

  graph.setDefaultEdgeLabel(() => ({}));

  graph.setGraph({
    rankdir: "LR",
    nodesep: 65,
    ranksep: 110,
    marginx: 40,
    marginy: 40,
  });

  nodes.forEach((node) => {
    graph.setNode(node.id, {
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
    });
  });

  edges.forEach((edge) => {
    graph.setEdge(edge.source, edge.target);
  });

  dagre.layout(graph);

  const layoutedNodes = nodes.map((node) => {
    const position = graph.node(node.id);

    return {
      ...node,
      position: {
        x: position.x - NODE_WIDTH / 2,
        y: position.y - NODE_HEIGHT / 2,
      },
    };
  });

  return {
    nodes: layoutedNodes,
    edges,
  };
}

export default function ProjectDependencyGraph({
  projects,
}: {
  projects: Project[];
}) {
  const [selectedProjectId, setSelectedProjectId] = useState(
    projects[0]?.id || "",
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<TaskFlowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  const { lastEvent, joinProject, leaveProject } = useWebSocket();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [selectedTaskId, setSelectedTaskId] = useState("");
  const [selectedPrerequisiteId, setSelectedPrerequisiteId] = useState("");

  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  const selectedProject = useMemo(
    () => projects.find((project) => project.id === selectedProjectId),
    [projects, selectedProjectId],
  );

  const refreshGraph = useCallback(async () => {
    if (!selectedProjectId) {
      setTasks([]);
      setNodes([]);
      setEdges([]);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/projects/${selectedProjectId}/dependencies`,
        {
          credentials: "include",
          cache: "no-store",
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to load dependencies.");
      }

      const result = data as DependencyResponse;
      setTasks(result.tasks || []);

      const blockedIds = new Set(
        result.tasks
          .filter((task) =>
            task.dependencies.some(
              (dependency) => dependency.dependsOn.status !== "DONE",
            ),
          )
          .map((task) => task.id),
      );

      const newNodes: TaskFlowNode[] = result.tasks.map((task) => ({
        id: task.id,
        type: "task",
        position: { x: 0, y: 0 },
        data: {
          title: task.title,
          status: task.status,
          priority: task.priority,
          blocked: blockedIds.has(task.id),
          assignee: task.assignee?.name || "Unassigned",
          onOpen: () => setActiveTaskId(task.id),
        },
      }));

      const newEdges: Edge[] = result.tasks.flatMap((task) =>
        task.dependencies.map((dependency) => ({
          id: dependency.id,
          source: dependency.dependsOnTaskId,
          target: task.id,
          animated: dependency.dependsOn.status !== "DONE",
          label:
            dependency.dependsOn.status === "DONE" ? "Completed" : "Depends on",
          style: {
            stroke:
              dependency.dependsOn.status === "DONE" ? "#10b981" : "#6366f1",
            strokeWidth: 2,
          },
          labelStyle: {
            fill: document.documentElement.classList.contains("dark")
              ? "#cbd5e1"
              : "#64748b",
            fontSize: 10,
          },
          labelBgStyle: {
            fill: document.documentElement.classList.contains("dark")
              ? "#1e293b"
              : "#ffffff",
          },
        })),
      );

      const layouted = getLayoutedElements(newNodes, newEdges);

      setNodes(layouted.nodes);
      setEdges(layouted.edges);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load dependency graph.",
      );
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId, setNodes, setEdges]);

  useEffect(() => {
    if (!lastEvent || !selectedProjectId) return;

    if (lastEvent.projectId !== selectedProjectId) return;

    const dependencyEvents = [
      "TASK_DEPENDENCY_ADDED",
      "TASK_DEPENDENCY_REMOVED",
    ];

    if (dependencyEvents.includes(lastEvent.type)) {
      refreshGraph();
    }
  }, [lastEvent, selectedProjectId, refreshGraph]);

  useEffect(() => {
    refreshGraph();
  }, [refreshGraph]);

  useEffect(() => {
    if (!selectedProjectId) return;

    joinProject(selectedProjectId);

    return () => {
      leaveProject(selectedProjectId);
    };
  }, [selectedProjectId, joinProject, leaveProject]);

  useEffect(() => {
    if (!projects.some((project) => project.id === selectedProjectId)) {
      setSelectedProjectId(projects[0]?.id || "");
    }
  }, [projects, selectedProjectId]);

  const handleAddDependency = async () => {
    if (!selectedTaskId || !selectedPrerequisiteId) {
      setError("Please select both tasks.");
      return;
    }

    if (selectedTaskId === selectedPrerequisiteId) {
      setError("A task cannot depend on itself.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/tasks/${selectedTaskId}/dependencies`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            dependsOnTaskId: selectedPrerequisiteId,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to add dependency.");
      }

      setSelectedTaskId("");
      setSelectedPrerequisiteId("");
      setSuccess("Dependency created successfully.");

      await refreshGraph();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create dependency.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveDependency = useCallback(
    async (edge: Edge) => {
      const targetTask = tasks.find((task) => task.id === edge.target);

      if (!targetTask) return;

      const dependency = targetTask.dependencies.find(
        (item) => item.dependsOnTaskId === edge.source,
      );

      if (!dependency) return;

      setError("");
      setSuccess("");

      try {
        const response = await fetch(
          `/api/tasks/${targetTask.id}/dependencies`,
          {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              dependsOnTaskId: dependency.dependsOnTaskId,
            }),
          },
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to remove dependency.");
        }

        setSuccess("Dependency removed successfully.");
        await refreshGraph();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to remove dependency.",
        );
      }
    },
    [tasks, refreshGraph],
  );

  const blockedCount = tasks.filter((task) =>
    task.dependencies.some(
      (dependency) => dependency.dependsOn.status !== "DONE",
    ),
  ).length;

  const connectedCount = edges.length;

  if (projects.length === 0) {
    return null;
  }

  return (
    <>
      <section className="mb-10 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-colors dark:border-slate-700 dark:bg-slate-800">
        {/* HEADER */}
        <div className="border-b border-slate-100 p-5 dark:border-slate-700 sm:p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                <GitBranch size={22} />
              </span>

              <div>
                <h3 className="text-xl font-bold text-[#202C45] dark:text-slate-100">
                  Task Dependencies
                </h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Visualize how tasks depend on each other.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                value={selectedProjectId}
                onChange={(event) => setSelectedProjectId(event.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
              >
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={refreshGraph}
                disabled={loading}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <RefreshCw
                  size={15}
                  className={loading ? "animate-spin" : ""}
                />
                Refresh
              </button>
            </div>
          </div>

          {/* STATISTICS */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-700/60">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total tasks
              </p>
              <p className="mt-1 text-xl font-bold text-[#202C45] dark:text-slate-100">
                {tasks.length}
              </p>
            </div>

            <div className="rounded-xl bg-indigo-50 p-3 dark:bg-indigo-500/10">
              <p className="text-xs text-indigo-600 dark:text-indigo-400">
                Connections
              </p>
              <p className="mt-1 text-xl font-bold text-indigo-700 dark:text-indigo-300">
                {connectedCount}
              </p>
            </div>

            <div className="col-span-2 rounded-xl bg-amber-50 p-3 dark:bg-amber-500/10 sm:col-span-1">
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Blocked tasks
              </p>
              <p className="mt-1 text-xl font-bold text-amber-800 dark:text-amber-300">
                {blockedCount}
              </p>
            </div>
          </div>
        </div>

        {/* CREATE DEPENDENCY */}
        <div className="border-b border-slate-100 bg-slate-50/70 p-5 dark:border-slate-700 dark:bg-slate-900/50">
          <div className="mb-3 flex items-center gap-2">
            <Plus size={17} className="text-indigo-600 dark:text-indigo-400" />
            <h4 className="text-sm font-bold text-[#202C45] dark:text-slate-100">
              Create a dependency
            </h4>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_1fr_auto] md:items-center">
            <select
              value={selectedTaskId}
              onChange={(event) => setSelectedTaskId(event.target.value)}
              className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="">Select task to be blocked</option>
              {tasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title}
                </option>
              ))}
            </select>

            <span className="hidden text-xs font-medium text-slate-400 dark:text-slate-500 md:block">
              depends on
            </span>

            <select
              value={selectedPrerequisiteId}
              onChange={(event) =>
                setSelectedPrerequisiteId(event.target.value)
              }
              className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="">Select prerequisite task</option>
              {tasks
                .filter((task) => task.id !== selectedTaskId)
                .map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title}
                  </option>
                ))}
            </select>

            <button
              type="button"
              onClick={handleAddDependency}
              disabled={saving || !selectedTaskId || !selectedPrerequisiteId}
              className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Plus size={16} />
              )}
              Add
            </button>
          </div>

          {error && (
            <p className="mt-3 text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          {success && (
            <p className="mt-3 text-sm text-emerald-600 dark:text-emerald-400">
              {success}
            </p>
          )}
        </div>

        {/* GRAPH */}
        <div className="h-[560px] w-full bg-white dark:bg-slate-900">
          {loading ? (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 size={20} className="animate-spin" />
              Loading dependency graph...
            </div>
          ) : tasks.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <GitBranch
                size={35}
                className="text-slate-300 dark:text-slate-600"
              />
              <p className="mt-3 font-semibold text-[#202C45] dark:text-slate-100">
                No tasks in this project yet
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Create tasks to start building your dependency graph.
              </p>
            </div>
          ) : (
            <div className="h-full w-full bg-white dark:bg-slate-900">
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onEdgeClick={(_, edge) => handleRemoveDependency(edge)}
                fitView
                fitViewOptions={{ padding: 0.25 }}
                minZoom={0.2}
                maxZoom={1.5}
                deleteKeyCode={null}
                proOptions={{ hideAttribution: true }}
              >
                <Background
                  color={
                    typeof document !== "undefined" &&
                    document.documentElement.classList.contains("dark")
                      ? "#334155"
                      : "#e2e8f0"
                  }
                  gap={20}
                />
                <Controls />
                <MiniMap
                  nodeColor={(node) =>
                    (node.data as TaskNodeData).blocked ? "#f59e0b" : "#6366f1"
                  }
                  maskColor="rgba(15, 23, 42, 0.15)"
                />
              </ReactFlow>
            </div>
          )}
        </div>

        {/* LEGEND */}
        <div className="flex flex-wrap items-center gap-5 border-t border-slate-100 px-5 py-4 dark:border-slate-700">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Completed dependency
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
            Pending dependency
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            Blocked task
          </div>

          <span className="ml-auto text-xs text-slate-400 dark:text-slate-500">
            Click a connection to remove it.
          </span>
        </div>
      </section>

      {activeTaskId && (
        <TaskDetailsModal
          taskId={activeTaskId}
          onClose={() => setActiveTaskId(null)}
          onUpdated={() => refreshGraph()}
          onDeleted={() => {
            setActiveTaskId(null);
            refreshGraph();
          }}
        />
      )}
    </>
  );
}
