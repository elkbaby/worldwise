import { useTravel } from "../contexts/TravelContext";
import styles from "./SyncStatus.module.css";

function SyncStatus() {
  const {
    isOnline,
    isSyncing,
    outboxCount,
    conflicts,
    syncOutbox,
    resolveConflict,
    error,
  } = useTravel();

  return (
    <div className={styles.wrapper}>
      <div className={styles.summary}>
        <span className={isOnline ? styles.online : styles.offline}>
          {isOnline ? "Online" : "Offline"}
        </span>
        <h2>{isSyncing ? "Syncing…" : "Sync center"}</h2>
        <p>{outboxCount} operations waiting</p>
        <button disabled={!isOnline || isSyncing} onClick={syncOutbox}>
          Sync now
        </button>
        {error && <small>{error}</small>}
      </div>

      <section>
        <h3>Conflicts</h3>
        {!conflicts.length && <p className={styles.empty}>No conflicts</p>}
        {conflicts.map((conflict) => (
          <article className={styles.conflict} key={conflict.id}>
            <strong>{conflict.local.name ?? conflict.local.id}</strong>
            <div>
              <span>
                <small>Local</small>
                {conflict.local.notes || JSON.stringify(conflict.local)}
              </span>
              <span>
                <small>Server</small>
                {conflict.remote.notes || JSON.stringify(conflict.remote)}
              </span>
            </div>
            <footer>
              <button onClick={() => resolveConflict(conflict.id, "local")}>
                Keep local
              </button>
              <button onClick={() => resolveConflict(conflict.id, "remote")}>
                Use server
              </button>
            </footer>
          </article>
        ))}
      </section>
    </div>
  );
}

export default SyncStatus;
