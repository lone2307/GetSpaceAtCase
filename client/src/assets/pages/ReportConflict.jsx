import { useEffect, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { useNotifications } from "../../contexts/NotificationContext";
import { useSocket } from "../../contexts/SocketContext";
import { useSystemDialog } from "../../contexts/SystemDialogContext";
import { apiUrl, readJsonResponse } from "../../api";
import "./EventForm.css";

export default function ReportConflict() {
  const { token } = useAuth();
  const { refreshNotifications } = useNotifications();
  const { socket } = useSocket();
  const { showError, showSuccess } = useSystemDialog();
  const [facilities, setFacilities] = useState([]);
  const [liveAck, setLiveAck] = useState(null);
  const [summary, setSummary] = useState("");
  const [details, setDetails] = useState("");
  const [facilityId, setFacilityId] = useState("");
  const [eventId, setEventId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch(apiUrl("/api/facility"), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setFacilities(Array.isArray(data) ? data : []))
      .catch(() => setFacilities([]));
  }, [token]);

  useEffect(() => {
    if (!socket) return;
    function onSubmitted(payload) {
      if (payload && typeof payload.reportId === "number") {
        setLiveAck({ reportId: payload.reportId, summary: payload.summary || "" });
      }
    }
    socket.on("faculty:conflictSubmitted", onSubmitted);
    return () => socket.off("faculty:conflictSubmitted", onSubmitted);
  }, [socket]);

  async function handleSubmit(e) {
    e.preventDefault();
    const s = summary.trim();
    const d = details.trim();
    if (!s) {
      showError("Please enter a short summary of the Conflict.", "Summary required");
      return;
    }
    if (!d) {
      showError("Please describe the Conflict in detail.", "Details required");
      return;
    }
    if (s.length > 200) {
      showError("Summary must be 200 characters or fewer.", "Too long");
      return;
    }
    if (d.length > 5000) {
      showError("Details must be 5000 characters or fewer.", "Too long");
      return;
    }

    setSubmitting(true);
    setLiveAck(null);
    try {
      const res = await fetch(apiUrl("/api/faculty/conflict-reports"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          summary: s,
          details: d,
          facilityId:
            facilityId === "" ? null : Number(facilityId),
          eventId: eventId.trim() === "" ? null : Number(eventId.trim()),
        }),
      });
      const { data, errorText, isHtml } = await readJsonResponse(res);

      const serverMsg =
        data && typeof data === "object"
          ? data.message || data.error
          : null;

      const success =
        res.ok &&
        data &&
        typeof data === "object" &&
        typeof data.id === "number";

      if (!success) {
        let msg =
          (serverMsg && String(serverMsg)) ||
          (isHtml
            ? "The server did not return JSON (often the API is down or the URL is wrong). Start the server on port 3000 or set VITE_API_URL."
            : null) ||
          (errorText && !errorText.trimStart().startsWith("<")
            ? errorText
            : null);

        if (res.status === 403 || serverMsg === "Forbidden") {
          msg =
            "Only faculty accounts can submit this report. Ask an admin to set your role to faculty, then sign out and sign in again.";
        } else if (res.status === 401 || serverMsg === "Not logged in") {
          msg = "Your session expired. Please sign in again.";
        }

        if (!msg) {
          msg = `Could not submit report (${res.status} ${res.statusText || ""}).`.trim();
        }

        showError(msg, "Error");
        return;
      }
      showSuccess(
        "Administrators have been notified. Thank you for helping keep the schedule accurate.",
        "Report submitted"
      );
      void refreshNotifications();
      setSummary("");
      setDetails("");
      setFacilityId("");
      setEventId("");
    } catch {
      showError("Network error. Please try again.", "Error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="event-form" onSubmit={handleSubmit}>
      <h2>Report a Schedule Conflict</h2>
      <p style={{ marginTop: 0, marginBottom: 8, color: "#4b5563", fontSize: 14 }}>
        Use this form if a facility booking overlaps with academic use or another
        commitment. Facility and event are optional if you are not sure of the IDs.
      </p>

      {liveAck && (
        <p
          role="status"
          style={{
            marginBottom: 16,
            padding: "10px 12px",
            borderRadius: 8,
            background: "#ecfdf5",
            border: "1px solid #a7f3d0",
            color: "#065f46",
            fontSize: 14,
          }}
        >
          <strong>Recorded live.</strong> Report #{liveAck.reportId}
          {liveAck.summary ? ` — ${liveAck.summary}` : ""}
        </p>
      )}

      <label htmlFor="conflict-facility">Facility (optional)</label>
      <select
        id="conflict-facility"
        value={facilityId}
        onChange={(e) => setFacilityId(e.target.value)}
      >
        <option value="">— Not specified —</option>
        {facilities.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>

      <label htmlFor="conflict-event-id">Related event ID (optional)</label>
      <input
        id="conflict-event-id"
        type="number"
        min={1}
        placeholder="e.g. 42"
        value={eventId}
        onChange={(e) => setEventId(e.target.value)}
      />

      <label htmlFor="conflict-summary">Short summary *</label>
      <input
        id="conflict-summary"
        required
        maxLength={200}
        placeholder="One line describing the Conflict"
        value={summary}
        onChange={(e) => setSummary(e.target.value)}
      />

      <label htmlFor="conflict-details">Details *</label>
      <textarea
        id="conflict-details"
        required
        maxLength={5000}
        rows={6}
        placeholder="Times, who was affected, and any other context."
        value={details}
        onChange={(e) => setDetails(e.target.value)}
      />

      <button type="submit" disabled={submitting}>
        {submitting ? "Submitting…" : "Submit report"}
      </button>
    </form>
  );
}
