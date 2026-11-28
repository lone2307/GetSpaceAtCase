// Facility detail page
// shows all the info about one specific facility
import { useParams, useNavigate, Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker } from 'react-leaflet';
import { useEffect, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './FacilityDetail.css';
import { getFacilityById } from '../data/facilities';
import { Button, Card } from '../../components/ui';
import { useSocket } from '../../contexts/SocketContext';
import { BookTimeSlotModal } from './BookTimeSlotModal';
import { useFacilityOpenNow } from '../../utils/facilityHours';
import { apiUrl } from '../../api';


function authHeaders() {
  const token = localStorage.getItem("authToken");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// mapping from frontend facility IDs to database IDs (8 facilities)
const facilityIdToDbId = {
  'veale-courts': 1,
  'veale-cardio': 2,
  'veale-weight-room': 3,
  'disanto': 4,
  'wyant': 5,
  'horsburgh': 6,
  'van-horn': 7,
  'veale-natatorium': 8,
};

const BUSY_REPORT_COOLDOWN_MS = 15 * 60 * 1000;
const BUSY_REPORT_LS_PREFIX = 'gsac.busyReport.';

function busyReportStorageKey(dbId) {
  return `${BUSY_REPORT_LS_PREFIX}${dbId}`;
}

/** Remaining ms before this browser can submit again for this facility (0 = ok). */
function getBusyCooldownRemainingMs(dbId) {
  if (!dbId) return 0;
  try {
    const raw = localStorage.getItem(busyReportStorageKey(dbId));
    if (!raw) return 0;
    const t = Number(raw);
    if (Number.isNaN(t)) return 0;
    const left = t + BUSY_REPORT_COOLDOWN_MS - Date.now();
    return left > 0 ? left : 0;
  } catch {
    return 0;
  }
}

function formatBusyCooldown(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m <= 0) return `${s}s`;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

// create the marker icon for the mini map
const markerIcon = new L.Icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

// helper: "HH:MM" string -> minutes since midnight
function timeToMins(str) {
  const [h, m] = str.split(':').map(Number);
  return h * 60 + m;
}

function minsToLabel(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const display = h % 12 === 0 ? 12 : h % 12;
  return `${display}:${String(m).padStart(2, '0')} ${ampm}`;
}

function DayTimeline({ schedule, scheduleLoading, events, eventsLoading }) {
  const loading = scheduleLoading || eventsLoading;

  if (loading) {
    return (
      <div className="timeline-loading">
        <div className="timeline-spinner" />
        <span>Loading schedule…</span>
      </div>
    );
  }

  if (!schedule) {
    return (
      <div className="timeline-empty">
        <span>No schedule data available for today.</span>
      </div>
    );
  }

  const openMins  = timeToMins(schedule.open);
  const closeMins = timeToMins(schedule.close);
  const totalMins = closeMins - openMins;

  // filter to today's events only
  const today = new Date().toDateString();
  const todayEvents = events
    .filter(e => new Date(e.start_time).toDateString() === today)
    .map(e => ({
      id: e.id,
      title: e.title,
      description: e.description,
      eventType: e.eventType || e.event_type || 'user',
      start: timeToMins(
        new Date(e.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
      ),
      end: timeToMins(
        new Date(e.end_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
      ),
    }))
    .filter(e => e.end > openMins && e.start < closeMins)
    .sort((a, b) => a.start - b.start);

  // build blocks: free gaps + events
  const blocks = [];
  let cursor = openMins;
  for (const evt of todayEvents) {
    const evtStart = Math.max(evt.start, openMins);
    const evtEnd   = Math.min(evt.end, closeMins);
    if (evtStart > cursor) {
      blocks.push({ type: 'free', start: cursor, end: evtStart });
    }
    blocks.push({ type: 'event', start: evtStart, end: evtEnd, event: evt });
    cursor = evtEnd;
  }
  if (cursor < closeMins) {
    blocks.push({ type: 'free', start: cursor, end: closeMins });
  }

  // current time indicator
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const nowInRange = nowMins >= openMins && nowMins < closeMins;
  const nowPct = nowInRange ? ((nowMins - openMins) / totalMins) * 100 : null;

  function formatDuration(mins) {
    if (mins >= 60) {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return m > 0 ? `${h}h ${m}m` : `${h}h`;
    }
    return `${mins}m`;
  }

  return (
    <div className="day-timeline">
      <div className="timeline-range-row">
        <span className="timeline-open-label">Opens {minsToLabel(openMins)}</span>
        <span className="timeline-close-label">Closes {minsToLabel(closeMins)}</span>
      </div>

      {nowPct !== null && (
        <div className="timeline-now-bar-track">
          <div className="timeline-now-bar-fill" style={{ width: `${nowPct}%` }} />
          <div className="timeline-now-pip" style={{ left: `${nowPct}%` }}>
            <span className="timeline-now-label">Now</span>
          </div>
        </div>
      )}

      <div className="timeline-blocks">
        {blocks.map((block, i) => {
          const durMins = block.end - block.start;
          const isPast    = nowMins > block.end;
          const isCurrent = nowMins >= block.start && nowMins < block.end;

          if (block.type === 'free') {
            return (
              <div
                key={i}
                className={`timeline-block timeline-block-free${isPast ? ' is-past' : ''}${isCurrent ? ' is-current' : ''}`}
              >
                <div>
                  <div className="timeline-block-time">
                    {minsToLabel(block.start)} – {minsToLabel(block.end)}
                  </div>
                  <div className="timeline-block-label">Available</div>
                </div>
                <div className="timeline-block-duration">{formatDuration(durMins)}</div>
              </div>
            );
          }

          return (
            <div
              key={i}
              className={`timeline-block timeline-block-event${isPast ? ' is-past' : ''}${isCurrent ? ' is-current' : ''} ${block.event.eventType === 'official' ? 'is-official' : 'is-user'}`}
            >
              <div className={`timeline-event-accent-bar ${block.event.eventType === 'official' ? 'accent-official' : 'accent-user'}`} />
              <div className="timeline-block-inner">
                <div className="timeline-block-time">
                  {minsToLabel(block.start)} – {minsToLabel(block.end)}
                </div>
                <div className="timeline-block-label">{block.event.title}</div>
                {block.event.description && (
                  <div className="timeline-block-desc">{block.event.description}</div>
                )}
                <div className="timeline-block-duration">{formatDuration(durMins)}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FacilityDetail() {
  // get the facility id from the URL
  const params = useParams();
  const id = params.id;
  const navigate = useNavigate();
  const { socket } = useSocket();
  const [showBooking, setShowBooking] = useState(false);

  // look up the facility by id (hooks must run before any return)
  const facility = getFacilityById(id);
  const isOpenNow = useFacilityOpenNow(facility);
  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [schedule, setSchedule] = useState(null);
  const [scheduleLoading, setScheduleLoading] = useState(true);

  // crowd reports: 1–5 scale, server aggregates last 1 hour only
  const [busyAverage, setBusyAverage] = useState(null);
  const [busyReportCount, setBusyReportCount] = useState(0);
  const [busyLatestReportedAt, setBusyLatestReportedAt] = useState(null);
  const [busyLevelDraft, setBusyLevelDraft] = useState(3);
  const [busyStatusLoading, setBusyStatusLoading] = useState(true);
  const [busyStatusSubmitting, setBusyStatusSubmitting] = useState(false);
  const [busyCooldownTick, setBusyCooldownTick] = useState(0);

  // attendance state
  const [attendingEvents, setAttendingEvents] = useState(new Set());
  const [attendeeCounts, setAttendeeCounts] = useState({});
  const [attendingLoading, setAttendingLoading] = useState(new Set());

  const busyDbId = facility ? facilityIdToDbId[facility.id] : undefined;
  const busyCooldownRemainingMs = busyDbId
    ? getBusyCooldownRemainingMs(busyDbId)
    : 0;
  void busyCooldownTick;

  useEffect(() => {
    if (!busyDbId) return undefined;
    const id = setInterval(() => {
      setBusyCooldownTick((n) => n + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [busyDbId]);

  // Fetch events at the facility
  useEffect(() => {
    const f = getFacilityById(id);
    const dbId = f ? facilityIdToDbId[f.id] : undefined;
    if (!f || !dbId) {
      setEvents([]);
      setEventsLoading(false);
      return;
    }

    setEventsLoading(true);
    fetch(apiUrl(`/routes/getEvents?facilityId=${dbId}`), {
      credentials: "include",
      headers: authHeaders(),
    })
      .then(res => {
        if (!res.ok) throw new Error("Failed to fetch events");
        return res.json();
      })
      .then(data => {
        if (Array.isArray(data)) {
          setEvents(data);

          // Build attendee counts and attending set from event data
          const counts = {};
          data.forEach(e => { counts[e.id] = e.attendeeCount ?? 0; });
          setAttendeeCounts(counts);

          const attending = new Set(data.filter(e => e.isAttending).map(e => e.id));
          setAttendingEvents(attending);
        } else {
          setEvents([]);
        }
      })
      .catch(() => {
        setEvents([]);
      })
      .finally(() => {
        setEventsLoading(false);
      });
  }, [id]);

  // Facility Schedule
  useEffect(() => {
    const f = getFacilityById(id);
    const dbId = f ? facilityIdToDbId[f.id] : undefined;
    if (!f || !dbId) {
      setSchedule(null);
      setScheduleLoading(false);
      return;
    }

    setScheduleLoading(true);
    fetch(apiUrl(`/api/getSchedule?facilityId=${dbId}`), { credentials: 'include' })
      .then(res => {
        if (!res.ok) throw new Error('Failed to fetch schedule');
        return res.json();
      })
      .then(data => setSchedule(data || null))
      .catch(() => { setSchedule(null); })
      .finally(() => setScheduleLoading(false));
  }, [id]);

  // Fetch current busy status for this facility
  useEffect(() => {
    const f = getFacilityById(id);
    const dbId = f ? facilityIdToDbId[f.id] : undefined;
    if (!f || !dbId) {
      setBusyAverage(null);
      setBusyReportCount(0);
      setBusyLatestReportedAt(null);
      setBusyStatusLoading(false);
      return;
    }

    setBusyStatusLoading(true);
    fetch(apiUrl(`/api/busy-status/${dbId}`), {
      credentials: 'include',
      headers: authHeaders(),
    })
      .then(res => {
        if (!res.ok) throw new Error('Failed to fetch busy status');
        return res.json();
      })
      .then(data => {
        setBusyAverage(
          typeof data.averageLevel === 'number' ? data.averageLevel : null
        );
        setBusyReportCount(Number(data.reportCount) || 0);
        setBusyLatestReportedAt(data.latestReportedAt ?? null);
      })
      .catch(() => {})
      .finally(() => setBusyStatusLoading(false));
  }, [id]);

  // Join the facility room so we get live updates for this page
  useEffect(() => {
    const f = getFacilityById(id);
    const dbId = f ? facilityIdToDbId[f.id] : undefined;
    if (!socket || !dbId) return;

    socket.emit("facility:join", dbId);
    return () => socket.emit("facility:leave", dbId);
  }, [socket, id]);

  // Re-fetch events + schedule when something changes at this facility
  useEffect(() => {
    const f = getFacilityById(id);
    const dbId = f ? facilityIdToDbId[f.id] : undefined;
    if (!socket || !dbId) return;

    function handleEventsUpdated(data) {
      if (data.facilityId !== dbId) return;

      fetch(apiUrl(`/routes/getEvents?facilityId=${dbId}`), { credentials: "include" })
        .then((res) => (res.ok ? res.json() : []))
        .then((data) => {
          if (Array.isArray(data)) {
            setEvents(data);
            const counts = {};
            data.forEach(e => { counts[e.id] = e.attendeeCount ?? 0; });
            setAttendeeCounts(counts);
            const attending = new Set(data.filter(e => e.isAttending).map(e => e.id));
            setAttendingEvents(attending);
          }
        })
        .catch(() => {});

      fetch(apiUrl(`/api/getSchedule?facilityId=${dbId}`), { credentials: "include" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => setSchedule(data || null))
        .catch(() => {});
    }

    socket.on("facility:eventsUpdated", handleEventsUpdated);
    return () => socket.off("facility:eventsUpdated", handleEventsUpdated);
  }, [socket, id]);

  function handleBusyLevelSubmit() {
    if (!facility) return;
    const dbId = facilityIdToDbId[facility.id];
    if (!dbId) return;
    if (getBusyCooldownRemainingMs(dbId) > 0) return;

    setBusyStatusSubmitting(true);
    fetch(apiUrl(`/api/busy-status/${dbId}`), {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
      body: JSON.stringify({ level: busyLevelDraft }),
    })
      .then(res => {
        if (!res.ok) throw new Error('Failed to post busy status');
        return res.json();
      })
      .then(data => {
        try {
          localStorage.setItem(busyReportStorageKey(dbId), String(Date.now()));
        } catch {
          /* ignore quota / private mode */
        }
        setBusyCooldownTick((n) => n + 1);
        setBusyAverage(
          typeof data.averageLevel === 'number' ? data.averageLevel : null
        );
        setBusyReportCount(Number(data.reportCount) || 0);
        setBusyLatestReportedAt(data.latestReportedAt ?? data.reportedAt ?? null);
      })
      .catch(err => { console.error('Error posting busy status:', err); })
      .finally(() => setBusyStatusSubmitting(false));
  }

  // toggle RSVP attendance for an event
  async function handleToggleAttend(eventId) {
    const isAttending = attendingEvents.has(eventId);

    // optimistic update
    setAttendingEvents(prev => {
      const next = new Set(prev);
      isAttending ? next.delete(eventId) : next.add(eventId);
      return next;
    });
    setAttendeeCounts(prev => ({
      ...prev,
      [eventId]: Math.max(0, (prev[eventId] ?? 0) + (isAttending ? -1 : 1)),
    }));
    setAttendingLoading(prev => new Set(prev).add(eventId));

    try {
      const res = await fetch(apiUrl(`/api/events/${eventId}/attend`), {
        method: isAttending ? 'DELETE' : 'POST',
        credentials: 'include',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('authToken')}` },
      });
      if (!res.ok) throw new Error('Failed');
      const data = await res.json();
      // sync with server's real count
      setAttendeeCounts(prev => ({ ...prev, [eventId]: data.attendeeCount }));
    } catch {
      // revert optimistic update on failure
      setAttendingEvents(prev => {
        const next = new Set(prev);
        isAttending ? next.add(eventId) : next.delete(eventId);
        return next;
      });
      setAttendeeCounts(prev => ({
        ...prev,
        [eventId]: Math.max(0, (prev[eventId] ?? 0) + (isAttending ? 1 : -1)),
      }));
    } finally {
      setAttendingLoading(prev => {
        const next = new Set(prev);
        next.delete(eventId);
        return next;
      });
    }
  }

  function getBusyReportedAgo() {
    if (!busyLatestReportedAt) return null;
    const diffMins = Math.floor(
      (Date.now() - new Date(busyLatestReportedAt).getTime()) / 60000
    );
    if (diffMins < 1) return 'just now';
    if (diffMins === 1) return '1 minute ago';
    if (diffMins < 60) return `${diffMins} minutes ago`;
    return 'over an hour ago';
  }

  function busyAverageSummary() {
    if (busyAverage == null) return null;
    if (busyAverage < 2) return 'Mostly quiet';
    if (busyAverage < 3.5) return 'Moderate';
    if (busyAverage < 4.5) return 'Fairly busy';
    return 'Very busy';
  }

  // get the right badge color for the category
  function getCategoryBadgeClass() {
    const category = facility.category;
    let className = 'detail-badge ';
    
    if (category === 'courts') {
      className = className + 'badge-orange';
    } else if (category === 'fitness') {
      className = className + 'badge-blue';
    } else if (category === 'outdoor') {
      className = className + 'badge-green';
    } else {
      className = className + 'badge-gray';
    }
    
    return className;
  }

  // get status badge class (from schedule vs current time)
  function getStatusBadgeClass() {
    let className = 'detail-badge ';
    if (isOpenNow === true) {
      className = className + 'badge-success';
    } else {
      className = className + 'badge-danger';
    }
    return className;
  }

  // go to full map view
  function goToMap() {
    navigate('/');
  }

  function handleBookTimeSlot() {
    setShowBooking(true);
  }

  function handleCreateEvent() {
    const dbId = facilityIdToDbId[facility.id] || '';
    navigate('/event-request?facilityId=' + dbId);
  }

  // render amenities list
  function renderAmenities() {
    const amenitiesList = [];
    for (let i = 0; i < facility.amenities.length; i++) {
      const amenity = facility.amenities[i];
      amenitiesList.push(
        <div key={i} className="amenity-item">
          <span>✓ {amenity}</span>
        </div>
      );
    }
    return amenitiesList;
  }

  // render tags list
  function renderTags() {
    const tagsList = [];
    for (let i = 0; i < facility.tags.length; i++) {
      const tag = facility.tags[i];
      tagsList.push(
        <span key={i} className="tag">{tag}</span>
      );
    }
    return tagsList;
  }

  // check if we should show tags section
  function shouldShowTags() {
    if (facility.tags === null) return false;
    if (facility.tags.length === 0) return false;
    return true;
  }

  if (!facility) {
    return (
      <div className="facility-not-found">
        <div className="not-found-content">
          <h2>Facility Not Found</h2>
          <p>Sorry, we couldn&apos;t find that facility.</p>
          <Button variant="primary" onClick={() => navigate('/')}>
            Back to Map
          </Button>
        </div>
      </div>
    );
  }

  // Upcoming list: not ended yet (Today's Schedule still uses full `events` for the timeline)
  const nowMs = Date.now();
  const upcomingEvents = events.filter((e) => {
    const endMs = new Date(e.end_time).getTime();
    return !Number.isNaN(endMs) && endMs > nowMs;
  });

  return (
    <div className="facility-detail-page">
      
      {/* navigation */}
      <nav className="breadcrumb">
        <Link to="/">Map</Link>
        <span> &gt; </span>
        <Link to="/facilities">Facilities</Link>
        <span> &gt; </span>
        <span>{facility.name}</span>
      </nav>

      <div className="facility-detail-layout">
        
        {/* main content */}
        <div className="facility-main">
          
          {/* header section */}
          <header className="facility-header">
            <div className="facility-header-content">
              <div className="facility-badges-row">
                <span className={getCategoryBadgeClass()}>
                  {facility.category}
                </span>
                <span className={getStatusBadgeClass()}>
                  {isOpenNow ? 'Open Now' : 'Closed'}
                </span>
              </div>
              <h1>{facility.name}</h1>
              <p className="facility-tagline">{facility.description}</p>
            </div>
          </header>

          {/* about section */}
          <section className="facility-section">
            <h2>About This Facility</h2>
            <p className="facility-full-description">{facility.fullDescription}</p>
          </section>

          {/* amenities section */}
          <section className="facility-section">
            <h2>Amenities & Equipment</h2>
            <div className="amenities-grid">
              {renderAmenities()}
            </div>
          </section>

          {/* schedule section */}
          <section className="facility-section">
            <h2>Today's Schedule</h2>
            <DayTimeline
              schedule={schedule}
              scheduleLoading={scheduleLoading}
              events={events}
              eventsLoading={eventsLoading}
            />
          </section>

          {/* events section */}
          <section className="facility-section">
            <h2>Upcoming Events</h2>

            {eventsLoading ? (
              <Card variant="flat" padding="large">
                <div className="placeholder-content">
                  <p>Loading events...</p>
                </div>
              </Card>
            ) : upcomingEvents.length === 0 ? (
              <Card variant="flat" padding="large">
                <div className="placeholder-content">
                  <h3>No Upcoming Events</h3>
                  <p>
                    {events.length > 0
                      ? "There are no future bookings right now. Today's Schedule above shows today's timeline, including events that have already ended."
                      : "Be the first to create one at this facility."}
                  </p>
                </div>
              </Card>
            ) : (
              <div className="events-list">
                {upcomingEvents.map(event => {
                  const isAttending = attendingEvents.has(event.id);
                  const count = attendeeCounts[event.id] ?? 0;
                  const isLoading = attendingLoading.has(event.id);

                  return (
                    <Card
                      key={event.id}
                      variant="elevated"
                      padding="medium"
                      className="event-card"
                    >
                      <div className="event-card-header">
                        <h3 className="event-title">{event.title}</h3>
                        <span className="event-date">
                          {new Date(event.start_time).toLocaleDateString()}
                        </span>
                      </div>

                      <p className="event-description">{event.description}</p>

                      <div className="event-footer">
                        <span className="event-time">
                          {new Date(event.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          {" - "}
                          {new Date(event.end_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>

                        <div className="event-attend-row">
                          <span className="event-attendee-count">
                            {count} {count === 1 ? 'attending' : 'attending'}
                          </span>
                          <Button
                            variant={isAttending ? 'primary' : 'outline'}
                            size="small"
                            onClick={() => handleToggleAttend(event.id)}
                            disabled={isLoading}
                            className={`attend-btn${isAttending ? ' attend-btn-active' : ''}`}
                          >
                            {isLoading ? '...' : isAttending ? '✓ Attending' : 'Attend'}
                          </Button>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* sidebar */}
        <aside className="facility-sidebar">
          
          {/* mini map */}
          <Card variant="elevated" padding="none" className="mini-map-card">
            <div className="mini-map-container">
              <MapContainer
                center={facility.position}
                zoom={17}
                style={{ width: '100%', height: '200px', zIndex: '1' }}
                zoomControl={false}
                dragging={false}
                scrollWheelZoom={false}
                doubleClickZoom={false}
              >
                <TileLayer
                  attribution='&copy; OpenStreetMap'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <Marker position={facility.position} icon={markerIcon} />
              </MapContainer>
            </div>
            <div className="mini-map-footer">
              <Button variant="ghost" size="small" fullWidth onClick={goToMap}>
                View on Full Map
              </Button>
            </div>
          </Card>

          {/* hours of operation */}
          <Card variant="outlined" padding="medium">
            <h3 className="sidebar-card-title">Hours of Operation</h3>
            <div className="hours-table">
              <div className="hours-row">
                <span className="hours-day">Monday - Friday</span>
                <span className="hours-time">{facility.hours.weekday}</span>
              </div>
              <div className="hours-row">
                <span className="hours-day">Saturday - Sunday</span>
                <span className="hours-time">{facility.hours.weekend}</span>
              </div>
            </div>
          </Card>

          {/* capacity info */}
          <Card variant="outlined" padding="medium">
            <h3 className="sidebar-card-title">Capacity</h3>
            <div className="capacity-display">
              <span className="capacity-number">{facility.capacity}</span>
            </div>
          </Card>

          {/* crowd level — community reports from the last hour */}
          <Card variant="outlined" padding="medium">
            <h3 className="sidebar-card-title">How busy is it?</h3>

            <div className="busy-average-block">
              {busyStatusLoading ? (
                <p className="busy-average-line busy-average-loading">Loading crowd data…</p>
              ) : busyAverage != null ? (
                <>
                  <p className="busy-average-value">
                    <span className="busy-average-number">{busyAverage}</span>
                    <span className="busy-average-outof">/ 5</span>
                    <span className="busy-average-label"> {busyAverageSummary()}</span>
                  </p>
                  <p className="busy-average-meta">
                    Community average · last hour · {busyReportCount}{' '}
                    {busyReportCount === 1 ? 'report' : 'reports'}
                  </p>
                </>
              ) : (
                <p className="busy-average-line">No reports in the last hour.</p>
              )}
            </div>

            <div className="busy-slider-wrap">
              <label className="busy-slider-heading" htmlFor="facility-busy-slider">
                Rate how busy it is (5 = most busy)
              </label>
              <input
                id="facility-busy-slider"
                type="range"
                className="busy-slider"
                min={1}
                max={5}
                step={1}
                value={busyLevelDraft}
                onChange={(e) => setBusyLevelDraft(Number(e.target.value))}
                disabled={
                  busyStatusSubmitting ||
                  busyStatusLoading ||
                  busyCooldownRemainingMs > 0
                }
              />
              <div className="busy-slider-scale" aria-hidden>
                <span>1 Quiet</span>
                <span className="busy-slider-current">{busyLevelDraft}</span>
                <span>5 Packed</span>
              </div>
              {busyCooldownRemainingMs > 0 ? (
                <p className="busy-cooldown-notice" role="status">
                  Next report available in {formatBusyCooldown(busyCooldownRemainingMs)}{' '}
                  (one report per 15 minutes on this device).
                </p>
              ) : null}
              <button
                type="button"
                className="busy-submit-btn"
                onClick={handleBusyLevelSubmit}
                disabled={
                  busyStatusSubmitting ||
                  busyStatusLoading ||
                  busyCooldownRemainingMs > 0
                }
              >
                Submit report
              </button>
            </div>

            {getBusyReportedAgo() && !busyStatusLoading && busyReportCount > 0 && (
              <p className="busy-status-ago">
                Most recent report {getBusyReportedAgo()}
              </p>
            )}

            {busyStatusSubmitting && (
              <p className="busy-status-submitting">Saving…</p>
            )}
          </Card>

          {/* action buttons */}
          <Card variant="flat" padding="medium" className="quick-actions-card">
            <h3 className="sidebar-card-title">Quick Actions</h3>
            <div className="quick-actions">
              <Button variant="primary" fullWidth onClick={handleBookTimeSlot}>
                Book Time Slot
              </Button>
              <Button variant="outline" fullWidth onClick={handleCreateEvent}>
                Create Event
              </Button>
            </div>
          </Card>

          {/* tags */}
          {shouldShowTags() && (
            <Card variant="outlined" padding="medium">
              <h3 className="sidebar-card-title">Tags</h3>
              <div className="tags-list">
                {renderTags()}
              </div>
            </Card>
          )}
        </aside>
      </div>

      {showBooking && (
        <BookTimeSlotModal
          facility={facility}
          dbFacilityId={facilityIdToDbId[facility.id]}
          onClose={() => setShowBooking(false)}
        />
      )}
    </div>
  );
}

export default FacilityDetail;