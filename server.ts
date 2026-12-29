import { createServer, IncomingMessage } from "http";
import next from "next";
import { WebSocketServer, WebSocket } from "ws";

import { verifyToken, AUTH_COOKIE_NAME } from "./src/lib/auth";
import { prisma } from "./src/lib/prisma";

import {
  addToProjectRoom,
  removeFromProjectRoom,
  addUserConnection,
  removeUserConnection,
} from "./src/websocket/events";

// ==========================================
// CONFIGURATION
// ==========================================

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME || "0.0.0.0";
const port = Number(process.env.PORT) || 3000;

const app = next({ dev, hostname, port });

const authenticatedUsers = new WeakMap<WebSocket, string>();

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// ==========================================
// ORIGIN VALIDATION
// ==========================================

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return false;

  try {
    const normalizedOrigin = new URL(origin).origin;

    const configuredOrigins = (process.env.ALLOWED_ORIGINS || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean)
      .map((value) => new URL(value).origin);

    if (dev) {
      configuredOrigins.push("http://localhost:3000", "http://127.0.0.1:3000");
    }

    return configuredOrigins.includes(normalizedOrigin);
  } catch {
    return false;
  }
}

// ==========================================
// COOKIE AUTHENTICATION
// ==========================================

function getUserIdFromRequest(request: IncomingMessage): string | null {
  try {
    const cookies = request.headers.cookie || "";

    const tokenCookie = cookies
      .split(";")
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith(`${AUTH_COOKIE_NAME}=`));

    if (!tokenCookie) return null;

    const token = tokenCookie.substring(AUTH_COOKIE_NAME.length + 1);

    if (!token) return null;

    return verifyToken(token);
  } catch {
    return null;
  }
}

// ==========================================
// MESSAGE HELPERS
// ==========================================

function sendMessage(ws: WebSocket, event: object) {
  if (ws.readyState !== WebSocket.OPEN) return;

  ws.send(JSON.stringify(event));
}

function sendError(ws: WebSocket, message: string, projectId?: string) {
  sendMessage(ws, {
    type: "ERROR",
    message,
    ...(projectId ? { projectId } : {}),
  });
}

// ==========================================
// SERVER
// ==========================================

app
  .prepare()
  .then(() => {
    const requestHandler = app.getRequestHandler();

    const server = createServer((req, res) => {
      requestHandler(req, res);
    });

    const wss = new WebSocketServer({
      noServer: true,
      maxPayload: 64 * 1024,
    });

    // ==========================================
    // WEBSOCKET UPGRADE
    // ==========================================

    server.on("upgrade", (request, socket, head) => {
      let pathname: string;

      try {
        pathname = new URL(request.url || "/", "http://localhost").pathname;
      } catch {
        socket.destroy();
        return;
      }

      if (pathname !== "/ws") {
        return;
      }

      if (!isAllowedOrigin(request.headers.origin)) {
        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        socket.destroy();
        return;
      }

      const userId = getUserIdFromRequest(request);

      if (!userId) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        authenticatedUsers.set(ws, userId);
        wss.emit("connection", ws, request);
      });
    });

    // ==========================================
    // WEBSOCKET CONNECTION
    // ==========================================

    wss.on("connection", (ws: WebSocket) => {
      const userId = authenticatedUsers.get(ws);

      if (!userId) {
        ws.close(4001, "Authentication failed");
        return;
      }

      console.log(`User ${userId} connected`);

      addUserConnection(userId, ws);

      sendMessage(ws, {
        type: "CONNECTED",
        message: "Authenticated WebSocket connection established",
      });

      // Serialize incoming messages to prevent
      // concurrent JOIN_PROJECT / LEAVE_PROJECT races.
      let messageQueue = Promise.resolve();

      // ======================================
      // MESSAGE HANDLER
      // ======================================

      async function handleMessage(message: Buffer) {
        if (ws.readyState !== WebSocket.OPEN) return;

        try {
          const data: unknown = JSON.parse(message.toString());

          if (
            typeof data !== "object" ||
            data === null ||
            Array.isArray(data)
          ) {
            sendError(ws, "Invalid message format");
            return;
          }

          const event = data as {
            type?: unknown;
            projectId?: unknown;
          };

          // ==================================
          // JOIN PROJECT ROOM
          // ==================================

          if (event.type === "JOIN_PROJECT") {
            const projectId = event.projectId;

            if (typeof projectId !== "string" || !UUID_REGEX.test(projectId)) {
              sendError(ws, "Invalid project ID");
              return;
            }

            // Owners and project members can join.
            const project = await prisma.project.findFirst({
              where: {
                id: projectId,
                OR: [
                  { ownerId: userId },
                  {
                    members: {
                      some: { userId },
                    },
                  },
                ],
              },
              select: {
                id: true,
              },
            });

            if (!project) {
              sendError(
                ws,
                "You do not have access to this project",
                projectId,
              );
              return;
            }

            if (ws.readyState !== WebSocket.OPEN) return;

            addToProjectRoom(projectId, ws);

            // Recheck authorization after joining.
            const currentAccess = await prisma.project.findFirst({
              where: {
                id: projectId,
                OR: [
                  { ownerId: userId },
                  {
                    members: {
                      some: { userId },
                    },
                  },
                ],
              },
              select: {
                id: true,
              },
            });

            if (!currentAccess) {
              removeFromProjectRoom(projectId, ws);

              sendError(ws, "Your project access has been removed", projectId);
              return;
            }

            sendMessage(ws, {
              type: "PROJECT_JOINED",
              projectId,
              message: "Successfully joined project room",
            });

            return;
          }

          // ==================================
          // LEAVE PROJECT ROOM
          // ==================================

          if (event.type === "LEAVE_PROJECT") {
            const projectId = event.projectId;

            if (typeof projectId !== "string" || !UUID_REGEX.test(projectId)) {
              sendError(ws, "Invalid project ID");
              return;
            }

            removeFromProjectRoom(projectId, ws);

            sendMessage(ws, {
              type: "PROJECT_LEFT",
              projectId,
            });

            return;
          }

          // ==================================
          // UNKNOWN EVENT
          // ==================================

          sendError(ws, "Unknown WebSocket event");
        } catch (error) {
          console.error("WebSocket message error:", error);

          sendError(ws, "Invalid WebSocket message");
        }
      }

      // ======================================
      // INCOMING MESSAGES
      // ======================================

      ws.on("message", (message) => {
        messageQueue = messageQueue
          .then(() => handleMessage(message as Buffer))
          .catch((error) => {
            console.error("WebSocket queue error:", error);
            sendError(ws, "Failed to process WebSocket message");
          });
      });

      // ======================================
      // DISCONNECTION
      // ======================================

      ws.on("close", () => {
        removeUserConnection(userId, ws);

        console.log(`User ${userId} disconnected`);
      });

      ws.on("error", (error) => {
        console.error(`WebSocket error for user ${userId}:`, error);
      });
    });

    // ==========================================
    // START SERVER
    // ==========================================

    server.listen(port, hostname, () => {
      console.log(`Server ready at http://${hostname}:${port}`);
      console.log(`WebSocket endpoint: ws://${hostname}:${port}/ws`);
    });
  })
  .catch((error) => {
    console.error("Server startup error:", error);
    process.exit(1);
  });
