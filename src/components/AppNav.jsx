import { NavLink } from "react-router-dom";
import styles from "./AppNav.module.css";

function AppNav() {
  return (
    <nav className={styles.nav}>
      <ul>
        <li>
          <NavLink to="records">Places</NavLink>
        </li>
        <li>
          <NavLink to="countries">Countries</NavLink>
        </li>
        <li>
          <NavLink to="trips">Trips</NavLink>
        </li>
        <li>
          <NavLink to="sync">Sync</NavLink>
        </li>
      </ul>
    </nav>
  );
}

export default AppNav;
