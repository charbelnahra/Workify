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

  // Keep track of project rooms across reconnections.
  const joinedProjectsRef = useRef<Set<string>>(new Set());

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
        if (!isActive) {
          socket.close();
          return;
        }

        reconnectDelay = 1000;
        setConnected(true);

        // Rejoin all previously joined project rooms.
        joinedProjectsRef.current.forEach((projectId) => {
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
          setLastEvent(data);
        } catch {
          console.error("Invalid WebSocket message");
        }
      };

      socket.onclose = () => {
        if (!isActive) return;

        if (socketRef.current === socket) {
          socketRef.current = null;
        }

        setConnected(false);

        reconnectTimerRef.current = setTimeout(() => {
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

      socketRef.current?.close();
      socketRef.current = null;

      setConnected(false);
    };
  }, []);

  // Join a project, even if the socket is still connecting.
  const joinProject = useCallback((projectId: string) => {
    joinedProjectsRef.current.add(projectId);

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

  // Leave a project and stop automatically rejoining it.
  const leaveProject = useCallback((projectId: string) => {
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
