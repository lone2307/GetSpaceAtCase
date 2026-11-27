import { createContext, useContext, useEffect, useState, useRef } from "react";
import { io } from "socket.io-client";
import { useAuth } from "./AuthContext";
import { socketIoOrigin } from "../api";

const SocketContext = createContext(null);

// Wrapper for managing the socket.io connection
// connects when user is logged in, disconnects on logout
export function SocketProvider({ children }) {
  const { token, isAuthenticated } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const socketRef = useRef(null);

  useEffect(() => {
    // Disconnect if user logged out
    if (!isAuthenticated || !token) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setSocket(null);
        setConnected(false);
      }
      return;
    }

    // Same host as API (see api.js); default io() would hit the Vite dev server only.
    const origin = socketIoOrigin();
    const newSocket = origin
      ? io(origin, {
          auth: { token },
          transports: ["websocket", "polling"],
        })
      : io({
          auth: { token },
          transports: ["websocket", "polling"],
        });

    newSocket.on("connect", () => {
      console.log("Socket.IO connected");
      setConnected(true);
    });

    newSocket.on("disconnect", () => {
      console.log("Socket.IO disconnected");
      setConnected(false);
    });

    newSocket.on("connect_error", (err) => {
      console.error("Socket.IO connection error:", err.message);
    });

    socketRef.current = newSocket;
    setSocket(newSocket);

    // Clean up on unmount
    return () => {
      newSocket.disconnect();
      socketRef.current = null;
    };
  }, [token, isAuthenticated]);

  return (
    <SocketContext.Provider value={{ socket, connected }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error("useSocket must be used within SocketProvider");
  return ctx;
}
