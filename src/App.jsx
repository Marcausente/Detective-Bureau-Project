import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Profile from './pages/Profile';
import PlaceholderPage from './pages/PlaceholderPage';
import Welcome from './pages/Welcome';
import Cases from './pages/Cases';
import CaseDetail from './pages/CaseDetail'; // Import
import Gangs from './pages/Gangs'; // Import
import Incidents from './pages/Incidents'; // Import
import Denuncias from './pages/Denuncias'; // Import
import Personnel from './pages/Personnel';
import PersonnelDetail from './pages/PersonnelDetail';
import Documentation from './pages/Documentation';
import Interrogations from './pages/Interrogations';
import CrimeMap from './pages/CrimeMap'; // Import
import PublicGangMap from './pages/PublicGangMap'; // Import
import TrainingBase from './pages/Training/TrainingBase'; // New Import
import InternalAffairs from './pages/InternalAffairs'; // Import
import IACases from './pages/IACases';
import IACaseDetail from './pages/IACaseDetail';
import IADocumentation from './pages/IADocumentation';
import IAInterrogations from './pages/IAInterrogations';
import IASanctions from './pages/IASanctions';
import IASanctionProfile from './pages/IASanctionProfile';
import IAReceptorDenuncias from './pages/IAReceptorDenuncias';
import IAPublicacionFaltas from './pages/IAPublicacionFaltas';
import IAMiembrosDiscord from './pages/IAMiembrosDiscord';
import IAConfiguracion from './pages/IAConfiguracion';
import DivisionPresentationDiscord from './components/DivisionPresentationDiscord';
import PublicIADenuncia from './pages/PublicIADenuncia';
import PublicSCUBDenuncia from './pages/PublicSCUBDenuncia';
import DOJ from './pages/DOJ'; // Import
import DOJCases from './pages/DOJCases';
import DOJCaseDetail from './pages/DOJCaseDetail';
import DOJDocumentation from './pages/DOJDocumentation';
import DOJInterrogations from './pages/DOJInterrogations';
import DOJSanctions from './pages/DOJSanctions';
import DOJSanctionProfile from './pages/DOJSanctionProfile';
import DOJLicenses from './pages/DOJLicenses';
import DOJLicenseProfile from './pages/DOJLicenseProfile';
import OrderArchive from './pages/OrderArchive'; // Import
import Admin from './pages/Admin'; // New Admin page
import Ballistics from './pages/Ballistics';
import Narcotics from './pages/Narcotics';
import Coordination from './pages/Coordination';
import SEB from './pages/SEB';
import AirSupport from './pages/AirSupport';
import Undercover from './pages/Undercover';
import Trafico from './pages/Trafico';
import Comandancia from './pages/Comandancia';
import PublicASDFlightLog from './pages/PublicASDFlightLog';
import PublicFeedback from './pages/PublicFeedback';
import PublicAusencias from './pages/PublicAusencias';
import MainLayout from './components/MainLayout';
import { PresenceProvider } from './contexts/PresenceContext';
import { ThemeProvider } from './contexts/ThemeContext'; // Import ThemeProvider
import { LanguageProvider } from './contexts/LanguageContext'; // Import LanguageProvider
import './index.css';

