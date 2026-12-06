import React, { useState } from 'react';
import { NavigationPath } from './types';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';

// The 5 Active Views
import { OverviewView } from './views/OverviewView';
import { ChurnAnalysisView } from './views/ChurnAnalysisView';
import { ModelEvaluationView } from './views/ModelEvaluationView';
import { DatasetsView } from './views/DatasetsView';
import { RetailSegmentationView } from './views/RetailSegmentationView';

export default function App() {
  const [currentPath, setCurrentPath] = useState<NavigationPath>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-surface-container-lowest text-on-surface antialiased flex flex-col font-sans">
      {/* Left Navigation Sidebar (Responsive drawer on mobile, fixed on lg+) */}
      <Sidebar
        currentPath={currentPath}
        onNavigate={setCurrentPath}
        isOpenMobile={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Top Fixed Header with Breadcrumbs & Real Dataset Selector */}
      <Header
        currentPath={currentPath}
        onToggleMobileMenu={() => setMobileMenuOpen(!mobileMenuOpen)}
      />

      {/* Main App Content View Container */}
      <main className="lg:ml-60 ml-0 pt-16 flex-1 min-h-[calc(100vh-4rem)] p-3 sm:p-5 lg:p-space-lg overflow-y-auto">
        <div className="max-w-[1600px] mx-auto pb-12 w-full">
          {currentPath === 'overview' && (
            <OverviewView onNavigate={setCurrentPath} />
          )}

          {currentPath === 'churn-analysis' && (
            <ChurnAnalysisView onNavigate={setCurrentPath} />
          )}

          {currentPath === 'model-evaluation' && (
            <ModelEvaluationView onNavigate={setCurrentPath} />
          )}

          {currentPath === 'datasets' && (
            <DatasetsView onNavigate={setCurrentPath} />
          )}

          {currentPath === 'retail-segmentation' && (
            <RetailSegmentationView onNavigate={setCurrentPath} />
          )}
        </div>
      </main>
    </div>
  );
}
