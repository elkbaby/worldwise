import { Link } from "react-router-dom";
import { useTravel } from "../contexts/TravelContext";
import styles from "./CityItem.module.css";

const formatDate = (date) =>
  new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(date));

function CityItem({ record }) {
  const { selectedRecord, deleteRecord, selectRecord } = useTravel();
  const { name, emoji, visitedAt, id, lat, lng, syncStatus } = record;

  function handleClick(e) {
    e.preventDefault();
    deleteRecord(id);
  }

  function handleDragStart(event) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("application/x-worldwise-record", id);
  }

  return (
    <li>
      <Link
        className={`${styles.cityItem} ${
          id === selectedRecord?.id ? styles["cityItem--active"] : ""
        }`}
        to={`/app/records/${id}?lat=${lat}&lng=${lng}&record=${id}`}
        draggable
        onDragStart={handleDragStart}
        onClick={() => selectRecord(id)}
      >
        <span className={styles.emoji}>{emoji}</span>
        <h3 className={styles.name}>{name}</h3>
        <span className={styles.sync} title={syncStatus}>
          {syncStatus === "pending" ? "↑" : syncStatus === "conflicted" ? "!" : ""}
        </span>
        <time className={styles.date}>({formatDate(visitedAt)})</time>
        <button className={styles.deleteBtn} onClick={handleClick}>
          &times;
        </button>
      </Link>
    </li>
  );
}

export default CityItem;
