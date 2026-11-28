export type BinStatus = 'Normal' | 'Needs Collection' | 'Overflowing';

export type Hex = `0x${string}`;

export interface Bin {
  id: string;
  name: string;
  location: string;
  county: string;
  category: 'General' | 'Plastic' | 'Organic' | 'Metal';
  fillLevel: number;
  lastUpdated: string;
  status: BinStatus;
  /** Where the bin stands. Used to check that a collection really happened at the bin. */
  lat?: number;
  lng?: number;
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

/** Proof gathered at pickup. Stays on this device except for the hashes in the exported batch. */
export interface CollectionEvidence {
  weightKg: number;
  /** True when the collector entered the code printed on the bin and it matched. */
  binCodeScanned: boolean;
  /** keccak-256 of the original photo bytes. The photo itself is not exported. */
  photoHash?: Hex;
  /** Small preview kept locally only, so a supervisor can look at it. */
  photoThumb?: string;
  lat?: number;
  lng?: number;
  accuracyM?: number;
  distanceToBinM?: number;
  capturedAt: string;
}

export interface Collection {
  id: string;
  binId: string;
  /** Real name. Stays on this device and is never part of an exported record. */
  collectorName: string;
  /** Pseudonym derived from the name and a secret salt. This is what goes into records. */
  collectorId?: string;
  scheduledDate: string;
  status: 'Pending' | 'In Progress' | 'Completed';
  completedAt?: string;
  notes?: string;
  evidence?: CollectionEvidence;
  /** Set once the collection is included in a batch. */
  batchId?: string;
}

/** The only data that leaves the device for verification. No names, notes or photos. */
export interface AttestationRecord {
  v: 1;
  collectionId: string;
  binId: string;
  collectorId: string;
  category: Bin['category'];
  weightGrams: number;
  completedAt: string;
  /** Latitude and longitude in thousandths of a degree (about 110 m). */
  latE3: number;
  lngE3: number;
  photoHash: Hex;
}

export interface BatchLeaf {
  collectionId: string;
  record: AttestationRecord;
  recordHash: Hex;
  leaf: Hex;
  proof: Hex[];
}

export interface Batch {
  id: string;
  /** UTC calendar day (YYYY-MM-DD) the collections were completed on. */
  date: string;
  root: Hex;
  createdAt: string;
  count: number;
  totalKg: number;
  leaves: BatchLeaf[];
  /** Set after the root is anchored on the registry. */
  anchor?: { txHash: Hex; registry: Hex; chainId: number; anchoredAt: string };
}

export interface AppSettings {
  /** Skip the "collector must be near the bin" check. On by default because demo bins use sample coordinates. */
  demoMode: boolean;
  /** AttestationRegistry address on Fuji, from deploying it with Jr.'s Studio. */
  registryAddress?: string;
}
