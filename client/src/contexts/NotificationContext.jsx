import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useAuth } from "./AuthContext";
import { useSocket } from "./SocketContext";
import { apiUrl } from "../api";

const NotificationContext = createContext(null);

// Handles fetching + receiving notifications
// also provides mark as read / mark all read functions
export function NotificationProvider({ children }) {
  const { token, isAuthenticated } = useAuth();
  const { socket } = useSocket();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadError, setLoadError] = useState("");

  function parseNotificationRows(data) {
    if (!Array.isArray(data)) return [];
    return data.map((n) => {
      let parsedData = n.data;
      if (typeof n.data === "string") {
        try {
          parsedData = JSON.parse(n.data);
        } catch {
          parsedData = {};
        }
      }
      return { ...n, data: parsedData ?? {} };
    });
  }

  const refreshNotifications = useCallback(async () => {
    if (!token) return;
    setLoadError("");
    try {
      const res = await fetch(apiUrl("/api/notifications"), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const msg =
          data && typeof data === "object" && (data.error || data.message)
            ? String(data.error || data.message)
            : `Could not load notifications (${res.status}).`;
        setLoadError(msg);
        return;
      }
      const parsed = parseNotificationRows(Array.isArray(data) ? data : []);
      setNotifications(parsed);
      setUnreadCount(parsed.filter((n) => !n.read).length);
    } catch (e) {
      setLoadError(
        e instanceof Error && e.message
          ? e.message
          : "Could not load notifications. Check your connection or try again."
      );
    }
  }, [token]);

  const clearLoadError = useCallback(() => setLoadError(""), []);

  // Fetch notifications from server on login
  useEffect(() => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
      setLoadError("");
      return;
    }

    refreshNotifications();
  }, [token, isAuthenticated, refreshNotifications]);

  // Listen for new notifications in real time
  useEffect(() => {
    if (!socket) return;

    function handleNew(notification) {
      const parsed = {
        ...notification,
        data:
          typeof notification.data === "string"
            ? (() => {
                try {
                  return JSON.parse(notification.data);
                } catch {
                  return {};
                }
              })()
            : notification.data ?? {},
      };
      setNotifications((prev) => [parsed, ...prev]);
      setUnreadCount((prev) => prev + 1);
    }

    socket.on("notification:new", handleNew);
    return () => socket.off("notification:new", handleNew);
  }, [socket]);

  // Mark single notification as read
  const markAsRead = useCallback(
    async (id) => {
      await fetch(apiUrl(`/api/notifications/${id}/read`), {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: 1 } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    },
    [token]
  );

  // Mark all notifications as read
  const markAllAsRead = useCallback(async () => {
    await fetch(apiUrl("/api/notifications/read-all"), {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}` },
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: 1 })));
    setUnreadCount(0);
  }, [token]);

  // Global value for when calling useNotifications()
  const value = {
    notifications,
    unreadCount,
    notificationsLoadError: loadError,
    clearNotificationsLoadError: clearLoadError,
    markAsRead,
    markAllAsRead,
    refreshNotifications,
  };

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotifications must be used within NotificationProvider");
  return ctx;
}
