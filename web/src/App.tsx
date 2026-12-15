import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthRoutes } from "./auth/AuthRoutes";
import { Home } from "./setup/Home";
import { GoVersionProvider } from "./version/GoVersion";

export function App() {
  return (
    <GoVersionProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Routes>
          {AuthRoutes()}
          <Route path="/" element={<Home />} />
          <Route path="*" element={<Navigate to="/sign-in" replace />} />
        </Routes>
      </BrowserRouter>
    </GoVersionProvider>
  );
}
