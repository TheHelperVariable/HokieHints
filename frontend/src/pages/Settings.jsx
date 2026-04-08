import Header from "../components/Header";

export default function Settings() {
  return (
    <>
      <Header />
      <div className="page settings-page">
        <h2 style={{ marginBottom: 12 }}>Settings</h2>
        <p style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>
          Instructor configuration and preferences coming soon.
        </p>
      </div>
    </>
  );
}
