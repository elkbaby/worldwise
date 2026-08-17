import { Link, useNavigate, useParams } from "react-router-dom";
import { useTravel } from "../contexts/TravelContext";
import BackButton from "./BackButton";
import styles from "./City.module.css";
import Spinner from "./Spinner";

const formatDate = (date) =>
  new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "long",
    year: "numeric",
    weekday: "long",
  }).format(new Date(date));

function City() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { records, trips, isLoading, deleteRecord } = useTravel();
  const record = records.find((item) => item.id === id);

  if (isLoading) return <Spinner />;
  if (!record) return <p>Travel record not found.</p>;

  const {
    name,
    emoji,
    visitedAt,
    notes,
    country,
    region,
    tripId,
    syncStatus,
    stayDays,
  } = record;
  const trip = trips.find((item) => item.id === tripId);

  async function handleDelete() {
    if (!window.confirm(`Delete ${name} from your travel records?`)) return;
    await deleteRecord(id);
    navigate(trip ? `/app/trips/${trip.id}` : "/app/records");
  }

  return (
    <div className={styles.city}>
      <div className={styles.row}>
        <h6>Place</h6>
        <h3>
          <span>{emoji}</span> {name}
        </h3>
        <p>{[region, country].filter(Boolean).join(", ")}</p>
      </div>

      <div className={styles.row}>
        <h6>Visit date</h6>
        <p>{formatDate(visitedAt || record.day)}</p>
      </div>

      {stayDays > 0 && (
        <div className={styles.row}>
          <h6>Stay</h6>
          <p>{stayDays} {stayDays === 1 ? "day" : "days"}</p>
        </div>
      )}

      {trip && (
        <div className={styles.row}>
          <h6>Trip</h6>
          <p>{trip.name}</p>
        </div>
      )}

      {notes && (
        <div className={styles.row}>
          <h6>Your notes</h6>
          <p>{notes}</p>
        </div>
      )}

      <div className={styles.row}>
        <h6>Learn more</h6>
        <a
          href={`https://en.wikipedia.org/wiki/${encodeURIComponent(name)}`}
          target="_blank"
          rel="noreferrer"
        >
          Check out {name} on Wikipedia &rarr;
        </a>
      </div>
      <div className={styles.row}>
        <h6>Sync status</h6>
        <p>{syncStatus}</p>
      </div>

      <div>
        <div className={styles.actions}>
          <Link to={`/app/records/${id}/edit`}>Edit record</Link>
          <button onClick={handleDelete}>Delete record</button>
        </div>
        <BackButton />
      </div>
    </div>
  );
}

export default City;
