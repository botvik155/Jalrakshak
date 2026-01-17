/**
 * CCTV Water Flow Detection Service
 * Handles water flow detection using street CCTV data
 * Provides direction and magnitude of water flow at specific locations
 */

import { CCTVFlowData } from '@/types/hotspot';
import { apiPost, apiGet } from './apiService';

export interface CCTVAnalysisParams {
  centerLat: number;
  centerLng: number;
  radius?: number; // in km, default 5km
}

/**
 * Fetch CCTV flow data for a given area
 * This function should integrate with your CCTV analysis code
 */
export const fetchCCTVFlowData = async (
  params: CCTVAnalysisParams
): Promise<CCTVFlowData[]> => {
  try {
    return await apiPost<CCTVFlowData[], { centerLat: number; centerLng: number; radiusKm: number }>(
      '/api/cctv/flow',
      {
        centerLat: params.centerLat,
        centerLng: params.centerLng,
        radiusKm: params.radius ?? 5,
      }
    );
  } catch (error) {
    console.error('Error fetching CCTV flow data:', error);
    throw error;
  }
};

/**
 * Get CCTV flow data for a specific camera location
 */
export const getCCTVFlowByLocation = async (
  lat: number,
  lng: number
): Promise<CCTVFlowData | null> => {
  try {
    const data = await apiPost<CCTVFlowData[], { centerLat: number; centerLng: number; radiusKm: number }>(
      '/api/cctv/flow',
      {
        centerLat: lat,
        centerLng: lng,
        radiusKm: 0.5,
      }
    );
    return data[0] ?? null;
  } catch (error) {
    console.error('Error fetching CCTV flow by location:', error);
    return null;
  }
};
