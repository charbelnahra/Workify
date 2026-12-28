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
  const cookies = request.headers.cookie || "";

  const tokenCookie = cookies
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${AUTH_COOKIE_NAME}=`));

  if (!tokenCookie) return null;

  const token = tokenCookie.substring(AUTH_COOKIE_NAME.length + 1);

  return verifyToken(token);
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

      // Let Next.js handle its own WebSocket upgrades.
      if (pathname !== "/ws") {
        return;
      }

      // Validate browser origin.
      if (!isAllowedOrigin(request.headers.origin)) {
        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        socket.destroy();
        return;
      }

      // Authenticate using the HTTP-only cookie.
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

    wss.on("connection", (ws: WebSocket, _request: IncomingMessage) => {
      const userId = authenticatedUsers.get(ws);

      if (!userId) {
        ws.close(4001, "Authentication failed");
        return;
      }

      console.log(`User ${userId} connected`);

      addUserConnection(userId, ws);

      ws.send(
        JSON.stringify({
          type: "CONNECTED",
          message: "Authenticated WebSocket connection established",
        }),
      );

      // ======================================
      // INCOMING MESSAGES
      // ======================================

      ws.on("message", async (message) => {
        try {
          const data = JSON.parse(message.toString());

          if (
            typeof data !== "object" ||
            data === null ||
            Array.isArray(data)
          ) {
            ws.send(
              JSON.stringify({
                type: "ERROR",
                message: "Invalid message format",
              }),
            );
            return;
          }

          // ==================================
          // JOIN PROJECT ROOM
          // ==================================

          if (data.type === "JOIN_PROJECT") {
            const projectId = data.projectId;

            if (typeof projectId !== "string" || !UUID_REGEX.test(projectId)) {
              ws.send(
                JSON.stringify({
                  type: "ERROR",
                  message: "Invalid project ID",
                }),
              );
              return;
            }

            // Check membership before joining.
            const membership = await prisma.projectMember.findUnique({
              where: {
                projectId_userId: {
                  projectId,
                  userId,
                },
              },
            });

            if (!membership) {
              ws.send(
                JSON.stringify({
                  type: "ERROR",
                  message: "You are not a member of this project",
                }),
              );
              return;
            }

            addToProjectRoom(projectId, ws);

            // Recheck membership to prevent a removed
            // member from joining during a concurrent request.
            const currentMembership = await prisma.projectMember.findUnique({
              where: {
                projectId_userId: {
                  projectId,
                  userId,
                },
              },
            });

            if (!currentMembership) {
              removeFromProjectRoom(projectId, ws);

              ws.send(
                JSON.stringify({
                  type: "ERROR",
                  message: "Your project membership has been removed",
                }),
              );
              return;
            }

            ws.send(
              JSON.stringify({
                type: "PROJECT_JOINED",
                projectId,
                message: "Successfully joined project room",
              }),
            );

            return;
          }

          // ==================================
          // LEAVE PROJECT ROOM
          // ==================================

          if (data.type === "LEAVE_PROJECT") {
            const projectId = data.projectId;

            if (typeof projectId !== "string" || !UUID_REGEX.test(projectId)) {
              ws.send(
                JSON.stringify({
                  type: "ERROR",
                  message: "Invalid project ID",
                }),
              );
              return;
            }

            removeFromProjectRoom(projectId, ws);

            ws.send(
              JSON.stringify({
                type: "PROJECT_LEFT",
                projectId,
              }),
            );

            return;
          }

          // ==================================
          // UNKNOWN EVENT
          // ==================================

          ws.send(
            JSON.stringify({
              type: "ERROR",
              message: "Unknown WebSocket event",
            }),
          );
        } catch (error) {
          console.error("WebSocket message error:", error);

          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: "ERROR",
                message: "Invalid WebSocket message",
              }),
            );
          }
        }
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
