import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthRoutes } from "./auth/AuthRoutes";
import { ClubPage } from "./go/ClubPage";
import { FeePage } from "./go/FeePage";
import { GoGate } from "./go/GoGate";
import { RacePage } from "./go/RacePage";
import { ReportDamagePage } from "./go/ReportDamagePage";
import { SafetyPage } from "./go/SafetyPage";
import { Home } from "./setup/Home";

export function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        {AuthRoutes()}
        <Route path="/" element={<Home />} />
        <Route path="/account" element={<Home />} />
        {/* Decision 137: a rower's fees, races, safety details, club and damage reports. */}
        <Route path="/fee/:feeId" element={<GoGate><FeePage /></GoGate>} />
        <Route path="/race/:eventId" element={<GoGate><RacePage /></GoGate>} />
        <Route path="/safety" element={<GoGate><SafetyPage /></GoGate>} />
        <Route path="/club" element={<GoGate><ClubPage /></GoGate>} />
        <Route path="/report-damage" element={<GoGate><ReportDamagePage /></GoGate>} />
        <Route path="*" element={<Navigate to="/sign-in" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
