import React from 'react';
import { NavigationPath } from '../types';
import { LayoutDashboard, Sliders, ShieldCheck, Database, PieChart, X } from 'lucide-react';

interface SidebarProps {
  currentPath: NavigationPath;
  onNavigate: (path: NavigationPath) => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentPath,
  onNavigate,
  isOpenMobile,
  onCloseMobile
}) => {
  const navItems = [
    {
      path: 'overview' as NavigationPath,
      label: 'Overview',
      icon: LayoutDashboard
    },
    {
      path: 'churn-analysis' as NavigationPath,
      label: 'Churn Analysis',
      icon: Sliders
    },
    {
      path: 'model-evaluation' as NavigationPath,
      label: 'Model Evaluation',
      icon: ShieldCheck
    },
    {
      path: 'datasets' as NavigationPath,
      label: 'Datasets',
      icon: Database
    },
    {
      path: 'retail-segmentation' as NavigationPath,
      label: 'Retail Segmentation',
      icon: PieChart,
      badge: 'Coming Soon',
      badgeColor: 'bg-primary/10 text-primary border border-primary/20'
    }
  ];

  const handleSelect = (path: NavigationPath) => {
    onNavigate(path);
    onCloseMobile();
  };

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isOpenMobile && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden transition-opacity duration-300"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* Main Sidebar Panel */}
      <aside
        className={`fixed left-0 top-0 h-screen w-64 sm:w-60 bg-surface-container-lowest border-r border-outline-variant z-50 flex flex-col justify-between select-none transition-transform duration-300 ease-in-out shadow-2xl lg:shadow-none ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col flex-1 min-h-0">
          {/* Brand Header */}
          <div className="h-14 px-space-md flex items-center justify-between border-b border-outline-variant">
            <div className="flex items-center gap-space-sm truncate">
              <div className="w-6 h-6 rounded-lg bg-primary flex items-center justify-center text-on-primary font-label-md text-label-md font-bold shrink-0">
                CI
              </div>
              <div className="flex items-center gap-space-xs truncate">
                <span className="font-headline-sm text-headline-sm text-on-surface truncate font-semibold">
                  Customer Intel
                </span>
                <span className="px-space-xs py-0.5 rounded bg-surface-container-high text-primary font-label-sm text-label-sm shrink-0 font-mono">
                  v2.0
                </span>
              </div>
            </div>

            {/* Mobile Close Button */}
            <button
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 rounded-lg text-outline hover:text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
              title="Close navigation"
              type="button"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Project Workspace Banner */}
          <div className="px-space-md py-space-sm border-b border-outline-variant bg-surface-container-low">
            <div className="flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm uppercase mb-1">
              <span>Platform Workspace</span>
              <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
            </div>
            <div className="font-headline-sm text-body-sm text-on-surface truncate font-semibold">
              Customer Intelligence
            </div>
          </div>

          {/* Navigation Items (5 Active Views) */}
          <nav className="flex-1 px-space-sm py-space-sm space-y-0.5 overflow-y-auto">
            {navItems.map((item) => {
              const isActive = currentPath === item.path;
              const Icon = item.icon;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleSelect(item.path)}
                  className={`w-full flex items-center gap-space-sm px-space-sm py-2 sm:py-1.5 rounded transition-colors text-left cursor-pointer ${
                    isActive
                      ? 'bg-surface-container-high text-primary font-semibold'
                      : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-primary' : 'text-outline'
                    }`}
                  />
                  <span className="font-body-md text-body-md flex-1 truncate">
                    {item.label}
                  </span>
                  {item.badge && (
                    <span
                      className={`font-label-sm text-label-sm px-1.5 py-0.5 rounded ${
                        item.badgeColor || 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                  {isActive && !item.badge && (
                    <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Runtime Status Footer */}
        <div className="p-space-sm border-t border-outline-variant bg-surface-container-lowest">
          <div className="p-space-xs rounded bg-surface-container-low border border-outline-variant mb-space-xs">
            <div className="flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm mb-1">
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                Services Online
              </span>
              <span className="font-label-sm text-label-sm text-outline">Docker Stack</span>
            </div>
            <div className="font-label-sm text-label-sm text-on-surface-variant truncate font-mono">
              ML: Python 3.12 (GBM)
            </div>
            <div className="font-label-sm text-label-sm text-outline truncate font-mono text-[9px]">
              FastAPI &bull; NestJS &bull; Postgres
            </div>
          </div>
          <div className="flex items-center justify-between px-space-xs pt-1 font-mono">
            <span className="font-label-sm text-label-sm text-outline">CIP Platform</span>
          </div>
        </div>
      </aside>
    </>
  );
};
