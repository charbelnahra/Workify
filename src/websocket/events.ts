import { WebSocket } from "ws";

const projectRooms = new Map<string, Set<WebSocket>>();
const userConnections = new Map<string, Set<WebSocket>>();
const socketUsers = new Map<WebSocket, string>();

// ==========================================
// USER CONNECTIONS
// ==========================================

export function addUserConnection(userId: string, ws: WebSocket) {
  if (ws.readyState !== WebSocket.OPEN) return;

  // Prevent a socket from being registered under multiple users.
  const existingUserId = socketUsers.get(ws);

  if (existingUserId && existingUserId !== userId) {
    removeUserConnection(existingUserId, ws);
  }

  if (!userConnections.has(userId)) {
    userConnections.set(userId, new Set());
  }

  userConnections.get(userId)!.add(ws);
  socketUsers.set(ws, userId);
}

export function removeUserConnection(userId: string, ws: WebSocket) {
  const trackedUserId = socketUsers.get(ws);
  const connectionUserId = trackedUserId ?? userId;

  // Remove the socket from all project rooms.
  for (const [projectId, clients] of projectRooms.entries()) {
    clients.delete(ws);

    if (clients.size === 0) {
      projectRooms.delete(projectId);
    }
  }

  const connections = userConnections.get(connectionUserId);

  connections?.delete(ws);

  if (connections?.size === 0) {
    userConnections.delete(connectionUserId);
  }

  socketUsers.delete(ws);
}

// ==========================================
// USER BROADCAST
// ==========================================

export function broadcastToUser(userId: string, event: object) {
  const connections = userConnections.get(userId);

  if (!connections) return;

  const message = JSON.stringify(event);

  for (const client of [...connections]) {
    if (client.readyState !== WebSocket.OPEN) {
      removeUserConnection(userId, client);
      continue;
    }

    try {
      client.send(message);
    } catch (error) {
      console.error("User broadcast error:", error);
      removeUserConnection(userId, client);
    }
  }
}

// ==========================================
// PROJECT ROOMS
// ==========================================

export function addToProjectRoom(projectId: string, ws: WebSocket) {
  if (!socketUsers.has(ws)) {
    throw new Error("Cannot join a project room without an authenticated user");
  }

  if (ws.readyState !== WebSocket.OPEN) return;

  if (!projectRooms.has(projectId)) {
    projectRooms.set(projectId, new Set());
  }

  projectRooms.get(projectId)!.add(ws);
}

export function removeFromProjectRoom(projectId: string, ws: WebSocket) {
  const clients = projectRooms.get(projectId);

  if (!clients) return;

  clients.delete(ws);

  if (clients.size === 0) {
    projectRooms.delete(projectId);
  }
}

// ==========================================
// REMOVE USER FROM PROJECT ROOM
// ==========================================

export function removeUserFromProjectRoom(projectId: string, userId: string) {
  const clients = projectRooms.get(projectId);

  if (!clients) return;

  for (const client of [...clients]) {
    if (socketUsers.get(client) === userId) {
      clients.delete(client);
    }
  }

  if (clients.size === 0) {
    projectRooms.delete(projectId);
  }
}

// ==========================================
// PROJECT BROADCAST
// ==========================================

export function broadcastToProject(
  projectId: string,
  event: object,
  exclude?: WebSocket,
) {
  const clients = projectRooms.get(projectId);

  if (!clients) return;

  const message = JSON.stringify(event);

  for (const client of [...clients]) {
    if (client === exclude) continue;

    if (client.readyState !== WebSocket.OPEN) {
      const userId = socketUsers.get(client);

      if (userId) {
        removeUserConnection(userId, client);
      } else {
        removeFromProjectRoom(projectId, client);
      }

      continue;
    }

    try {
      client.send(message);
    } catch (error) {
      console.error("Project broadcast error:", error);

      const userId = socketUsers.get(client);

      if (userId) {
        removeUserConnection(userId, client);
      } else {
        removeFromProjectRoom(projectId, client);
      }
    }
  }
}

// ==========================================
// DELETE PROJECT ROOM
// ==========================================

export function removeProjectRoom(projectId: string) {
  const clients = projectRooms.get(projectId);

  if (!clients) return;

  // Remove room membership without disconnecting users.
  clients.clear();
  projectRooms.delete(projectId);
}

// ==========================================
// LABEL EVENTS
// ==========================================

export function broadcastLabelCreated(projectId: string, label: object) {
  broadcastToProject(projectId, {
    type: "LABEL_CREATED",
    payload: { label },
  });
}

export function broadcastLabelUpdated(projectId: string, label: object) {
  broadcastToProject(projectId, {
    type: "LABEL_UPDATED",
    payload: { label },
  });
}

export function broadcastLabelDeleted(projectId: string, labelId: string) {
  broadcastToProject(projectId, {
    type: "LABEL_DELETED",
    payload: { labelId },
  });
}

export function broadcastTaskLabelsUpdated(
  projectId: string,
  taskId: string,
  labels: object[],
) {
  broadcastToProject(projectId, {
    type: "TASK_LABEL_UPDATED",
    payload: { taskId, labels },
  });
}
