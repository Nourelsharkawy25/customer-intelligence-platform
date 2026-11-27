import React, { useState, useEffect } from 'react';
import { NavigationPath } from '../types';
import { checkSystemHealth, SystemStatus } from '../api/health';
import { Menu, User, Activity } from 'lucide-react';

interface HeaderProps {
  currentPath: NavigationPath;
  onToggleMobileMenu: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentPath,
  onToggleMobileMenu
}) => {
  const [systemStatus, setSystemStatus] = useState<SystemStatus>({
    state: 'checking',
    lastChecked: new Date(),
  });

  useEffect(() => {
    let isMounted = true;
    const runCheck = async () => {
      const status = await checkSystemHealth();
      if (isMounted) {
        setSystemStatus(status);
      }
    };

    runCheck();
    const interval = setInterval(runCheck, 15000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  const getPageTitle = (path: NavigationPath) => {
    switch (path) {
      case 'overview':
        return 'Overview';
      case 'churn-analysis':
        return 'Churn Analysis';
      case 'model-evaluation':
        return 'Model Evaluation';
      case 'datasets':
        return 'Datasets';
      case 'retail-segmentation':
        return 'Retail Segmentation';
      default:
        return 'Workbench';
    }
  };

  return (
    <header className="fixed top-0 left-0 lg:left-60 right-0 h-14 bg-surface-container-lowest/95 backdrop-blur-md border-b border-outline-variant z-30 flex items-center justify-between px-3 sm:px-space-md lg:px-space-lg select-none transition-all" role="banner">
      {/* Left: Mobile Toggle + Page Title */}
      <div className="flex items-center gap-2 sm:gap-space-md min-w-0">
        {/* Mobile Hamburger Button */}
        <button
          onClick={onToggleMobileMenu}
          className="lg:hidden p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors shrink-0 cursor-pointer"
          title="Toggle Navigation Menu"
          type="button"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-1 sm:gap-space-xs text-on-surface-variant font-label-md text-label-md shrink-0">
          <span className="hidden sm:inline">Customer Intelligence</span>
          <span className="hidden sm:inline text-outline">/</span>
          <span className="text-on-surface font-semibold truncate max-w-[110px] sm:max-w-none">
            {getPageTitle(currentPath)}
          </span>
        </div>
      </div>

      {/* Right: Connectivity Status & User Avatar */}
      <div className="flex items-center gap-2 sm:gap-space-md shrink-0">
        {/* Real Backend & PostgreSQL Connectivity Status Pill */}
        <div
          className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-container border border-outline-variant text-on-surface font-label-sm text-label-sm transition-all"
          title={
            systemStatus.state === 'fully-operational'
              ? `Backend & PostgreSQL Connected (DB Query Latency: ${systemStatus.dbLatencyMs ?? 0}ms)`
              : systemStatus.state === 'db-degraded'
              ? `Backend Online, but PostgreSQL is Unavailable: ${systemStatus.errorDetails ?? 'No DB connection'}`
              : systemStatus.state === 'backend-offline'
              ? 'Backend API Server is Offline (http://localhost:3001)'
              : 'Checking API & Database connectivity...'
          }
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              systemStatus.state === 'fully-operational'
                ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]'
                : systemStatus.state === 'db-degraded'
                ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]'
                : systemStatus.state === 'backend-offline'
                ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]'
                : 'bg-outline animate-ping'
            }`}
          />
          <span className="font-medium text-xs">
            {systemStatus.state === 'fully-operational' && (
              <>
                <span className="text-on-surface">API &amp; DB Online</span>
                {systemStatus.dbLatencyMs !== undefined && (
                  <span className="text-outline font-mono text-[10px] ml-1">
                    {systemStatus.dbLatencyMs}ms
                  </span>
                )}
              </>
            )}
            {systemStatus.state === 'db-degraded' && (
              <span className="text-amber-400">API Up &bull; DB Offline</span>
            )}
            {systemStatus.state === 'backend-offline' && (
              <span className="text-rose-400">API Offline</span>
            )}
            {systemStatus.state === 'checking' && (
              <span className="text-outline">Checking...</span>
            )}
          </span>
        </div>

        <div className="h-4 w-px bg-outline-variant shrink-0" />

        {/* User Avatar */}
        <div className="relative group">
          <div className="w-8 h-8 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center text-primary font-semibold text-xs shrink-0 cursor-pointer">
            <User className="w-4 h-4" />
          </div>
          <div className="absolute right-0 top-10 w-48 bg-surface-container-lowest border border-outline-variant rounded-lg p-2 shadow-lg hidden group-hover:block z-50 text-left">
            <div className="font-body-sm font-semibold text-on-surface">Platform Operator</div>
            <div className="font-label-sm text-outline truncate">CIP Workspace</div>
            <div className="mt-2 pt-2 border-t border-outline-variant flex items-center justify-between font-label-sm text-primary">
              <span>Stack Operational</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
