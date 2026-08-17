import { useEffect, useState } from "react";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

import Button from "./Button";
import BackButton from "./BackButton";
import Message from "./Message";
import Spinner from "./Spinner";
import styles from "./Form.module.css";
import { useUrlPosition } from "../hooks/useUrlPosition";
import { useTravel } from "../contexts/TravelContext";
import { reverseGeocode } from "../services/geocoding";
import {
  countryCodeToEmoji,
  getRecordPoint,
  pointGeometry,
} from "../utils/travel";

function recordDate(record) {
  if (!record) return new Date();
  const value = record.visitedAt ?? (record.day ? `${record.day}T12:00:00` : null);
  const date = value ? new Date(value) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function Form() {
  const { id: recordId } = useParams();
  const [urlLat, urlLng] = useUrlPosition();
  const {
    createRecord,
    updateRecord,
    deleteRecord,
    records,
    trips,
    isLoading,
  } = useTravel();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const existingRecord = records.find((record) => record.id === recordId);
  const isEditing = Boolean(recordId);
  const source = searchParams.get("source") ?? "map";
  const existingPoint = getRecordPoint(existingRecord);
  const lat = urlLat ?? existingPoint?.lat;
  const lng = urlLng ?? existingPoint?.lng;
  const hasPosition = lat != null && lng != null;

  const [name, setName] = useState(searchParams.get("name") ?? "");
  const [country, setCountry] = useState(searchParams.get("country") ?? "");
  const [countryCode, setCountryCode] = useState(
    searchParams.get("countryCode") ?? "",
  );
  const [region, setRegion] = useState(searchParams.get("region") ?? "");
  const [city, setCity] = useState(searchParams.get("city") ?? "");
  const [locationLevel, setLocationLevel] = useState(
    searchParams.get("level") ?? "city",
  );
  const [date, setDate] = useState(new Date());
  const [notes, setNotes] = useState("");
  const [stayDays, setStayDays] = useState(0);
  const [tripId, setTripId] = useState(searchParams.get("trip") ?? "");
  const [didInitializeEdit, setDidInitializeEdit] = useState(false);
  const [geocodingAttempt, setGeocodingAttempt] = useState(0);
  const [geocodingState, setGeocodingState] = useState(() =>
    !isEditing && source === "map" ? "loading" : "ready",
  );
  const [geocodingError, setGeocodingError] = useState("");

  useEffect(() => {
    if (!existingRecord || didInitializeEdit) return;
    setName(existingRecord.name);
    setCountry(existingRecord.country);
    setCountryCode(existingRecord.countryCode);
    setRegion(existingRecord.region);
    setCity(existingRecord.city);
    setLocationLevel(existingRecord.locationLevel);
    setDate(recordDate(existingRecord));
    setNotes(existingRecord.notes);
    setStayDays(existingRecord.stayDays);
    setTripId(existingRecord.tripId ?? "");
    setDidInitializeEdit(true);
  }, [didInitializeEdit, existingRecord]);

  useEffect(() => {
    if (isEditing || source !== "search") return;
    setName(searchParams.get("name") ?? "");
    setCountry(searchParams.get("country") ?? "");
    setCountryCode(searchParams.get("countryCode") ?? "");
    setRegion(searchParams.get("region") ?? "");
    setCity(searchParams.get("city") ?? "");
    setLocationLevel(searchParams.get("level") ?? "poi");
    setTripId(searchParams.get("trip") ?? "");
    setGeocodingError("");
    setGeocodingState("ready");
  }, [isEditing, searchParams, source]);

  useEffect(() => {
    if (isEditing || source !== "map" || !hasPosition) return undefined;
    let cancelled = false;

    async function fetchAdministrativeArea() {
      try {
        setGeocodingState("loading");
        setGeocodingError("");
        const place = await reverseGeocode(lat, lng);
        if (cancelled) return;
        setName(place.name);
        setCountry(place.country);
        setCountryCode(place.countryCode);
        setRegion(place.region);
        setCity(place.city);
        setLocationLevel(place.locationLevel);
        setGeocodingState("ready");
      } catch (error) {
        if (cancelled) return;
        setGeocodingError(error.message);
        setGeocodingState("error");
      }
    }

    fetchAdministrativeArea();
    return () => {
      cancelled = true;
    };
  }, [geocodingAttempt, hasPosition, isEditing, lat, lng, source]);

  function destination(nextTripId = tripId) {
    return nextTripId ? `/app/trips/${nextTripId}` : "/app/records";
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!name || !date || !hasPosition) return;

    const day = localDateKey(date);
    const input = {
      name,
      country,
      countryCode,
      region,
      city,
      locationLevel,
      geometry: pointGeometry(lng, lat),
      lat: Number(lat),
      lng: Number(lng),
      tripId: tripId || null,
      day,
      visitedAt: `${day}T12:00:00.000Z`,
      stayDays: Number(stayDays) || 0,
      notes,
      emoji: countryCodeToEmoji(countryCode),
    };

    const record = isEditing
      ? await updateRecord(recordId, input)
      : await createRecord(input);
    if (record) navigate(destination(record.tripId));
  }

  async function handleRemoveFromTrip() {
    if (!existingRecord?.tripId) return;
    await updateRecord(recordId, { tripId: null, order: 0 });
    navigate("/app/records");
  }

  async function handleDelete() {
    if (!window.confirm(`Delete ${name} from your travel records?`)) return;
    await deleteRecord(recordId);
    navigate(destination(existingRecord?.tripId));
  }

  if (isLoading && isEditing) return <Spinner />;
  if (isEditing && !existingRecord)
    return <Message message="Travel record not found" />;
  if (!hasPosition)
    return <Message message="Start by clicking somewhere on the map" />;
  if (geocodingState === "loading") return <Spinner />;
  if (geocodingState === "error")
    return (
      <section className={styles.geocodingFailure}>
        <h2>Location recognition failed</h2>
        <p>{geocodingError}</p>
        <p>No record has been created. Retry or choose another point.</p>
        <div>
          <button onClick={() => setGeocodingAttempt((attempt) => attempt + 1)}>
            Retry
          </button>
          <BackButton />
        </div>
      </section>
    );

  return (
    <form
      className={`${styles.form} ${isLoading ? styles.loading : ""}`}
      onSubmit={handleSubmit}
    >
      <div className={styles.row}>
        <label htmlFor="placeName">Place name</label>
        <input
          id="placeName"
          onChange={(event) => setName(event.target.value)}
          value={name}
        />
        <span className={styles.flag}>{countryCodeToEmoji(countryCode)}</span>
      </div>

      <div className={styles.row}>
        <label htmlFor="country">Country</label>
        <input
          id="country"
          value={country}
          onChange={(event) => setCountry(event.target.value)}
        />
      </div>

      <div className={styles.row}>
        <label htmlFor="level">Location level</label>
        <select
          id="level"
          value={locationLevel}
          onChange={(event) => setLocationLevel(event.target.value)}
        >
          <option value="country">Country</option>
          <option value="region">Region / district</option>
          <option value="city">City</option>
          <option value="poi">Attraction / address</option>
        </select>
      </div>

      <div className={styles.row}>
        <label htmlFor="date">Visit date for {name}</label>
        <DatePicker
          id="date"
          onChange={(nextDate) => setDate(nextDate)}
          selected={date}
          dateFormat="dd/MM/yyyy"
        />
      </div>

      <div className={styles.row}>
        <label htmlFor="trip">Trip</label>
        <select
          id="trip"
          value={tripId}
          onChange={(event) => setTripId(event.target.value)}
        >
          <option value="">Independent footprint</option>
          {trips.map((trip) => (
            <option value={trip.id} key={trip.id}>
              {trip.name}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.row}>
        <label htmlFor="stayDays">Stay (days)</label>
        <input
          id="stayDays"
          type="number"
          min="0"
          step="0.5"
          inputMode="numeric"
          value={stayDays}
          onChange={(event) => setStayDays(event.target.value)}
        />
      </div>

      <div className={styles.row}>
        <label htmlFor="notes">Your notes about {name}</label>
        <textarea
          id="notes"
          onChange={(event) => setNotes(event.target.value)}
          value={notes}
        />
      </div>

      {isEditing && (
        <div className={styles.recordActions}>
          {existingRecord.tripId && (
            <button type="button" onClick={handleRemoveFromTrip}>
              Remove from trip
            </button>
          )}
          <button type="button" className={styles.danger} onClick={handleDelete}>
            Delete record
          </button>
        </div>
      )}

      <div className={styles.buttons}>
        <Button type="primary">{isEditing ? "Save" : "Add"}</Button>
        <BackButton />
      </div>
    </form>
  );
}

export default Form;
