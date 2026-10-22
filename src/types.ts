export type BinStatus = 'Normal' | 'Needs Collection' | 'Overflowing';

export interface Bin {
  id: string;
  name: string;
  location: string;
  county: string;
  category: 'General' | 'Plastic' | 'Organic' | 'Metal';
  fillLevel: number;
  lastUpdated: string;
  status: BinStatus;
}

export interface WasteReport {
  id: string;
  binId: string;
  title: string;
  description: string;
  category: 'Overflowing' | 'Illegal Dumping' | 'Damaged' | 'Other';
  priority: 'Low' | 'Medium' | 'High';
  createdAt: string;
  status: 'Open' | 'In Progress' | 'Resolved';
}

export interface Collection {
  id: string;
  binId: string;
  collectorName: string;
  scheduledDate: string;
  status: 'Pending' | 'In Progress' | 'Completed';
  completedAt?: string;
  notes?: string;
}
