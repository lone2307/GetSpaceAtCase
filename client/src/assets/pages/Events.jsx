// Events page
import "./Events.css";
import { useEffect, useState, useCallback, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useNotifications } from "../../contexts/NotificationContext";
import { useSocket } from "../../contexts/SocketContext";
import { Card, Button } from "../../components/ui";
import { apiUrl } from "../../api";

const SOURCE_SCHOOL = "school";
const SOURCE_ORGANIZATION = "organization";
const SOURCE_COURSE = "course";
const SOURCE_STUDENT = "student";

const SOURCE_TAB_IDS = [
  SOURCE_SCHOOL,
  SOURCE_ORGANIZATION,
  SOURCE_COURSE,
  SOURCE_STUDENT,
];

/** Tabs visible to non-admin users (no "Student" bucket — that is admin-only). */
const SOURCE_TAB_IDS_NON_ADMIN = [
  SOURCE_SCHOOL,
  SOURCE_ORGANIZATION,
  SOURCE_COURSE,
];

function getEventCreatorRole(e) {
  return e.userRole ?? e.user_role ?? e.userrole ?? null;
}

function normalizeCreatorRole(role) {
  if (role == null || role === "") return "student";
  if (role === "user") return "student";
  if (role === "moderator") return "admin";
  return role;
}

function eventBelongsToSource(e, source) {
  const official = e.eventType === "official";
  const r = normalizeCreatorRole(getEventCreatorRole(e));

  if (source === SOURCE_SCHOOL) return official;
  if (official) return false;
  if (source === SOURCE_ORGANIZATION) return r === "organizer";
  if (source === SOURCE_COURSE) return r === "faculty";
  if (source === SOURCE_STUDENT) return r !== "organizer" && r !== "faculty";
  return false;
}

