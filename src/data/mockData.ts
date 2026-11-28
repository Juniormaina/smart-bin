import { Bin, WasteReport, Collection } from '../types';

export const initialBins: Bin[] = [
  { id: 'B001', name: 'CBD North', location: 'Nairobi', county: 'Nairobi', category: 'General', fillLevel: 85, lastUpdated: '2026-10-22T08:00:00Z', status: 'Needs Collection', lat: -1.2833, lng: 36.8219 },
  { id: 'B002', name: 'Westlands Park', location: 'Nairobi', county: 'Nairobi', category: 'Plastic', fillLevel: 95, lastUpdated: '2026-10-22T09:00:00Z', status: 'Overflowing', lat: -1.2676, lng: 36.8108 },
  { id: 'B003', name: 'Nakuru Market', location: 'Nakuru', county: 'Nakuru', category: 'Organic', fillLevel: 40, lastUpdated: '2026-10-22T07:30:00Z', status: 'Normal', lat: -0.3031, lng: 36.08 },
  { id: 'B004', name: 'Kisumu Beach', location: 'Kisumu', county: 'Kisumu', category: 'General', fillLevel: 60, lastUpdated: '2026-10-22T06:00:00Z', status: 'Normal', lat: -0.0917, lng: 34.768 },
];

export const initialReports: WasteReport[] = [
  { id: 'R001', binId: 'B002', title: 'Bin Overflowing', description: 'Plastic bin is completely full and spilling over.', category: 'Overflowing', priority: 'High', createdAt: '2026-10-22T09:15:00Z', status: 'Open' },
];

export const initialCollections: Collection[] = [
  { id: 'C001', binId: 'B001', collectorName: 'John Doe', scheduledDate: '2026-10-22T10:00:00Z', status: 'Pending' },
];
