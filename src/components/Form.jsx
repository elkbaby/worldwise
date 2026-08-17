// "https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=0&longitude=0"

import { useEffect, useState } from "react";
import DatePicker from "react-datepicker"; //时间记录
import "react-datepicker/dist/react-datepicker.css";

import Button from "./Button";
import BackButton from "./BackButton";

import styles from "./Form.module.css";
import { useUrlPosition } from "../hooks/useUrlPosition";
import Message from "./Message";
import Spinner from "./Spinner";
import { useTravel } from "../contexts/TravelContext";
import { useNavigate, useSearchParams } from "react-router-dom";
import { reverseGeocode } from "../services/geocoding";
import { countryCodeToEmoji, pointGeometry } from "../utils/travel";

function Form() {
  const [lat, lng] = useUrlPosition();
  const { createRecord, trips, isLoading } = useTravel();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [isLoadingGeocoding, setIsLoadingGeocoding] = useState(false);
  const [name, setName] = useState(searchParams.get("name") ?? "");
  const [country, setCountry] = useState(searchParams.get("country") ?? "");
  const [countryCode, setCountryCode] = useState(
    searchParams.get("countryCode") ?? "",
  );
  const [region, setRegion] = useState(searchParams.get("region") ?? "");
  const [city, setCity] = useState(searchParams.get("city") ?? "");
  const [locationLevel, setLocationLevel] = useState(
    searchParams.get("level") ?? "poi",
  );
  const [date, setDate] = useState(new Date());
  const [notes, setNotes] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(0);
  const [tripId, setTripId] = useState(searchParams.get("trip") ?? "");
  const [status, setStatus] = useState("visited");
  const [geocodingError, setGeocodingError] = useState("");

  useEffect(
    function () {
      if ((!lat && !lng) || searchParams.get("name")) return;

      async function fetchCityData() {
        try {
          setIsLoadingGeocoding(true);
          setGeocodingError("");

          const place = await reverseGeocode(lat, lng);
          setName(place.name);
          setCountry(place.country);
          setCountryCode(place.countryCode);
          setRegion(place.region);
          setCity(place.city);
          setLocationLevel(place.locationLevel);
        } catch (err) {
          setGeocodingError(err.message);
        } finally {
          setIsLoadingGeocoding(false);
        }
      }
      fetchCityData();
    },
    [lat, lng, searchParams],
  );

  async function handleSubmit(e) {
    e.preventDefault();

    if (!name || !date || !lat || !lng) return;

    const record = await createRecord({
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
      day: date.toISOString().slice(0, 10),
      visitedAt: date.toISOString(),
      durationMinutes,
      status,
      notes,
      emoji: countryCodeToEmoji(countryCode),
    });
    navigate(record.tripId ? `/app/trips/${record.tripId}` : "/app/records");
  }

  if (isLoadingGeocoding) return <Spinner />;

  if (!lat && !lng)
    return <Message message="Start by clicking somewhere on the map" />;

  return (
    <form
      className={`${styles.form} ${isLoading ? styles.loading : ""}`}
      onSubmit={handleSubmit}
    >
      <div className={styles.row}>
        <label htmlFor="placeName">Place name</label>
        <input
          id="placeName"
          onChange={(e) => setName(e.target.value)}
          value={name}
        />
        <span className={styles.flag}>{countryCodeToEmoji(countryCode)}</span>
      </div>

      {geocodingError && <p className={styles.hint}>{geocodingError}. You can name it manually.</p>}

      <div className={styles.row}>
        <label htmlFor="country">Country</label>
        <input id="country" value={country} onChange={(e) => setCountry(e.target.value)} />
      </div>

      <div className={styles.row}>
        <label htmlFor="level">Location level</label>
        <select id="level" value={locationLevel} onChange={(e) => setLocationLevel(e.target.value)}>
          <option value="country">Country</option>
          <option value="region">Region / district</option>
          <option value="city">City</option>
          <option value="poi">Attraction / address</option>
        </select>
      </div>

      <div className={styles.row}>
        <label htmlFor="date">When will/did you visit {name}?</label>

        <DatePicker
          id="date"
          onChange={(date) => setDate(date)}
          selected={date}
          dateFormat="dd/MM/yyyy"
        />
      </div>

      <div className={styles.row}>
        <label htmlFor="trip">Trip</label>
        <select id="trip" value={tripId} onChange={(e) => setTripId(e.target.value)}>
          <option value="">Independent footprint</option>
          {trips.map((trip) => <option value={trip.id} key={trip.id}>{trip.name}</option>)}
        </select>
      </div>

      <div className={styles.row}>
        <label htmlFor="status">Status</label>
        <select id="status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="visited">Visited</option>
          <option value="planned">Planned</option>
        </select>
      </div>

      <div className={styles.row}>
        <label htmlFor="duration">Stay (minutes)</label>
        <input id="duration" type="number" min="0" value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} />
      </div>

      <div className={styles.row}>
        <label htmlFor="notes">Notes about {name}</label>
        <textarea
          id="notes"
          onChange={(e) => setNotes(e.target.value)}
          value={notes}
        />
      </div>

      <div className={styles.buttons}>
        <Button type="primary">Add</Button>
        <BackButton />
      </div>
    </form>
  );
}

export default Form;
