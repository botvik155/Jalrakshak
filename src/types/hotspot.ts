export interface Hotspot {
  id: string;
  latitude: number;
  longitude: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  waterLevel: number; // in cm
  reportedAt: string;
  address?: string;
  reportCount: number;
  // Topographic data source
  source?: 'topographic' | 'cctv' | 'user' | 'combined';
  // Topographic analysis data
  elevation?: number; // meters
  slope?: number; // degrees
  drainageCapacity?: number; // 0-1 scale
  riskScore?: number; // 0-100
}

export interface FeedbackReport {
  id?: string;
  latitude: number;
  longitude: number;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  timestamp: string;
  userLocation?: string;
  reporterName?: string;
  phoneNumber?: string;
}

export interface SearchResult {
  name: string;
  latitude: number;
  longitude: number;
  bounds?: {
    north: number;
    south: number;
    east: number;
    west: number;
  };
}

// CCTV Water Flow Detection Data
export interface CCTVFlowData {
  id: string;
  latitude: number;
  longitude: number;
  cctvLocation: string; // Address or identifier of CCTV camera
  direction: number; // Direction in degrees (0-360, 0 = North)
  magnitude: number; // Flow magnitude/speed (0-100 scale)
  timestamp: string;
  confidence?: number; // Detection confidence (0-1)
  videoUrl?: string; // Optional link to CCTV footage
}

// Topographic Analysis Data
export interface TopographicData {
  latitude: number;
  longitude: number;
  elevation: number; // meters above sea level
  slope: number; // degrees
  aspect: number; // direction of slope (0-360)
  drainageCapacity: number; // 0-1 scale
  riskScore: number; // 0-100, higher = more risk
  basinArea?: number; // square meters
  soilType?: string;
}
