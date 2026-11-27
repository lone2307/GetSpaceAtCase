import "./AdminDashboard.css"
import { EventsTable } from "./EventsTable"
import { EventReviewModal } from "./EventReviewModal"
import AdminUserRoles from "./AdminUserRoles.jsx"
import { useAuth } from "../../contexts/AuthContext"
import { useSocket } from "../../contexts/SocketContext"
import { useEffect, useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { apiUrl, readJsonResponse } from "../../api"

const TAB_EVENTS = "events"
const TAB_HISTORY = "history"
const TAB_REPORTS = "reports"
const TAB_USERS = "users"

/** Sub-filters on Events + History: school (official) vs requester role for user events */
const SOURCE_SCHOOL = "school"
const SOURCE_ORGANIZATION = "organization"
const SOURCE_COURSE = "course"
const SOURCE_STUDENT = "student"

const SOURCE_TAB_IDS = [
  SOURCE_SCHOOL,
  SOURCE_ORGANIZATION,
  SOURCE_COURSE,
  SOURCE_STUDENT,
]

const HISTORY_PAGE_SIZE_OPTIONS = [10, 25, 50]

function getEventCreatorRole(e) {
  const raw = e.userRole ?? e.user_role ?? e.userrole
  return raw
}

function normalizeCreatorRole(role) {
  if (role == null || role === "") return "student"
  if (role === "user") return "student"
  if (role === "moderator") return "admin"
  return role
}

function eventBelongsToSource(e, source) {
  const official = e.eventType === "official"
  const r = normalizeCreatorRole(getEventCreatorRole(e))

  if (source === SOURCE_SCHOOL) return official
  if (official) return false
  if (source === SOURCE_ORGANIZATION) return r === "organizer"
  if (source === SOURCE_COURSE) return r === "faculty"
  if (source === SOURCE_STUDENT) return r !== "organizer" && r !== "faculty"
  return false
}

export default function AdminDashboard() {
  const { token } = useAuth()
  const { socket } = useSocket()
  const [searchParams, setSearchParams] = useSearchParams()
  const [events, setEvents] = useState([])
  const [eventsLoadError, setEventsLoadError] = useState("")
  const [loading, setLoading] = useState(true)
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [historyPage, setHistoryPage] = useState(1)
  const [historyPageSize, setHistoryPageSize] = useState(25)
  const [conflictReports, setConflictReports] = useState([])
  const [loadingReports, setLoadingReports] = useState(false)

  const tabParam = searchParams.get("tab")
  const rawSource = searchParams.get("source")
  const activeSource = SOURCE_TAB_IDS.includes(rawSource) ? rawSource : SOURCE_SCHOOL

  const activeTab =
    searchParams.get("reviewEvent")
      ? TAB_EVENTS
      : tabParam === TAB_USERS
        ? TAB_USERS
        : tabParam === TAB_HISTORY
          ? TAB_HISTORY
          : tabParam === TAB_REPORTS
            ? TAB_REPORTS
            : TAB_EVENTS

  function setActiveTab(next) {
    const review = searchParams.get("reviewEvent")
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        if (next === TAB_USERS) {
          p.set("tab", TAB_USERS)
          p.delete("reviewEvent")
        } else if (next === TAB_HISTORY) {
          p.set("tab", TAB_HISTORY)
        } else if (next === TAB_REPORTS) {
          p.set("tab", TAB_REPORTS)
        } else {
          p.delete("tab")
          if (review) p.set("reviewEvent", review)
          else p.delete("reviewEvent")
        }
        return p
      },
      { replace: true }
    )
  }

  function setEventSource(next) {
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set("source", next)
        return p
      },
      { replace: true }
    )
  }

  function fetchEvents() {
    setLoading(true)
    setEventsLoadError("")
    fetch(apiUrl("/api/event"), {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}))
        if (!res.ok) {
          const msg =
            (body && (body.error || body.message)) ||
            `Could not load events (${res.status}).`
          throw new Error(typeof msg === "string" ? msg : "Could not load events.")
        }
        return body
      })
      .then((data) => {
        const list = Array.isArray(data) ? data : []
        setEvents(list)
        setLoading(false)

        // Check if we got here from a notification click
        const reviewId = searchParams.get("reviewEvent")
        if (reviewId) {
          const match = list.find(e => e.id === Number(reviewId))
          if (match) setSelectedEvent(match)
          const tab = searchParams.get("tab")
          if (tab === TAB_USERS) setSearchParams({ tab: TAB_USERS }, { replace: true })
          else if (tab === TAB_HISTORY) setSearchParams({ tab: TAB_HISTORY }, { replace: true })
          else if (tab === TAB_REPORTS) setSearchParams({ tab: TAB_REPORTS }, { replace: true })
          else setSearchParams({}, { replace: true })
        }
      })
      .catch((err) => {
        setEvents([])
        setEventsLoadError(err.message || "Failed to load events. Check that the server is running.")
        setLoading(false)
      })
  }

  useEffect(() => {
    fetchEvents()
  }, [token])

  useEffect(() => {
    if (activeTab !== TAB_REPORTS || !token) return
    setLoadingReports(true)
    fetch(apiUrl("/api/admin/conflict-reports"), {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(readJsonResponse)
      .then(({ ok, data }) => {
        if (ok && Array.isArray(data)) setConflictReports(data)
        else setConflictReports([])
      })
      .catch(() => setConflictReports([]))
      .finally(() => setLoadingReports(false))
  }, [activeTab, token])

  // Re-fetch or update when events change in real time
  useEffect(() => {
    if (!socket) return

    function handleNewEvent(payload) {
      const { eventId, event } = payload || {}
      // If we get a full event, upsert directly; otherwise fall back to refetch.
      if (event && eventId) {
        setEvents(prev => {
          const exists = prev.some(e => e.id === eventId)
          if (exists) {
            return prev.map(e => (e.id === eventId ? { ...e, ...event } : e))
          }
          return [event, ...prev]
        })
      } else {
        fetchEvents()
      }
    }

    function handleStatusChanged({ eventId, status, event }) {
      setEvents(prev => {
        const found = prev.some(e => e.id === eventId)

        // If backend sent a full event row, use it to keep all fields in sync.
        if (event) {
          if (found) {
            return prev.map(e => (e.id === eventId ? { ...e, ...event } : e))
          }
          // New event we didn't know about yet (e.g. organizer request)
          return [event, ...prev]
        }

        if (!found) {
          // brand new event but we only know the id/status – pull fresh list
          fetchEvents()
          return prev
        }

        return prev.map(e => (e.id === eventId ? { ...e, status } : e))
      })
    }

    socket.on("event:created", handleNewEvent)
    socket.on("event:statusChanged", handleStatusChanged)
    return () => {
      socket.off("event:created", handleNewEvent)
      socket.off("event:statusChanged", handleStatusChanged)
    }
  }, [socket, token])

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  function getEventDate(e) {
    // prefer startTime; fallback to date string from backend
    const raw = e.startTime || e.date
    const d = raw ? new Date(raw) : new Date()
    d.setHours(0, 0, 0, 0)
    return d
  }

  /** Rows shown on the Events tab: pending, any cancelled, and approved that are still upcoming. Past approved appear under History only. */
  function isVisibleOnEventsPanel(e) {
    if (e.status === "pending") return true
    if (e.status === "cancelled") return true
    if (e.status === "approved" && getEventDate(e) >= today) return true
    return false
  }

  function formatConflictDate(iso) {
    if (!iso) return "—"
    try {
      return new Date(iso).toLocaleString()
    } catch {
      return String(iso)
    }
  }

  const sourceCountsEventsPanel = useMemo(() => {
    const counts = {
      [SOURCE_SCHOOL]: 0,
      [SOURCE_ORGANIZATION]: 0,
      [SOURCE_COURSE]: 0,
      [SOURCE_STUDENT]: 0,
    }
    for (const e of events) {
      if (!isVisibleOnEventsPanel(e)) continue
      for (const id of SOURCE_TAB_IDS) {
        if (eventBelongsToSource(e, id)) counts[id] += 1
      }
    }
    return counts
  }, [events, today])

  const sourceCountsHistoryPanel = useMemo(() => {
    const counts = {
      [SOURCE_SCHOOL]: 0,
      [SOURCE_ORGANIZATION]: 0,
      [SOURCE_COURSE]: 0,
      [SOURCE_STUDENT]: 0,
    }
    for (const e of events) {
      if (getEventDate(e) >= today) continue
      for (const id of SOURCE_TAB_IDS) {
        if (eventBelongsToSource(e, id)) counts[id] += 1
      }
    }
    return counts
  }, [events, today])

  const sourceEvents = useMemo(
    () => events.filter((e) => eventBelongsToSource(e, activeSource)),
    [events, activeSource]
  )

  const pendingEvents = sourceEvents.filter(e => e.status === "pending")
  const approvedEvents = sourceEvents.filter(
    e => e.status === "approved" && getEventDate(e) >= today
  )
  const cancelledEvents = sourceEvents.filter(e => e.status === "cancelled")
  const pastEvents = sourceEvents.filter(e => getEventDate(e) < today)

  const historyTotal = pastEvents.length
  const historyTotalPages =
    historyTotal === 0 ? 0 : Math.ceil(historyTotal / historyPageSize)
  const effectiveHistoryPage =
    historyTotalPages === 0 ? 1 : Math.min(historyPage, historyTotalPages)
  const historyRangeStart =
    historyTotal === 0 ? 0 : (effectiveHistoryPage - 1) * historyPageSize + 1
  const historyRangeEnd = Math.min(
    effectiveHistoryPage * historyPageSize,
    historyTotal
  )

  useEffect(() => {
    if (historyTotalPages > 0 && historyPage > historyTotalPages) {
      setHistoryPage(historyTotalPages)
    }
  }, [historyTotalPages, historyPage])

  function handleDeleteEvent(eventToDelete) {
    fetch(apiUrl(`/api/event/${eventToDelete.id}`), {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => (res.ok ? res.json() : Promise.reject(res)))
      .then(() => {
        setEvents(prev => prev.filter(e => e.id !== eventToDelete.id))
      })
      .catch(() => {
        // optional: toast error
      })
  }

  return (
    <div className="admin-dashboard">
      <h1>Facilities Admin Dashboard</h1>

      {eventsLoadError && (
        <div className="admin-dashboard-error-banner" role="alert">
          <p>{eventsLoadError}</p>
          <button type="button" className="admin-dashboard-retry-btn" onClick={fetchEvents}>
            Retry
          </button>
        </div>
      )}

      <div className="admin-dashboard-tabs" role="tablist" aria-label="Admin sections">
        <button
          type="button"
          role="tab"
          id="admin-tab-events"
          aria-selected={activeTab === TAB_EVENTS}
          aria-controls="admin-panel-events"
          className={`admin-dashboard-tab${activeTab === TAB_EVENTS ? " admin-dashboard-tab--active" : ""}`}
          onClick={() => setActiveTab(TAB_EVENTS)}
        >
          Events
        </button>
        <button
          type="button"
          role="tab"
          id="admin-tab-history"
          aria-selected={activeTab === TAB_HISTORY}
          aria-controls="admin-panel-history"
          className={`admin-dashboard-tab${activeTab === TAB_HISTORY ? " admin-dashboard-tab--active" : ""}`}
          onClick={() => setActiveTab(TAB_HISTORY)}
        >
          History
        </button>
        <button
          type="button"
          role="tab"
          id="admin-tab-reports"
          aria-selected={activeTab === TAB_REPORTS}
          aria-controls="admin-panel-reports"
          className={`admin-dashboard-tab${activeTab === TAB_REPORTS ? " admin-dashboard-tab--active" : ""}`}
          onClick={() => setActiveTab(TAB_REPORTS)}
        >
          Conflict Reports
        </button>
        <button
          type="button"
          role="tab"
          id="admin-tab-users"
          aria-selected={activeTab === TAB_USERS}
          aria-controls="admin-panel-users"
          className={`admin-dashboard-tab${activeTab === TAB_USERS ? " admin-dashboard-tab--active" : ""}`}
          onClick={() => setActiveTab(TAB_USERS)}
        >
          User roles
        </button>
      </div>

      {activeTab === TAB_REPORTS && (
        <div
          id="admin-panel-reports"
          role="tabpanel"
          aria-labelledby="admin-tab-reports"
          className="admin-dashboard-tab-panel"
        >
          <section className="admin-conflict-reports-section">
            <h2>Faculty Conflict Reports</h2>
            <p className="admin-conflict-reports-intro">
              Submissions from faculty when a booking may conflict with classes or other obligations.
            </p>
            {loadingReports ? (
              <p className="admin-dashboard-events-loading">Loading reports…</p>
            ) : conflictReports.length === 0 ? (
              <p className="admin-conflict-reports-empty">No reports yet.</p>
            ) : (
              <div className="admin-conflict-table-wrap">
                <table className="admin-conflict-table">
                  <thead>
                    <tr>
                      <th scope="col">Submitted</th>
                      <th scope="col">Reporter</th>
                      <th scope="col">Facility</th>
                      <th scope="col">Event ID</th>
                      <th scope="col">Summary</th>
                      <th scope="col">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {conflictReports.map((r) => (
                      <tr key={r.id}>
                        <td>{formatConflictDate(r.created_at)}</td>
                        <td>
                          <div className="admin-conflict-reporter">{r.reporterName || "—"}</div>
                          <div className="admin-conflict-email">{r.reporterEmail || ""}</div>
                        </td>
                        <td>{r.facilityName || "—"}</td>
                        <td>{r.event_id != null ? r.event_id : "—"}</td>
                        <td className="admin-conflict-summary">{r.summary}</td>
                        <td className="admin-conflict-details">{r.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === TAB_USERS && (
        <div
          id="admin-panel-users"
          role="tabpanel"
          aria-labelledby="admin-tab-users"
          className="admin-dashboard-tab-panel"
        >
          <AdminUserRoles />
        </div>
      )}

      {activeTab === TAB_HISTORY && (
        <div
          id="admin-panel-history"
          role="tabpanel"
          aria-labelledby="admin-tab-history"
          className="admin-dashboard-tab-panel"
        >
          {loading ? (
            <p className="admin-dashboard-events-loading">Loading events…</p>
          ) : (
            <section className="admin-history-section">
              <div
                className="admin-events-source-tabs"
                role="tablist"
                aria-label="Filter events by source"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSource === SOURCE_SCHOOL}
                  className={`admin-events-source-tab${activeSource === SOURCE_SCHOOL ? " admin-events-source-tab--active" : ""}`}
                  onClick={() => setEventSource(SOURCE_SCHOOL)}
                >
                  School ({sourceCountsHistoryPanel[SOURCE_SCHOOL]})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSource === SOURCE_ORGANIZATION}
                  className={`admin-events-source-tab${activeSource === SOURCE_ORGANIZATION ? " admin-events-source-tab--active" : ""}`}
                  onClick={() => setEventSource(SOURCE_ORGANIZATION)}
                >
                  Organization ({sourceCountsHistoryPanel[SOURCE_ORGANIZATION]})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSource === SOURCE_COURSE}
                  className={`admin-events-source-tab${activeSource === SOURCE_COURSE ? " admin-events-source-tab--active" : ""}`}
                  onClick={() => setEventSource(SOURCE_COURSE)}
                >
                  Course ({sourceCountsHistoryPanel[SOURCE_COURSE]})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSource === SOURCE_STUDENT}
                  className={`admin-events-source-tab${activeSource === SOURCE_STUDENT ? " admin-events-source-tab--active" : ""}`}
                  onClick={() => setEventSource(SOURCE_STUDENT)}
                >
                  Student ({sourceCountsHistoryPanel[SOURCE_STUDENT]})
                </button>
              </div>
              <p className="admin-events-source-hint">
                Counts are past bookings only. School = official schedule; other tabs by submitter role.
              </p>
              <h2>Past Events</h2>
              <div className="admin-history-toolbar">
                <label className="admin-history-field">
                  <span className="admin-history-label">Rows per page</span>
                  <select
                    value={historyPageSize}
                    onChange={(e) => {
                      setHistoryPageSize(Number(e.target.value))
                      setHistoryPage(1)
                    }}
                    aria-label="Past events rows per page"
                  >
                    {HISTORY_PAGE_SIZE_OPTIONS.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <EventsTable
                events={pastEvents}
                pagination={{
                  page: effectiveHistoryPage,
                  pageSize: historyPageSize,
                }}
                defaultSortKey="date"
                defaultSortDir="desc"
                onSortChange={() => setHistoryPage(1)}
                onSelectEvent={setSelectedEvent}
                onDeleteEvent={handleDeleteEvent}
                showCreator
              />
              {historyTotal > 0 && (
                <div
                  className="admin-history-pagination"
                  role="navigation"
                  aria-label="Past events pagination"
                >
                  <span className="admin-history-range">
                    Showing {historyRangeStart}–{historyRangeEnd} of {historyTotal}
                  </span>
                  <div className="admin-history-page-buttons">
                    <button
                      type="button"
                      className="admin-history-page-btn"
                      disabled={effectiveHistoryPage <= 1}
                      onClick={() =>
                        setHistoryPage((p) => Math.max(1, p - 1))
                      }
                    >
                      Previous
                    </button>
                    <span className="admin-history-page-indicator">
                      Page {effectiveHistoryPage}
                      {historyTotalPages > 0
                        ? ` of ${historyTotalPages}`
                        : ""}
                    </span>
                    <button
                      type="button"
                      className="admin-history-page-btn"
                      disabled={
                        historyTotalPages === 0 ||
                        effectiveHistoryPage >= historyTotalPages
                      }
                      onClick={() => setHistoryPage((p) => p + 1)}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {activeTab === TAB_EVENTS && (
        <div
          id="admin-panel-events"
          role="tabpanel"
          aria-labelledby="admin-tab-events"
          className="admin-dashboard-tab-panel"
        >
          {loading ? (
            <p className="admin-dashboard-events-loading">Loading events…</p>
          ) : (
            <>
              <div
                className="admin-events-source-tabs"
                role="tablist"
                aria-label="Filter events by source"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSource === SOURCE_SCHOOL}
                  className={`admin-events-source-tab${activeSource === SOURCE_SCHOOL ? " admin-events-source-tab--active" : ""}`}
                  onClick={() => setEventSource(SOURCE_SCHOOL)}
                >
                  School ({sourceCountsEventsPanel[SOURCE_SCHOOL]})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSource === SOURCE_ORGANIZATION}
                  className={`admin-events-source-tab${activeSource === SOURCE_ORGANIZATION ? " admin-events-source-tab--active" : ""}`}
                  onClick={() => setEventSource(SOURCE_ORGANIZATION)}
                >
                  Organization ({sourceCountsEventsPanel[SOURCE_ORGANIZATION]})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSource === SOURCE_COURSE}
                  className={`admin-events-source-tab${activeSource === SOURCE_COURSE ? " admin-events-source-tab--active" : ""}`}
                  onClick={() => setEventSource(SOURCE_COURSE)}
                >
                  Course ({sourceCountsEventsPanel[SOURCE_COURSE]})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSource === SOURCE_STUDENT}
                  className={`admin-events-source-tab${activeSource === SOURCE_STUDENT ? " admin-events-source-tab--active" : ""}`}
                  onClick={() => setEventSource(SOURCE_STUDENT)}
                >
                  Student ({sourceCountsEventsPanel[SOURCE_STUDENT]})
                </button>
              </div>
              <p className="admin-events-source-hint">
                Counts match the tables below: pending, upcoming approved, and cancelled. Past approved bookings are under History.
              </p>
              <section>
                <h2>Pending Events</h2>
                <EventsTable
                  events={pendingEvents}
                  defaultSortKey="date"
                  defaultSortDir="asc"
                  onSelectEvent={setSelectedEvent}
                  showCreator
                />
              </section>

              <section>
                <h2>Approved Events</h2>
                <EventsTable
                  events={approvedEvents}
                  defaultSortKey="date"
                  defaultSortDir="asc"
                  onSelectEvent={setSelectedEvent}
                  onDeleteEvent={handleDeleteEvent}
                  showCreator
                />
              </section>

              <section>
                <h2>Cancelled Events</h2>
                <EventsTable
                  events={cancelledEvents}
                  defaultSortKey="date"
                  defaultSortDir="desc"
                  onSelectEvent={setSelectedEvent}
                  onDeleteEvent={handleDeleteEvent}
                  showCreator
                />
              </section>
            </>
          )}
        </div>
      )}

      {selectedEvent && (
        <EventReviewModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          onUpdate={updatedEvent => {
            setEvents(events.map(e => e.id === updatedEvent.id ? updatedEvent : e))
            setSelectedEvent(null)
          }}
          onDelete={deletedId => {
            setEvents(events.filter(e => e.id !== deletedId))
            setSelectedEvent(null)
          }}
        />
      )}
    </div>
  )
}
