import { useNavigate } from "react-router-dom";

export default function Header({ showBack = false }) {
  const navigate = useNavigate();

  return (
    <header className="header">
      <div className="header-left">
        {showBack && (
          <button className="header-back" onClick={() => navigate(-1)}>
            &larr;
          </button>
        )}
        <div className="header-logo">
          <div className="header-logo-icon">H</div>
          <span className="header-logo-text">HokieHints</span>
        </div>
      </div>
      <div className="header-right">
        <button className="header-icon-btn" title="Notifications">
          &#x1f514;
        </button>
        <button
          className="header-icon-btn"
          title="Settings"
          onClick={() => navigate("/settings")}
        >
          &#x2699;
        </button>
      </div>
    </header>
  );
}
