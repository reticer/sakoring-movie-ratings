import { Layout } from './components/layout/Layout';
import { Dashboard } from './pages/Dashboard';
import { Movies } from './pages/Movies';
import { MovieDetail } from './pages/MovieDetail';
import { Watchlist } from './pages/Watchlist';
import { Calendar } from './pages/Calendar';
import { Settings } from './pages/Settings';
import { NewYearEventGate } from './components/events/NewYearEventGate';
import { LanguageProvider } from './contexts/LanguageContext';
import { AppProvider, useApp } from './contexts/AppContext';

const AppContent = () => {
  const { currentPath } = useApp();

  const renderContent = () => {
    switch (currentPath) {
      case '/':
        return <Dashboard />;
      case '/movies':
        return <Movies />;
      case '/movies/detail':
        return <MovieDetail />;
      case '/watchlist':
        return <Watchlist />;
      case '/calendar':
        return <Calendar />;
      case '/settings':
        return <Settings />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <>
      <Layout>
        {renderContent()}
      </Layout>
      <NewYearEventGate />
    </>
  );
};

export default function App() {
  return (
    <LanguageProvider>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </LanguageProvider>
  );
}
