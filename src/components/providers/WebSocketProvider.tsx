"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

type WebSocketEvent = {
  type: string;
  [key: string]: unknown;
};

type WebSocketContextType = {
  connected: boolean;
  lastEvent: WebSocketEvent | null;
  joinProject: (projectId: string) => void;
  leaveProject: (projectId: string) => void;
};

const WebSocketContext = createContext<WebSocketContextType | null>(null);

export function WebSocketProvider({ children }: { children: ReactNode }) {
  const socketRef = useRef<WebSocket | null>(null);

  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track how many components currently need each project room.
  const joinedProjectsRef = useRef<Map<string, number>>(new Map());

  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<WebSocketEvent | null>(null);

  useEffect(() => {
    let isActive = true;
    let reconnectDelay = 1000;

    const connect = () => {
      if (!isActive) return;

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";

      const socket = new WebSocket(`${protocol}//${window.location.host}/ws`);

      socketRef.current = socket;

      socket.onopen = () => {
        if (!isActive || socketRef.current !== socket) {
          socket.close();
          return;
        }

        reconnectDelay = 1000;
        setConnected(true);

        // Restore all active project subscriptions.
        joinedProjectsRef.current.forEach((_, projectId) => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(
              JSON.stringify({
                type: "JOIN_PROJECT",
                projectId,
              }),
            );
          }
        });
      };

      socket.onmessage = (event) => {
        if (!isActive || socketRef.current !== socket) return;

        try {
          const data = JSON.parse(event.data) as WebSocketEvent;

          // Remove rejected subscriptions so they aren't retried
          // indefinitely after every reconnection.
          if (data.type === "ERROR" && typeof data.projectId === "string") {
            joinedProjectsRef.current.delete(data.projectId);
          }

          setLastEvent(data);
        } catch {
          console.error("Invalid WebSocket message");
        }
      };

      socket.onclose = () => {
        if (!isActive || socketRef.current !== socket) return;

        socketRef.current = null;
        setConnected(false);

        reconnectTimerRef.current = setTimeout(() => {
          reconnectTimerRef.current = null;

          reconnectDelay = Math.min(reconnectDelay * 2, 30000);

          connect();
        }, reconnectDelay);
      };

      socket.onerror = () => {
        socket.close();
      };
    };

    connect();

    return () => {
      isActive = false;

      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      const socket = socketRef.current;
      socketRef.current = null;

      if (socket) {
        socket.close();
      }

      setConnected(false);
    };
  }, []);

  // ==========================================
  // JOIN PROJECT
  // ==========================================

  const joinProject = useCallback((projectId: string) => {
    const currentCount = joinedProjectsRef.current.get(projectId) ?? 0;

    joinedProjectsRef.current.set(projectId, currentCount + 1);

    // Only send JOIN_PROJECT for the first subscriber.
    if (currentCount > 0) return;

    const socket = socketRef.current;

    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(
        JSON.stringify({
          type: "JOIN_PROJECT",
          projectId,
        }),
      );
    }
  }, []);

  // ==========================================
  // LEAVE PROJECT
  // ==========================================

  const leaveProject = useCallback((projectId: string) => {
    const currentCount = joinedProjectsRef.current.get(projectId);

    if (!currentCount) return;

    if (currentCount > 1) {
      joinedProjectsRef.current.set(projectId, currentCount - 1);
      return;
    }

    joinedProjectsRef.current.delete(projectId);

    const socket = socketRef.current;

    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(
        JSON.stringify({
          type: "LEAVE_PROJECT",
          projectId,
        }),
      );
    }
  }, []);

  return (
    <WebSocketContext.Provider
      value={{
        connected,
        lastEvent,
        joinProject,
        leaveProject,
      }}
    >
      {children}
    </WebSocketContext.Provider>
  );
}

export function useWebSocket() {
  const context = useContext(WebSocketContext);

  if (!context) {
    throw new Error("useWebSocket must be used inside WebSocketProvider");
  }

  return context;
}
