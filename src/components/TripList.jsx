import { useState } from "react";
import { Link } from "react-router-dom";
import { useTravel } from "../contexts/TravelContext";
import { getTripStats } from "../utils/travel";
import Message from "./Message";
import styles from "./TripList.module.css";

function TripList() {
  const { trips, records, createTrip } = useTravel();
  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [endDate, setEndDate] = useState(
    new Date().toISOString().slice(0, 10),
  );

  async function handleSubmit(event) {
    event.preventDefault();
    if (!name || !startDate || !endDate || endDate < startDate) return;
    await createTrip({ name, startDate, endDate });
    setName("");
    setIsCreating(false);
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <h2>Trips</h2>
        <button onClick={() => setIsCreating((value) => !value)}>
          {isCreating ? "Cancel" : "+ New trip"}
        </button>
      </div>

      {isCreating && (
        <form className={styles.form} onSubmit={handleSubmit}>
          <input
            aria-label="Trip name"
            placeholder="Trip name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <div>
            <label>
              Start
              <input
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
              />
            </label>
            <label>
              End
              <input
                type="date"
                min={startDate}
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </label>
          </div>
          <button type="submit">Create trip</button>
        </form>
      )}

      {!trips.length && !isCreating ? (
        <Message message="Create a trip, then drag saved places or search results into a day" />
      ) : (
        <ul className={styles.list}>
          {trips.map((trip) => {
            const tripRecords = records.filter(
              (record) => record.tripId === trip.id,
            );
            const stats = getTripStats(tripRecords);
            return (
              <li key={trip.id}>
                <Link to={`/app/trips/${trip.id}`}>
                  <strong>{trip.name}</strong>
                  <span>
                    {trip.startDate} → {trip.endDate}
                  </span>
                  <small>
                    {stats.places} places · {stats.countries} countries ·{" "}
                    {stats.distanceKm.toFixed(0)} km
                  </small>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default TripList;
