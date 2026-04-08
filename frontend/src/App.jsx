import { HashRouter, Routes, Route } from "react-router-dom";
import "./App.css";
import ExtensionHome from "./pages/ExtensionHome";
import HintResults from "./pages/HintResults";

function App() {
  return (
    <div className="ext-slide-in">
      <HashRouter>
        <Routes>
          <Route path="/" element={<ExtensionHome />} />
          <Route path="/hints" element={<HintResults />} />
        </Routes>
      </HashRouter>
    </div>
  );
}

export default App;
