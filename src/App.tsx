import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CeoDashboardPage } from './pages/ceo/CeoDashboardPage';
import { TelegramMiniAppPage } from './pages/miniapp/TelegramMiniAppPage';
import { PortalHome } from './pages/PortalHome';
import { StaffPanelPage } from './pages/staff/StaffPanelPage';
import { FitnessProvider } from './store/fitnessStore';

export const App: React.FC = () => {
  return (
    <FitnessProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<PortalHome />} />
          <Route path="/ceo" element={<CeoDashboardPage />} />
          <Route path="/staff" element={<StaffPanelPage />} />
          <Route path="/mini-app" element={<TelegramMiniAppPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </FitnessProvider>
  );
};

export default App;
