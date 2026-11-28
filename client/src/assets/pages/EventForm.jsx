import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useNotifications } from "../../contexts/NotificationContext";
import { useSystemDialog } from "../../contexts/SystemDialogContext";
import { apiUrl } from "../../api";
import "./EventForm.css";

/** Local `datetime-local` value (YYYY-MM-DDTHH:mm) for min= constraints */
function toDateTimeLocalValue(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function EventForm() {
  const { token, role } = useAuth();
  const { refreshNotifications } = useNotifications();
  const { showWarning, showError, showSuccess, showConfirm } = useSystemDialog();
  const [searchParams] = useSearchParams();
  const [facilities, setFacilities] = useState([]);
  const preselectedFacilityId = searchParams.get("facilityId") || "";
  const preselectedStart = searchParams.get("start") || "";
  const preselectedEnd = searchParams.get("end") || "";
  const [formData, setFormData] = useState({
    title: "",
    facilityId: preselectedFacilityId,
    startTime: preselectedStart,
    endTime: preselectedEnd,
    description: ""
  });

  useEffect(() => {
    fetch(apiUrl("/api/facility"), {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
      .then(res => res.ok ? res.json() : [])
      .then(data => setFacilities(data))
      .catch(() => setFacilities([]));
  }, [token]);
  
  useEffect(() => {
    setFormData(prev => ({
      ...prev,
      facilityId: preselectedFacilityId || prev.facilityId,
      startTime: preselectedStart || prev.startTime,
      endTime: preselectedEnd || prev.endTime
    }));
  }, [preselectedFacilityId, preselectedStart, preselectedEnd]);

  function handleChange(e) {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  }

  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();

    const start = new Date(formData.startTime);
    const end = new Date(formData.endTime);
    const now = new Date();

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      showWarning("Please enter valid start and end times.", "Invalid date");
      return;
    }

    if (end <= start) {
      showWarning("End time must be after start time.", "Invalid time range");
      return;
    }

    if (role !== "admin" && start < now) {
      showWarning(
        "Start time cannot be in the past. Choose a date and time in the future.",
        "Invalid start time"
      );
      return;
    }

    if (!formData.facilityId) {
      showWarning("Please select a facility before creating an event.", "Missing facility");
      return;
    }

    setSubmitting(true);

    try {
      // Check availability for this date and facility to warn about conflicts
      const date = formData.startTime.slice(0, 10); // YYYY-MM-DD from datetime-local
      const availabilityRes = await fetch(
        apiUrl(`/api/availability?facilityId=${formData.facilityId}&date=${date}`),
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        }
      );

      if (availabilityRes.ok) {
        const slots = await availabilityRes.json();

        function inSlot(slot) {
          const slotStart = new Date(slot.start);
          const slotEnd = new Date(slot.end);
          return start >= slotStart && end <= slotEnd;
        }

        const fitsInSomeSlot = Array.isArray(slots) && slots.some(inSlot);

        if (!fitsInSomeSlot) {
          const proceed = await showConfirm({
            title: "Time Conflict Warning",
            message:
              "There is already another approved event in this time range for this facility. " +
              "You can still submit your request and an admin will review it. Do you want to continue?",
          });
          if (!proceed) {
            setSubmitting(false);
            return;
          }
        }
      }

      const res = await fetch(apiUrl("/api/event"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(formData)
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to submit event");
      }

      await res.json();
      refreshNotifications();
      if (role === "admin") {
        showSuccess("Event successfully created.");
      } else {
        showSuccess("Event submitted successfully! An admin will review your request.");
      }
      setFormData({
        title: "",
        facilityId: "",
        startTime: "",
        endTime: "",
        description: ""
      });
    } catch (err) {
      showError(err.message || "Failed to submit event");
    } finally {
      setSubmitting(false);
    }
  }

  const minDateTimeLocal = toDateTimeLocalValue(new Date());
  const endMinDateTimeLocal =
    formData.startTime && formData.startTime >= minDateTimeLocal
      ? formData.startTime
      : minDateTimeLocal;

  return (
    <form onSubmit={handleSubmit} className="event-form">
      <h2>Create Event</h2>

      <label>Event Title</label>
      <input
        type="text"
        name="title"
        value={formData.title}
        onChange={handleChange}
        required
      />

      <label>Facility</label>
      <select
        name="facilityId"
        value={formData.facilityId}
        onChange={handleChange}
        required
      >
        <option value="">Select a facility</option>
        {facilities.map(f => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>

      <label>Start Time</label>
      <input
        type="datetime-local"
        name="startTime"
        value={formData.startTime}
        onChange={handleChange}
        min={role === "admin" ? undefined : minDateTimeLocal}
        required
      />

      <label>End Time</label>
      <input
        type="datetime-local"
        name="endTime"
        value={formData.endTime}
        onChange={handleChange}
        min={endMinDateTimeLocal}
        required
      />

      <label>Description</label>
      <textarea
        name="description"
        value={formData.description}
        onChange={handleChange}
      />

      <button type="submit" disabled={submitting}>
        {submitting ? "Submitting..." : "Create Event"}
      </button>
    </form>
  );
}