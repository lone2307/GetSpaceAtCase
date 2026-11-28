import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import Modal from "../../components/ui/Modal";
import { Button, Card } from "../../components/ui";
import { apiUrl } from "../../api";

export function BookTimeSlotModal({ facility, dbFacilityId, onClose }) {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [date, setDate] = useState(() => {
    const today = new Date();
    return today.toISOString().slice(0, 10); // YYYY-MM-DD
  });
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedIndices, setSelectedIndices] = useState([]);

  useEffect(() => {
    if (!dbFacilityId || !date) return;
    setLoading(true);
    setError("");
    setSelectedIndices([]);

    fetch(apiUrl(`/api/slots?facilityId=${dbFacilityId}&date=${date}&slotMinutes=60`), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(res)))
      .then((data) => {
        setSlots(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch(async (res) => {
        try {
          const body = await res.json();
          setError(body.error || "Failed to load available time slots.");
        } catch {
          setError("Failed to load available time slots.");
        }
        setSlots([]);
        setLoading(false);
      });
  }, [dbFacilityId, date, token]);

  function formatTimeRange(startIso, endIso) {
    const start = new Date(startIso);
    const end = new Date(endIso);
    const dateStr = start.toLocaleDateString();
    const startStr = start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const endStr = end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return { dateStr, startStr, endStr };
  }

  function formatDurationMinutes(startIso, endIso) {
    const start = new Date(startIso);
    const end = new Date(endIso);
    const diffMins = Math.max(0, Math.round((end - start) / 60000));
    if (diffMins >= 60) {
      const h = Math.floor(diffMins / 60);
      const m = diffMins % 60;
      return m ? `${h}h ${m}m` : `${h}h`;
    }
    return `${diffMins}m`;
  }

  /** Indices must be a single contiguous block (e.g. 2,3,4) so the range matches selected slots only. */
  function isContiguousBlock(indices) {
    if (indices.length <= 1) return true;
    const sorted = [...indices].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] !== sorted[i - 1] + 1) return false;
    }
    return true;
  }

  function toggleSlot(index) {
    setSelectedIndices((prev) => {
      if (prev.includes(index)) {
        const next = prev.filter((i) => i !== index);
        return isContiguousBlock(next) ? next : [];
      }
      const next = [...prev, index].sort((a, b) => a - b);
      if (!isContiguousBlock(next)) {
        return [index];
      }
      return next;
    });
  }

  function isSelected(index) {
    return selectedIndices.includes(index);
  }

  function getCombinedSelection() {
    if (!selectedIndices.length || !slots.length) return null;
    const sorted = [...selectedIndices].sort((a, b) => a - b);
    if (!isContiguousBlock(sorted)) return null;
    const startSlot = slots[sorted[0]];
    const endSlot = slots[sorted[sorted.length - 1]];
    return { start: startSlot.start, end: endSlot.end };
  }

  function hasBusyInSelection() {
    if (!selectedIndices.length) return false;
    return selectedIndices.some((i) => slots[i]?.approvedCount > 0);
  }

  function handleContinue() {
    const range = getCombinedSelection();
    if (!range) return;
    const params = new URLSearchParams();
    params.set("facilityId", String(dbFacilityId));
    params.set("start", range.start);
    params.set("end", range.end);
    navigate(`/event-request?${params.toString()}`);
    if (onClose) onClose();
  }

  const selection = getCombinedSelection();
  const selectionDuration =
    selection && formatDurationMinutes(selection.start, selection.end);

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={`Book Time at ${facility.name}`}
      size="medium"
    >
      <div className="booking-modal">
        <div className="booking-modal-controls">
          <label className="booking-date-label">
            Select date
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
        </div>

        {loading && (
          <div className="booking-loading">
            <span className="timeline-spinner" />
            <span>Loading available time slots…</span>
          </div>
        )}

        {!loading && error && (
          <div className="booking-error">
            <p>{error}</p>
          </div>
        )}

        {!loading && !error && slots.length === 0 && (
          <div className="booking-empty">
            <p>No available time slots for this date.</p>
          </div>
        )}

        {!loading && !error && slots.length > 0 && (
          <>
            <div className="booking-slots-grid">
              {slots.map((slot, idx) => {
                const { startStr, endStr } = formatTimeRange(slot.start, slot.end);
                const duration = formatDurationMinutes(slot.start, slot.end);
                const selected = isSelected(idx);
                const busy = slot.approvedCount > 0;
                const cardClass = [
                  "booking-slot-card",
                  selected ? "booking-slot-selected" : "",
                  busy ? "booking-slot-busy" : "booking-slot-empty",
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <Card
                    key={`${slot.start}-${slot.end}-${idx}`}
                    variant="outlined"
                    padding="medium"
                    className={cardClass}
                    hoverable
                    onClick={() => toggleSlot(idx)}
                  >
                    <div className="booking-slot-time">
                      <span className="booking-slot-range">
                        {startStr} – {endStr}
                      </span>
                    </div>
                    <div className="booking-slot-footer">
                      <span className="booking-slot-duration">{duration}</span>
                      {busy && (
                        <span className="booking-slot-badge">
                          {slot.approvedCount} event
                          {slot.approvedCount > 1 ? "s" : ""} booked
                        </span>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>

            <div className="booking-selection-summary">
              {selection ? (
                <>
                  <div className="booking-selection-text">
                    <span className="booking-selection-label">Selected range:</span>
                    <span className="booking-selection-value">
                      {formatTimeRange(selection.start, selection.end).startStr} –{" "}
                      {formatTimeRange(selection.start, selection.end).endStr}{" "}
                      ({selectionDuration})
                    </span>
                  </div>
                  {hasBusyInSelection() && (
                    <p className="booking-selection-warning">
                      There is already at least one approved event in this time range. You
                      can still submit a request and an admin will decide whether to
                      approve it.
                    </p>
                  )}
                </>
              ) : (
                <p className="booking-selection-hint">
                  Select one or more adjacent slots to choose a time range.
                </p>
              )}

              <div className="booking-selection-actions">
                <Button variant="ghost" onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={handleContinue}
                  disabled={!selection}
                >
                  Continue with this time
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

