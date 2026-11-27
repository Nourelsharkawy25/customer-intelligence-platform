import React from 'react';
import { NavigationPath } from '../types';

interface RetailSegmentationViewProps {
  onNavigate: (path: NavigationPath) => void;
}

export const RetailSegmentationView: React.FC<RetailSegmentationViewProps> = ({ onNavigate }) => {
  return (
    <div className="max-w-[1440px] mx-auto w-full py-8">
      {/* Coming Soon Clean Container */}
      <div className="p-8 md:p-12 rounded-3xl bg-surface-container-lowest border border-outline-variant shadow-sm text-center max-w-3xl mx-auto space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto text-primary">
          <span className="material-symbols-outlined text-[36px]">hourglass_top</span>
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
            <span>Milestone Deferred</span>
            <span>&bull;</span>
            <span>Unsupervised ML Pipeline</span>
          </div>
          <h1 className="font-headline-lg text-headline-lg text-on-surface font-semibold tracking-tight">
            Retail Customer Segmentation
          </h1>
          <p className="font-body-md text-body-md text-on-surface-variant max-w-xl mx-auto">
            Unsupervised K-Means customer segmentation across RFM centroid features is deferred to a future release and is not yet connected to a live ML microservice.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant text-left max-w-xl mx-auto space-y-2">
          <div className="font-label-md text-label-md font-semibold text-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[18px]">verified</span>
            Production Status
          </div>
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            The active supervised <strong className="text-on-surface">Churn Prediction</strong> model is fully integrated, verified with Python 3.12, and operational in production.
          </p>
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => onNavigate('churn-analysis')}
            className="px-6 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-on-primary font-body-sm text-body-sm font-semibold transition-all shadow-sm active:scale-95 inline-flex items-center gap-2 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">online_prediction</span>
            <span>Open Live Churn Analysis</span>
          </button>
        </div>
      </div>
    </div>
  );
};
