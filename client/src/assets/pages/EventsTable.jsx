import { useMemo, useState } from "react";
import "./EventsTable.css";

function getCreatorRoleRaw(event) {
  if (!event || typeof event !== "object") return null;
  return event.userRole ?? event.user_role ?? event.userrole ?? null;
}

function formatCreatorRole(role) {
  if (role == null || role === "") return "Unknown";
  if (role === "user") return "Student";
  const map = {
    student: "Student",
    organizer: "Organization",
    faculty: "Faculty",
    admin: "Admin",
    moderator: "Admin",
  };
  return map[role] || String(role);
}

/** @typedef {'title' | 'facility' | 'date' | 'creator' | 'status'} SortColumn */

/**
 * @param {unknown[]} events
 * @param {SortColumn} sortKey
 * @param {'asc' | 'desc'} sortDir
 */
export function sortEventsList(events, sortKey, sortDir) {
  const copy = [...events];
  const mult = sortDir === "asc" ? 1 : -1;
  copy.sort((a, b) => {
    let va;
    let vb;
    switch (sortKey) {
      case "title":
        va = String(a.title || "").toLowerCase();
        vb = String(b.title || "").toLowerCase();
        return va.localeCompare(vb) * mult;
      case "facility":
        va = String(a.facilityName || "").toLowerCase();
        vb = String(b.facilityName || "").toLowerCase();
        return va.localeCompare(vb) * mult;
      case "date": {
        const ta = new Date(a.startTime || a.date || 0).getTime();
        const tb = new Date(b.startTime || b.date || 0).getTime();
        if (ta < tb) return -1 * mult;
        if (ta > tb) return 1 * mult;
        return 0;
      }
      case "creator":
        va = String(a.userName || "").toLowerCase();
        vb = String(b.userName || "").toLowerCase();
        return va.localeCompare(vb) * mult;
      case "status":
        va = String(a.status || "").toLowerCase();
        vb = String(b.status || "").toLowerCase();
        return va.localeCompare(vb) * mult;
      default:
        return 0;
    }
  });
  return copy;
}

function SortHeader({ label, columnKey, activeKey, direction, onSort, disabled }) {
  const isActive = activeKey === columnKey;
  const ariaSort = isActive ? (direction === "asc" ? "ascending" : "descending") : "none";
  if (disabled) {
    return (
      <th scope="col" aria-sort={ariaSort}>
        {label}
      </th>
    );
  }
  return (
    <th scope="col" aria-sort={ariaSort}>
      <button
        type="button"
        className={`events-table-sort-btn${isActive ? " events-table-sort-btn--active" : ""}`}
        onClick={() => onSort(columnKey)}
      >
        <span className="events-table-sort-label">{label}</span>
        <span className="events-table-sort-indicator" aria-hidden="true">
          {isActive ? (direction === "asc" ? "▲" : "▼") : "⇅"}
        </span>
      </button>
    </th>
  );
}

/**
 * @param {object} props
 * @param {object[]} props.events
 * @param {{ page: number, pageSize: number }} [props.pagination] — sort full list, then slice (for history)
 * @param {SortColumn} [props.defaultSortKey]
 * @param {'asc' | 'desc'} [props.defaultSortDir]
 * @param {() => void} [props.onSortChange] — e.g. reset page to 1 when sort changes
 */
export function EventsTable({
  events,
  pagination,
  defaultSortKey = "date",
  defaultSortDir = "asc",
  onSortChange,
  onSelectEvent,
  onDeleteEvent,
  showCreator,
}) {
  const showActions = !!onSelectEvent || !!onDeleteEvent;
  const [sortKey, setSortKey] = useState(/** @type {SortColumn} */ (defaultSortKey));
  const [sortDir, setSortDir] = useState(/** @type {'asc' | 'desc'} */ (defaultSortDir));

  function handleSort(columnKey) {
    if (columnKey === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(columnKey);
      setSortDir("asc");
    }
    onSortChange?.();
  }

  const sorted = useMemo(
    () => sortEventsList(events, sortKey, sortDir),
    [events, sortKey, sortDir]
  );

  const displayRows = useMemo(() => {
    if (!pagination) return sorted;
    const { page, pageSize } = pagination;
    const start = (page - 1) * pageSize;
    return sorted.slice(start, start + pageSize);
  }, [sorted, pagination]);

  const columnCount = 4 + (showCreator ? 1 : 0) + (showActions ? 1 : 0);

  return (
    <div className="events-table-wrap">
      <table className="events-table">
        <thead>
          <tr>
            <SortHeader
              label="Title"
              columnKey="title"
              activeKey={sortKey}
              direction={sortDir}
              onSort={handleSort}
            />
            <SortHeader
              label="Facility"
              columnKey="facility"
              activeKey={sortKey}
              direction={sortDir}
              onSort={handleSort}
            />
            <SortHeader
              label="Date"
              columnKey="date"
              activeKey={sortKey}
              direction={sortDir}
              onSort={handleSort}
            />
            {showCreator && (
              <SortHeader
                label="Creator"
                columnKey="creator"
                activeKey={sortKey}
                direction={sortDir}
                onSort={handleSort}
              />
            )}
            <SortHeader
              label="Status"
              columnKey="status"
              activeKey={sortKey}
              direction={sortDir}
              onSort={handleSort}
            />
            {showActions && (
              <th scope="col" className="events-table-actions-col">
                Actions
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {displayRows.length === 0 ? (
            <tr>
              <td colSpan={columnCount} className="events-table-empty">
                No events in this list.
              </td>
            </tr>
          ) : (
            displayRows.map((event) => (
              <tr key={event.id}>
                <td>{event.title}</td>
                <td>{event.facilityName}</td>
                <td>{event.date}</td>
                {showCreator && (
                  <td>
                    <span className="events-table-creator-name">{event.userName || "—"}</span>
                    <span className="events-table-creator-role">
                      {" "}
                      ({formatCreatorRole(getCreatorRoleRaw(event))})
                    </span>
                  </td>
                )}
                <td>
                  <span className={`status-badge ${event.status}`}>{event.status}</span>
                </td>
                {showActions && (
                  <td>
                    {event.status === "pending" && onSelectEvent && (
                      <button type="button" onClick={() => onSelectEvent(event)}>
                        Review
                      </button>
                    )}
                    {event.status !== "pending" && (
                      <>
                        {onSelectEvent && (
                          <button type="button" onClick={() => onSelectEvent(event)}>
                            Edit
                          </button>
                        )}
                        {onDeleteEvent && (
                          <button type="button" className="cancel" onClick={() => onDeleteEvent(event)}>
                            Delete
                          </button>
                        )}
                      </>
                    )}
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
