import { useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import Modal from "../../components/ui/Modal";
import { Button } from "../../components/ui";
import { apiUrl, readJsonResponse } from "../../api";
import "./EventReviewModal.css";

export function EventReviewModal({ event, onClose, onUpdate, onDelete }) {
  const { token } = useAuth();
  const [loading, setLoading] = useState(false);
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const approveEvent = async () => {
    try {
      setLoading(true);
      const res = await fetch(apiUrl(`/api/event/${event.id}/approve`), {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` }
      });
      const { ok, data } = await readJsonResponse(res);
      if (!ok) throw new Error((data && (data.error || data.message)) || "Failed to approve event");
      onUpdate(data);
    } finally {
      setLoading(false);
    }
  };

  const cancelEvent = async () => {
    if (!cancelReason.trim()) return;
    try {
      setLoading(true);
      const res = await fetch(apiUrl(`/api/event/${event.id}/cancel`), {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ cancelReason: cancelReason.trim() })
      });
      const { ok, data } = await readJsonResponse(res);
      if (!ok) throw new Error((data && (data.error || data.message)) || "Failed to cancel event");
      onUpdate(data);
    } finally {
      setLoading(false);
    }
  };

  const deleteEvent = async () => {
    try {
      setLoading(true);
      const res = await fetch(apiUrl(`/api/event/${event.id}`), {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok && onDelete) {
        onDelete(event.id);
      }
    } finally {
      setLoading(false);
    }
  };

  const markPending = async () => {
    try {
      setLoading(true);
      const res = await fetch(apiUrl(`/api/event/${event.id}/pending`), {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` }
      });
      const { ok, data } = await readJsonResponse(res);
      if (!ok) throw new Error((data && (data.error || data.message)) || "Failed to mark event pending");
      onUpdate(data);
    } finally {
      setLoading(false);
    }
  };

  function formatDate(dateStr) {
    if (!dateStr) return "N/A";
    const d = new Date(dateStr);
    return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  }

  function formatTime(dateStr) {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function getStatusClass() {
    if (event.status === "approved") return "review-status-approved";
    if (event.status === "cancelled") return "review-status-cancelled";
    return "review-status-pending";
  }

  return (
    <Modal isOpen={true} onClose={onClose} title="Review Event" size="medium">
      <div className="review-modal-content">
        <div className="review-header-row">
          <h3 className="review-event-title">{event.title}</h3>
          <span className={`review-status-badge ${getStatusClass()}`}>
            {event.status}
          </span>
        </div>

        <div className="review-detail-row">
          <span className="review-detail-label">Username</span>
          <span className="review-detail-value">{event.userName || "N/A"}</span>
        </div>

        <div className="review-detail-row">
          <span className="review-detail-label">Facility</span>
          <span className="review-detail-value">{event.facilityName || "N/A"}</span>
        </div>

        <div className="review-detail-row">
          <span className="review-detail-label">Date</span>
          <span className="review-detail-value">{formatDate(event.startTime || event.date)}</span>
        </div>

        <div className="review-detail-row">
          <span className="review-detail-label">Time</span>
          <span className="review-detail-value">
            {event.startTime && event.endTime
              ? `${formatTime(event.startTime)} – ${formatTime(event.endTime)}`
              : "N/A"}
          </span>
        </div>

        <div className="review-detail-row review-detail-description">
          <span className="review-detail-label">Description</span>
          <span className="review-detail-value">
            {event.description || "No description provided."}
          </span>
        </div>

        {event.status === "cancelled" && event.cancelReason && (
          <div className="review-cancel-reason-display">
            <span className="review-detail-label">Cancellation Reason</span>
            <p className="review-cancel-reason-text">{event.cancelReason}</p>
          </div>
        )}

        {showCancelForm && (
          <div className="review-cancel-form">
            <label className="review-cancel-form-label" htmlFor="cancel-reason">
              Why is this event being cancelled?
            </label>
            <textarea
              id="cancel-reason"
              className="review-cancel-textarea"
              placeholder="Enter the reason for cancellation…"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              rows={3}
            />
          </div>
        )}

        <div className="review-modal-actions">
          {event.status === "pending" && !showCancelForm && (
            <>
              <Button variant="success" onClick={approveEvent} disabled={loading}>
                {loading ? "Processing..." : "Approve"}
              </Button>
              <Button variant="danger" onClick={() => setShowCancelForm(true)} disabled={loading}>
                Cancel
              </Button>
            </>
          )}

          {event.status === "approved" && !showCancelForm && (
            <>
              <Button variant="outline" onClick={markPending} disabled={loading}>
                {loading ? "Processing..." : "Mark Pending"}
              </Button>
              <Button variant="danger" onClick={() => setShowCancelForm(true)} disabled={loading}>
                Cancel
              </Button>
            </>
          )}

          {event.status === "cancelled" && !showCancelForm && (
            <>
              <Button variant="outline" onClick={markPending} disabled={loading}>
                {loading ? "Processing..." : "Mark Pending"}
              </Button>
              <Button variant="success" onClick={approveEvent} disabled={loading}>
                {loading ? "Processing..." : "Approve"}
              </Button>
            </>
          )}

          {showCancelForm && (
            <>
              <Button
                variant="danger"
                onClick={cancelEvent}
                disabled={loading || !cancelReason.trim()}
              >
                {loading ? "Processing..." : "Confirm Cancel"}
              </Button>
              <Button variant="ghost" onClick={() => setShowCancelForm(false)} disabled={loading}>
                Back
              </Button>
            </>
          )}

          {!showCancelForm && (
            <>
              <Button variant="outline" onClick={deleteEvent} disabled={loading}>
                {loading ? "Processing..." : "Delete"}
              </Button>
              <Button variant="ghost" onClick={onClose}>
                Close
              </Button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
