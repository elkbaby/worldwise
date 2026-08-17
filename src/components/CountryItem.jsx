import styles from "./CountryItem.module.css";
import { Link } from "react-router-dom";

function CountryItem({ country }) {
  return (
    <li>
      <Link
        className={styles.countryItem}
        to={`/app/records?country=${country.countryCode}`}
      >
        <span>{country.emoji}</span>
        <span>{country.country}</span>
        <small>
          {country.records} {country.records === 1 ? "place" : "places"} ·{" "}
          {country.trips} {country.trips === 1 ? "trip" : "trips"} ·{" "}
          {country.days} {country.days === 1 ? "day" : "days"}
        </small>
      </Link>
    </li>
  );
}

export default CountryItem;
