import { NavLink, useNavigate } from "react-router-dom";
import { useState, useRef, useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useNotifications } from "../contexts/NotificationContext";
import { useSystemDialog } from "../contexts/SystemDialogContext";
import { apiUrl } from "../api";
import "./Header.css";

// reverse lookup: db facility id -> frontend route slug
const dbIdToSlug = {
  1: "veale-courts",
  2: "veale-cardio",
  3: "veale-weight-room",
  4: "disanto",
  5: "wyant",
  6: "horsburgh",
  7: "van-horn",
  8: "veale-natatorium",
};

function Header() {
  const { isAuthenticated, user, role, logout, token } = useAuth();
  const {
    notifications,
    unreadCount,
    notificationsLoadError,
    clearNotificationsLoadError,
    refreshNotifications,
    markAsRead,
    markAllAsRead,
  } = useNotifications();
  const { showInfo } = useSystemDialog();
  const navigate = useNavigate();
  const [showPanel, setShowPanel] = useState(false);
  const panelRef = useRef(null);
  const [profilePicture, setProfilePicture] = useState(null);

  // Close notification panel when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setShowPanel(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Fetch profile picture when authenticated
  useEffect(() => {
    if (isAuthenticated) {
      fetchProfilePicture();
    } else {
      setProfilePicture(null);
    }
  }, [isAuthenticated]);

  async function fetchProfilePicture() {
    try {
      const response = await fetch(apiUrl("/api/profile"), {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (response.ok) {
        const data = await response.json();
        setProfilePicture(data.profilePicture);
      }
    } catch (err) {
      console.error('Failed to fetch profile picture', err);
    }
  }

  function getNavLinkClass(isActive) {
    return isActive ? "nav-link nav-link-active" : "nav-link";
  }
  function getLoginLinkClass(isActive) {
    let baseClass = "nav-link nav-link-login";
    if (isActive) baseClass += " nav-link-active";
    return baseClass;
  }

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  // turn a date string into "5m ago", "2h ago", etc
  function getTimeAgo(dateStr) {
    const now = new Date();
    const date = new Date(dateStr);
    const diffMs = now - date;
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return "Just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    return `${diffDay}d ago`;
  }

  // pick an icon based on notification type
  function getNotificationIcon(type) {
    switch (type) {
      case "event_created": return "📋";
      case "event_request_submitted": return "📨";
      case "event_approved": return "✅";
      case "event_cancelled": return "❌";
      case "new_event":
      case "official_event_published":
        return "🎉";
      case "facility_update": return "🏟️";
      case "conflict_report": return "⚠️";
      case "conflict_report_received": return "✅";
      default: return "🔔";
    }
  }

  // when user clicks a notification, go to the right page
  function handleNotificationClick(n) {
    if (!n.read) markAsRead(n.id);
    setShowPanel(false);

    const data = n.data || {};

    // Show a quick popup card summarizing the change
    if (
      n.type === "event_approved" ||
      n.type === "event_cancelled" ||
      n.type === "event_deleted" ||
      n.type === "event_pending"
    ) {
      showInfo(n.message, n.title || "Event Update");
    }

    if (n.type === "event_created") {
      // admin: go to admin dashboard and open review modal for this event
      navigate(`/admin?reviewEvent=${data.eventId}`);
    } else if (n.type === "event_request_submitted") {
      showInfo(n.message, n.title || "Request submitted");
      navigate("/events");
    } else if (n.type === "conflict_report") {
      navigate("/admin?tab=reports");
    } else if (n.type === "conflict_report_received") {
      navigate("/faculty/report-conflict");
      showInfo(n.message, n.title || "Conflict report");
    } else if (
      n.type === "event_approved" ||
      n.type === "new_event" ||
      n.type === "official_event_published"
    ) {
      // student: go to the facility page to see the event
      const slug = dbIdToSlug[data.facilityId];
      if (slug) {
        navigate(`/facility/${slug}`);
      } else {
        navigate("/events");
      }
    } else if (n.type === "event_cancelled" || n.type === "event_deleted" || n.type === "event_pending") {
      // student: go to the facility page
      const slug = dbIdToSlug[data.facilityId];
      if (slug) {
        navigate(`/facility/${slug}`);
      } else {
        navigate("/events");
      }
    }
  }

  return (
    <header className="header">
      <div className="header-container">
        <NavLink to="/" className="header-brand">
          <div className="header-logo">
            <img src="/cwru-logo.png" alt="CWRU" height="36" />
          </div>
          <div className="header-title">
            <span className="header-title-main">Get Space</span>
            <span className="header-title-sub">at Case</span>
          </div>
        </NavLink>

        <nav className="header-nav">
          <NavLink to="/" className={({ isActive }) => getNavLinkClass(isActive)}>
            <span>Map</span>
          </NavLink>
          <NavLink to="/facilities" className={({ isActive }) => getNavLinkClass(isActive)}>
            <span>Facilities</span>
          </NavLink>

          {isAuthenticated && (
            <NavLink to="/events" className={({ isActive }) => getNavLinkClass(isActive)}>
              <span>Events</span>
            </NavLink>
          )}

          {role === "faculty" && (
            <NavLink
              to="/faculty/report-conflict"
              className={({ isActive }) => getNavLinkClass(isActive)}
            >
              <span>Report Conflict</span>
            </NavLink>
          )}
          
          {/* admin access only */}
          {role === "admin" && (
            <NavLink to="/admin" className={({ isActive }) => getNavLinkClass(isActive)}>
              <span>Admin</span>
            </NavLink>
          )}
        </nav>

        <div className="header-actions">
          {/* notification bell */}
          {isAuthenticated && (
            <div className="notification-wrapper" ref={panelRef}>
              <button
                className="notification-bell"
                onClick={() => setShowPanel((prev) => !prev)}
                aria-label="Notifications"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                {unreadCount > 0 && (
                  <span className="notification-badge">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {/* dropdown panel */}
              {showPanel && (
                <div className="notification-panel">
                  <div className="notification-panel-header">
                    <span className="notification-panel-title">Notifications</span>
                    {unreadCount > 0 && (
                      <button className="notification-mark-all" onClick={markAllAsRead}>
                        Mark all read
                      </button>
                    )}
                  </div>
                  {notificationsLoadError && (
                    <div className="notification-panel-error" role="alert">
                      <p>{notificationsLoadError}</p>
                      <div className="notification-panel-error-actions">
                        <button
                          type="button"
                          className="notification-retry"
                          onClick={() => {
                            clearNotificationsLoadError();
                            refreshNotifications();
                          }}
                        >
                          Retry
                        </button>
                        <button
                          type="button"
                          className="notification-dismiss"
                          onClick={clearNotificationsLoadError}
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="notification-panel-list">
                    {notifications.length === 0 ? (
                      <div className="notification-empty">No notifications yet</div>
                    ) : (
                      notifications.slice(0, 20).map((n) => (
                        <div
                          key={n.id}
                          className={`notification-item${n.read ? "" : " unread"}`}
                          onClick={() => handleNotificationClick(n)}
                        >
                          <span className="notification-icon">{getNotificationIcon(n.type)}</span>
                          <div className="notification-item-content">
                            <div className="notification-item-title">{n.title}</div>
                            <div className="notification-item-message">{n.message}</div>
                            <div className="notification-item-time">{getTimeAgo(n.created_at)}</div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* login button */}
          {isAuthenticated ? (
            <>
              {user?.name && <NavLink to="/profile" className="header-user">{user.name}</NavLink>}
              {profilePicture && <img src={profilePicture} alt="Profile" className="header-profile-pic" />}
              <button type="button" className="nav-link nav-link-login" onClick={handleLogout}>
                <span>Logout</span>
              </button>
            </>
          ) : (
            <NavLink to="/login" className={({ isActive }) => getLoginLinkClass(isActive)}>
              <span>Login</span>
            </NavLink>
          )}
        </div>
      </div>
    </header>
  );
}

export default Header;