function Events() {
  const { token, user, role } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { socket } = useSocket();
  const { notifications } = useNotifications();
  const [myEvents, setMyEvents] = useState([]);
  const [allEvents, setAllEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const rawSource = searchParams.get("source");
  const isAdmin = role === "admin";
  const allowedSources = isAdmin ? SOURCE_TAB_IDS : SOURCE_TAB_IDS_NON_ADMIN;
  const activeSource = allowedSources.includes(rawSource) ? rawSource : SOURCE_SCHOOL;

  function setEventSource(next) {
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        p.set("source", next);
        return p;
      },
      { replace: true }
    );
  }

  const loadEvents = useCallback(() => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    Promise.all([
      fetch(apiUrl("/api/event/mine"), { headers }),
      fetch(apiUrl("/api/event"), { headers }),
    ])
      .then(async ([mineRes, allRes]) => {
        if (!mineRes.ok) {
          const body = await mineRes.json().catch(() => ({}));
          throw new Error(body.error || "Failed to load your events");
        }
        const mineData = await mineRes.json();

        let allData = [];
        if (allRes.ok) {
          allData = await allRes.json();
        }

        const mineList = Array.isArray(mineData) ? mineData : [];
        setMyEvents(mineList);
        setAllEvents(Array.isArray(allData) ? allData : []);

        setLoading(false);
      })
      .catch((err) => {
        setError(err.message || "Failed to load events");
        setMyEvents([]);
        setAllEvents([]);
        setLoading(false);
      });
  }, [token, user]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  // Non-admins cannot use the Student tab; drop stale ?source=student from the URL
  useEffect(() => {
    if (isAdmin || rawSource !== SOURCE_STUDENT) return;
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        p.set("source", SOURCE_SCHOOL);
        return p;
      },
      { replace: true }
    );
  }, [isAdmin, rawSource, setSearchParams]);

  // Also refresh when we receive event-related notifications
  useEffect(() => {
    if (!notifications || notifications.length === 0) return;
    const latest = notifications[0];
    if (
      latest.type === "event_deleted" ||
      latest.type === "event_cancelled" ||
      latest.type === "event_approved" ||
      latest.type === "event_pending" ||
      latest.type === "event_request_submitted"
    ) {
      loadEvents();
    }
  }, [notifications, loadEvents]);

  useEffect(() => {
    if (!socket) return;
    function handleStatusChanged() {
      loadEvents();
    }
    socket.on("event:statusChanged", handleStatusChanged);
    // Also refresh when facility events change (e.g. admin deletes an event)
    function handleFacilityUpdated() {
      loadEvents();
    }
    socket.on("facility:eventsUpdated", handleFacilityUpdated);

    return () => {
      socket.off("event:statusChanged", handleStatusChanged);
      socket.off("facility:eventsUpdated", handleFacilityUpdated);
    };
  }, [socket, loadEvents]);

  function formatDateTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
  }
  
  const now = new Date();
  const upcomingMyEvents = myEvents.filter(e => e.startTime && new Date(e.startTime) >= now);
  const pastMyEvents = myEvents.filter(e => !e.startTime || new Date(e.startTime) < now);

  /** Approved upcoming events for the source tabs (School / Organization / Course / Student).
   * Includes the current user's events so faculty/organizer counts update when their request is approved. */
  const upcomingApprovedForTabs = useMemo(() => {
    const now = new Date();
    let list = (Array.isArray(allEvents) ? allEvents : [])
      .filter((e) => e.status === "approved")
      .filter((e) => {
        const start = e.startTime ? new Date(e.startTime) : null;
        return start && start >= now;
      });
    // Non-admins do not see the Student bucket (other students' bookings) anywhere.
    if (!isAdmin) {
      list = list.filter((e) => !eventBelongsToSource(e, SOURCE_STUDENT));
    }
    return list.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
  }, [allEvents, isAdmin]);

  const upcomingByTab = useMemo(
    () =>
      upcomingApprovedForTabs.filter((e) => eventBelongsToSource(e, activeSource)),
    [upcomingApprovedForTabs, activeSource]
  );

  const adminEventsByTab = useMemo(
    () => allEvents.filter((e) => eventBelongsToSource(e, activeSource)),
    [allEvents, activeSource]
  );

  const sourceCountsAdmin = useMemo(() => {
    const counts = {
      [SOURCE_SCHOOL]: 0,
      [SOURCE_ORGANIZATION]: 0,
      [SOURCE_COURSE]: 0,
      [SOURCE_STUDENT]: 0,
    };
    for (const e of allEvents) {
      for (const id of SOURCE_TAB_IDS) {
        if (eventBelongsToSource(e, id)) counts[id] += 1;
      }
    }
    return counts;
  }, [allEvents]);

  const sourceCountsUpcoming = useMemo(() => {
    const counts = {
      [SOURCE_SCHOOL]: 0,
      [SOURCE_ORGANIZATION]: 0,
      [SOURCE_COURSE]: 0,
      [SOURCE_STUDENT]: 0,
    };
    const tabIds = isAdmin ? SOURCE_TAB_IDS : SOURCE_TAB_IDS_NON_ADMIN;
    for (const e of upcomingApprovedForTabs) {
      for (const id of tabIds) {
        if (eventBelongsToSource(e, id)) counts[id] += 1;
      }
    }
    return counts;
  }, [upcomingApprovedForTabs, isAdmin]);

  function renderSourceTabs(counts, hint, { showStudentTab = true } = {}) {
    return (
      <>
        <div
          className="events-source-tabs"
          role="tablist"
          aria-label="Filter by event source"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSource === SOURCE_SCHOOL}
            className={`events-source-tab${activeSource === SOURCE_SCHOOL ? " events-source-tab--active" : ""}`}
            onClick={() => setEventSource(SOURCE_SCHOOL)}
          >
            School ({counts[SOURCE_SCHOOL]})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSource === SOURCE_ORGANIZATION}
            className={`events-source-tab${activeSource === SOURCE_ORGANIZATION ? " events-source-tab--active" : ""}`}
            onClick={() => setEventSource(SOURCE_ORGANIZATION)}
          >
            Organization ({counts[SOURCE_ORGANIZATION]})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSource === SOURCE_COURSE}
            className={`events-source-tab${activeSource === SOURCE_COURSE ? " events-source-tab--active" : ""}`}
            onClick={() => setEventSource(SOURCE_COURSE)}
          >
            Course ({counts[SOURCE_COURSE]})
          </button>
          {showStudentTab && (
            <button
              type="button"
              role="tab"
              aria-selected={activeSource === SOURCE_STUDENT}
              className={`events-source-tab${activeSource === SOURCE_STUDENT ? " events-source-tab--active" : ""}`}
              onClick={() => setEventSource(SOURCE_STUDENT)}
            >
              Student ({counts[SOURCE_STUDENT]})
            </button>
          )}
        </div>
        {hint && <p className="events-source-hint">{hint}</p>}
      </>
    );
  }

  return (
    <div className="events-page">

      <div className="events-header">
        <h1>{isAdmin ? "Events" : "My Events"}</h1>
        <Button
          variant="primary"
          onClick={() => navigate("/event-request")}
        >
          {isAdmin ? "Create Event" : "Submit Event Request"}
        </Button>
      </div>

      {loading && (
        <div className="events-loading">
          <p>Loading your events…</p>
        </div>
      )}

      {!loading && error && (
        <div className="events-error">
          <p>{error}</p>
        </div>
      )}

      {/* Non-admin view: my upcoming/past + upcoming approved from others */}
      {!isAdmin && (
        <>
          {!loading && !error && myEvents.length === 0 && (
            <div className="events-empty">
              <p>You have not created any events yet.</p>
            </div>
          )}

          {!loading && !error && upcomingMyEvents.length > 0 && (
            <div className="events-section">
              <h2 className="events-section-title">My Upcoming Events</h2>
              <div className="events-list">
                {upcomingMyEvents.map((event) => (
                  <Card
                    key={event.id}
                    variant="elevated"
                    padding="medium"
                    className="event-card"
                  >
                    <div className="event-card-header">
                      <h3 className="event-title">{event.title}</h3>
                      <span className={`event-status-badge status-${event.status}`}>
                        {event.status}
                      </span>
                    </div>
                    <p className="event-facility">
                      {event.facilityName || "Facility unknown"}
                    </p>
                    <p className="event-time-range">
                      {formatDateTime(event.startTime)} –{" "}
                      {formatDateTime(event.endTime)}
                    </p>
                    {event.description && (
                      <p className="event-description">{event.description}</p>
                    )}
                    {event.status === "cancelled" && event.cancelReason && (
                      <p className="event-cancel-reason">
                        Cancelled: {event.cancelReason}
                      </p>
                    )}
                  </Card>
                ))}
              </div>
            </div>
          )}

          {!loading && !error && pastMyEvents.length > 0 && (
            <div className="events-section">
              <h2 className="events-section-title">My Past Events</h2>
              <div className="events-list">
                {pastMyEvents.map((event) => (
                  <Card
                    key={event.id}
                    variant="flat"
                    padding="medium"
                    className="event-card"
                  >
                    <div className="event-card-header">
                      <h3 className="event-title">{event.title}</h3>
                      <span className={`event-status-badge status-${event.status}`}>
                        {event.status}
                      </span>
                    </div>
                    <p className="event-facility">
                      {event.facilityName || "Facility unknown"}
                    </p>
                    <p className="event-time-range">
                      {formatDateTime(event.startTime)} –{" "}
                      {formatDateTime(event.endTime)}
                    </p>
                    {event.description && (
                      <p className="event-description">{event.description}</p>
                    )}
                    {event.status === "cancelled" && event.cancelReason && (
                      <p className="event-cancel-reason">
                        Cancelled: {event.cancelReason}
                      </p>
                    )}
                  </Card>
                ))}
              </div>
            </div>
          )}

          {!loading && !error && (
            <div className="events-upcoming-section">
              <h2 className="events-section-title">Upcoming Approved Events</h2>
              {renderSourceTabs(
                sourceCountsUpcoming,
                "School, Organization, and Course only. The Student tab (other students' bookings) is visible to admins only.",
                { showStudentTab: false }
              )}
              {upcomingByTab.length === 0 ? (
                <p className="events-empty-secondary">
                  No upcoming approved events in this category yet.
                </p>
              ) : (
                <div className="events-list">
                  {upcomingByTab.map((event) => (
                    <Card
                      key={event.id}
                      variant="flat"
                      padding="medium"
                      className="event-card"
                    >
                      <div className="event-card-header">
                        <h3 className="event-title">{event.title}</h3>
                        <span className={`event-status-badge status-${event.status}`}>
                          {event.status}
                        </span>
                      </div>
                      <p className="event-facility">
                        {event.facilityName || "Facility unknown"}
                      </p>
                      <p className="event-time-range">
                        {formatDateTime(event.startTime)} –{" "}
                        {formatDateTime(event.endTime)}
                      </p>
                      {event.description && (
                        <p className="event-description">{event.description}</p>
                      )}
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Admin view: tabs by source (same buckets as admin dashboard) */}
      {isAdmin && !loading && !error && (
        <div className="events-section">
          <h2 className="events-section-title">All Events</h2>
          {renderSourceTabs(
            sourceCountsAdmin,
            "School = official schedule. Other tabs show requests by submitter role."
          )}
          {adminEventsByTab.length === 0 ? (
            <p className="events-empty-secondary">
              No events in this category yet.
            </p>
          ) : (
            <div className="events-list">
              {adminEventsByTab.map((event) => (
                <Card
                  key={event.id}
                  variant="elevated"
                  padding="medium"
                  className="event-card"
                >
                  <div className="event-card-header">
                    <h3 className="event-title">{event.title}</h3>
                    <span className={`event-status-badge status-${event.status}`}>
                      {event.status}
                    </span>
                  </div>
                  <p className="event-facility">
                    {event.facilityName || "Facility unknown"}
                  </p>
                  <p className="event-time-range">
                    {formatDateTime(event.startTime)} –{" "}
                    {formatDateTime(event.endTime)}
                  </p>
                  {event.description && (
                    <p className="event-description">{event.description}</p>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default Events;
