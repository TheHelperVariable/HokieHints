import { NavLink } from "react-router-dom";

export default function BottomNav() {
  return (
    <nav className="bottom-nav">
      <NavLink
        to="/"
        end
        className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
      >
        <span className="nav-icon">&#x2302;</span>
        HOME
      </NavLink>
      <NavLink
        to="/exercises"
        className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
      >
        <span className="nav-icon">&#x1F4DA;</span>
        EXERCISES
      </NavLink>
      <NavLink
        to="/settings"
        className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
      >
        <span className="nav-icon">&#x2699;</span>
        SETTINGS
      </NavLink>
    </nav>
  );
}
