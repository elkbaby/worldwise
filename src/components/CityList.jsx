import Spinner from "./Spinner";
import styles from "./CityList.module.css";
import CityItem from "./CityItem";
import Message from "./Message";
import { useTravel } from "../contexts/TravelContext";
import { useSearchParams } from "react-router-dom";
import { filterRecords } from "../utils/travel";

function CityList() {
  const { records, isLoading } = useTravel();
  const [searchParams] = useSearchParams();
  const visibleRecords = filterRecords(records, {
    country: searchParams.get("country"),
    tripId: searchParams.get("trip"),
    year: searchParams.get("year"),
  });

  if (isLoading) return <Spinner />;

  if (!visibleRecords.length)
    return (
      <Message message="Click the map or search for a place to create your first travel record" />
    );

  return (
    <ul className={styles.cityList}>
      {visibleRecords.map((record) => (
        <CityItem record={record} key={record.id} />
      ))}
    </ul>
  );
}

export default CityList;
