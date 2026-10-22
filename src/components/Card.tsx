import React from 'react';

export const Card = ({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) => (
  <div className={`bg-white p-6 rounded-xl border border-slate-200 shadow-sm ${className}`}>
    <h3 className="text-lg font-semibold text-slate-700 mb-4">{title}</h3>
    {children}
  </div>
);
