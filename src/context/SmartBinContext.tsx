import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Bin, WasteReport, Collection } from '../types';
import { initialBins, initialReports, initialCollections } from '../data/mockData';

interface SmartBinContextType {
  bins: Bin[];
  setBins: React.Dispatch<React.SetStateAction<Bin[]>>;
  reports: WasteReport[];
  setReports: React.Dispatch<React.SetStateAction<WasteReport[]>>;
  collections: Collection[];
  setCollections: React.Dispatch<React.SetStateAction<Collection[]>>;
}

const SmartBinContext = createContext<SmartBinContextType | undefined>(undefined);

export const SmartBinProvider = ({ children }: { children: ReactNode }) => {
  const [bins, setBins] = useState<Bin[]>([]);
  const [reports, setReports] = useState<WasteReport[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);

  useEffect(() => {
    const savedBins = localStorage.getItem('bins');
    const savedReports = localStorage.getItem('reports');
    const savedCollections = localStorage.getItem('collections');

    setBins(savedBins ? JSON.parse(savedBins) : initialBins);
    setReports(savedReports ? JSON.parse(savedReports) : initialReports);
    setCollections(savedCollections ? JSON.parse(savedCollections) : initialCollections);
  }, []);

  useEffect(() => {
    localStorage.setItem('bins', JSON.stringify(bins));
    localStorage.setItem('reports', JSON.stringify(reports));
    localStorage.setItem('collections', JSON.stringify(collections));
  }, [bins, reports, collections]);

  return (
    <SmartBinContext.Provider value={{ bins, setBins, reports, setReports, collections, setCollections }}>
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