function App() {
  // Main Entry Point
  return (
    <ThemeProvider>
      <LanguageProvider>
        <PresenceProvider>
          <Router>
          <Routes>
          {/* Public Routes */}
          <Route path="/" element={<Login />} />
          <Route path="/public-map" element={<PublicGangMap />} />
          <Route path="/denuncia" element={<PublicSCUBDenuncia />} />
          <Route path="/denuncia-publica" element={<PublicSCUBDenuncia />} />
          <Route path="/denuncia-scub" element={<PublicSCUBDenuncia />} />
          <Route path="/denuncia-ia" element={<PublicIADenuncia />} />
          <Route path="/registro-vuelo" element={<PublicASDFlightLog />} />
          <Route path="/flight-log" element={<PublicASDFlightLog />} />
          <Route path="/asd-vuelo" element={<PublicASDFlightLog />} />
          <Route path="/feedback" element={<PublicFeedback />} />
          <Route path="/public-feedback" element={<PublicFeedback />} />
          <Route path="/ausencias" element={<PublicAusencias />} />
          <Route path="/public-ausencias" element={<PublicAusencias />} />
          <Route path="/absences" element={<PublicAusencias />} />

          {/* Interstitial Route */}
          <Route path="/welcome" element={<Welcome />} />

          {/* Protected Routes (wrapped in MainLayout) */}
          <Route element={<MainLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/documentation" element={<Documentation />} />
            <Route path="/cases" element={<Cases />} />
            <Route path="/cases/:id" element={<CaseDetail />} /> {/* New Route */}
            <Route path="/gangs" element={<Gangs />} />
            <Route path="/incidents" element={<Incidents />} />
            <Route path="/complaints" element={<Denuncias />} />
            <Route path="/interrogations" element={<Interrogations />} />
            <Route path="/crimemap" element={<CrimeMap />} />
            <Route path="/training" element={<TrainingBase />} />
            <Route path="/personnel" element={<Personnel />} />
            <Route path="/personnel/:id" element={<PersonnelDetail />} />
            <Route path="/internal-affairs" element={<InternalAffairs />} />
            <Route path="/internal-affairs/cases" element={<IACases />} />
            <Route path="/internal-affairs/cases/:id" element={<IACaseDetail />} />
            <Route path="/internal-affairs/docs" element={<IADocumentation />} />
            <Route path="/internal-affairs/interrogations" element={<IAInterrogations />} />
            <Route path="/internal-affairs/sanctions" element={<IASanctions />} />
            <Route path="/internal-affairs/sanctions/:id" element={<IASanctionProfile />} />
            <Route path="/internal-affairs/receptor-denuncias" element={<IAReceptorDenuncias />} />
            <Route path="/internal-affairs/publicacion-faltas" element={<IAPublicacionFaltas />} />
            <Route path="/internal-affairs/miembros" element={<IAMiembrosDiscord />} />
            <Route path="/internal-affairs/roster" element={<IAMiembrosDiscord />} />
            <Route path="/internal-affairs/presentacion" element={<DivisionPresentationDiscord division="ia" standalone />} />
            <Route path="/internal-affairs/configuracion" element={<IAConfiguracion />} />
            <Route path="/doj" element={<DOJ />} />
            <Route path="/doj/cases" element={<DOJCases />} />
            <Route path="/doj/cases/:id" element={<DOJCaseDetail />} />
            <Route path="/doj/docs" element={<DOJDocumentation />} />
            <Route path="/doj/interrogations" element={<DOJInterrogations />} />
            <Route path="/doj/sanctions" element={<DOJSanctions />} />
            <Route path="/doj/sanctions/:id" element={<DOJSanctionProfile />} />
            <Route path="/doj/licenses" element={<DOJLicenses />} />
            <Route path="/doj/licenses/:id" element={<DOJLicenseProfile />} />
            <Route path="/tactic" element={<SEB />} />
            <Route path="/seb" element={<Navigate to="/tactic" replace />} />
            <Route path="/air-support" element={<AirSupport />} />
            <Route path="/undercover" element={<Undercover />} />
            <Route path="/trafico" element={<Trafico />} />
            <Route path="/asd" element={<Navigate to="/air-support" replace />} />
            <Route path="/warrants" element={<OrderArchive />} /> {/* Updated Route */}
            <Route path="/profile" element={<Profile />} />
            <Route path="/admin" element={<Admin />} /> {/* Admin Route */}
            <Route path="/ballistics" element={<Ballistics />} />
            <Route path="/narcotics" element={<Narcotics />} />
            <Route path="/narcoticos" element={<Navigate to="/narcotics" replace />} />
            <Route path="/coordination" element={<Coordination />} />
            <Route path="/comandancia" element={<Comandancia />} />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Router>
        </PresenceProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;
