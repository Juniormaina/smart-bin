import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { Bin, WasteReport, Collection, Batch, AppSettings } from '../types';
import { initialBins, initialReports, initialCollections } from '../data/mockData';

interface SmartBinContextType {
  bins: Bin[];
  setBins: React.Dispatch<React.SetStateAction<Bin[]>>;
  reports: WasteReport[];
  setReports: React.Dispatch<React.SetStateAction<WasteReport[]>>;
  collections: Collection[];
  setCollections: React.Dispatch<React.SetStateAction<Collection[]>>;
  batches: Batch[];
  setBatches: React.Dispatch<React.SetStateAction<Batch[]>>;
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  /** Secret that keeps collector IDs from being reversed. Created once, stays on this device. */
  salt: string;
}

const SmartBinContext = createContext<SmartBinContextType | undefined>(undefined);

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function loadSalt(): string {
  try {
    const existing = localStorage.getItem('salt');
    if (existing) return existing;
  } catch { /* storage unavailable, fall through */ }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem('salt', salt); } catch { /* keep in memory only */ }
  return salt;
}

/** Bins saved by older versions have no coordinates; fill them in from the sample data. */
function migrateBins(bins: Bin[]): Bin[] {
  return bins.map((b) => {
    if (b.lat !== undefined) return b;
    const seed = initialBins.find((i) => i.id === b.id);
    return seed ? { ...b, lat: seed.lat, lng: seed.lng } : b;
  });
}

export const SmartBinProvider = ({ children }: { children: ReactNode }) => {
  const [bins, setBins] = useState<Bin[]>(() => migrateBins(load('bins', initialBins)));
  const [reports, setReports] = useState<WasteReport[]>(() => load('reports', initialReports));
  const [collections, setCollections] = useState<Collection[]>(() => load('collections', initialCollections));
  const [batches, setBatches] = useState<Batch[]>(() => load('batches', []));
  const [settings, setSettings] = useState<AppSettings>(() => load('settings', { demoMode: true }));
  const [salt] = useState<string>(loadSalt);

  useEffect(() => {
    try {
      localStorage.setItem('bins', JSON.stringify(bins));
      localStorage.setItem('reports', JSON.stringify(reports));
      localStorage.setItem('collections', JSON.stringify(collections));
      localStorage.setItem('batches', JSON.stringify(batches));
      localStorage.setItem('settings', JSON.stringify(settings));
    } catch { /* storage full or unavailable */ }
  }, [bins, reports, collections, batches, settings]);

  return (
    <SmartBinContext.Provider
      value={{ bins, setBins, reports, setReports, collections, setCollections, batches, setBatches, settings, setSettings, salt }}
    >
      {children}
    </SmartBinContext.Provider>
  );
};

export const useSmartBinContext = () => {
  const context = useContext(SmartBinContext);
  if (!context) {
    throw new Error('useSmartBinContext must be used within a SmartBinProvider');
  }
  return context;
};
