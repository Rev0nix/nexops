import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout.jsx";
import { ApiStatusProvider } from "./context/ApiStatusContext.jsx";
import { ThemeProvider } from "./context/ThemeContext.jsx";
import { ActivityPage } from "./pages/ActivityPage.jsx";
import { ArgoCdPage } from "./pages/ArgoCdPage.jsx";
import { DockerPage } from "./pages/DockerPage.jsx";
import { InfrastructurePage } from "./pages/InfrastructurePage.jsx";
import { KubernetesPage } from "./pages/KubernetesPage.jsx";
import { MonitoringPage } from "./pages/MonitoringPage.jsx";
import { OverviewPage } from "./pages/OverviewPage.jsx";
import { PipelinesPage } from "./pages/PipelinesPage.jsx";
import { SettingsPage } from "./pages/SettingsPage.jsx";

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/pipelines" element={<PipelinesPage />} />
        <Route path="/docker" element={<DockerPage />} />
        <Route path="/kubernetes" element={<KubernetesPage />} />
        <Route path="/argocd" element={<ArgoCdPage />} />
        <Route path="/monitoring" element={<MonitoringPage />} />
        <Route path="/infrastructure" element={<InfrastructurePage />} />
        <Route path="/activity" element={<ActivityPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <ApiStatusProvider>
        <AppRoutes />
      </ApiStatusProvider>
    </ThemeProvider>
  );
}

export default App;
