import { useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useTravel } from "../contexts/TravelContext";
import {
  countryCodeToEmoji,
  getRecordPoint,
  getTripDays,
  getTripStats,
  pointGeometry,
} from "../utils/travel";
import Message from "./Message";
import styles from "./TripPlanner.module.css";

const RECORD_MIME = "application/x-worldwise-record";
const LOCATION_MIME = "application/x-worldwise-location";

function TripPlanner() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const { trips, records, createRecord, moveRecord, selectRecord } = useTravel();
  const trip = trips.find((item) => item.id === tripId);
  const days = useMemo(() => getTripDays(trip), [trip]);
  const tripRecords = records.filter((record) => record.tripId === tripId);
  const unassignedRecords = records.filter((record) => !record.tripId);
  const stats = getTripStats(tripRecords);

  if (!trip) return <Message message="Trip not found" />;

  async function handleDrop(event, day, beforeId) {
    event.preventDefault();
    const recordId = event.dataTransfer.getData(RECORD_MIME);
    if (recordId) {
      await moveRecord(recordId, { tripId, day, beforeId });
      return;
    }

    const locationData = event.dataTransfer.getData(LOCATION_MIME);
    if (!locationData) return;
    const candidate = JSON.parse(locationData);
    await createRecord({
      name: candidate.name,
      country: candidate.country,
      countryCode: candidate.countryCode,
      region: candidate.region,
      city: candidate.city,
      locationLevel: candidate.locationLevel,
      geometry: pointGeometry(candidate.lng, candidate.lat),
      lat: candidate.lat,
      lng: candidate.lng,
      tripId,
      day,
      visitedAt: `${day}T12:00:00.000Z`,
      status: "planned",
      order: tripRecords.filter((record) => record.day === day).length + 1,
      emoji: countryCodeToEmoji(candidate.countryCode),
    });
  }

  function openRecord(record) {
    const point = getRecordPoint(record);
    selectRecord(record.id);
    navigate(
      `/app/trips/${tripId}?record=${record.id}&lat=${point.lat}&lng=${point.lng}`,
    );
  }

  return (
    <div className={styles.planner}>
      <div className={styles.title}>
        <div>
          <Link to="/app/trips">← Trips</Link>
          <h2>{trip.name}</h2>
          <p>
            {trip.startDate} → {trip.endDate}
          </p>
        </div>
        <span className={styles.status}>{trip.status}</span>
      </div>

      <div className={styles.stats}>
        <span><strong>{stats.places}</strong> places</span>
        <span><strong>{stats.countries}</strong> countries</span>
        <span><strong>{stats.days}</strong> active days</span>
        <span><strong>{stats.distanceKm.toFixed(0)}</strong> km</span>
      </div>

      {!!unassignedRecords.length && (
        <section className={styles.unassigned}>
          <h3>Unassigned footprints</h3>
          <p>Drag one into a day</p>
          <div>
            {unassignedRecords.map((record) => (
              <button
                key={record.id}
                draggable
                onDragStart={(event) =>
                  event.dataTransfer.setData(RECORD_MIME, record.id)
                }
                onClick={() => openRecord(record)}
              >
                {record.emoji} {record.name}
              </button>
            ))}
          </div>
        </section>
      )}

      <div className={styles.timeline}>
        {days.map((day, index) => {
          const dayRecords = tripRecords
            .filter((record) => record.day === day)
            .sort((a, b) => a.order - b.order);
          return (
            <section
              className={styles.day}
              key={day}
              data-day={day}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => handleDrop(event, day)}
            >
              <header>
                <strong>Day {index + 1}</strong>
                <time>{day}</time>
              </header>
              {!dayRecords.length && (
                <p className={styles.dropHint}>
                  Drop a saved place or map search result here
                </p>
              )}
              {dayRecords.map((record) => (
                <button
                  className={styles.stop}
                  key={record.id}
                  data-record-id={record.id}
                  draggable
                  onDragStart={(event) =>
                    event.dataTransfer.setData(RECORD_MIME, record.id)
                  }
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.stopPropagation();
                    handleDrop(event, day, record.id);
                  }}
                  onClick={() => openRecord(record)}
                >
                  <span className={styles.handle}>⋮⋮</span>
                  <span>{record.emoji}</span>
                  <span>
                    <strong>{record.name}</strong>
                    <small>{record.city || record.region || record.country}</small>
                  </span>
                  <em>{record.status}</em>
                </button>
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default TripPlanner;
