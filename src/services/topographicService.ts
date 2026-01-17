/**
 * Topographic Data Service
 * Handles water logging hotspot detection via topographic data analysis
 */

import { Hotspot, TopographicData } from '@/types/hotspot';
import { apiPost, apiGet } from './apiService';

export interface TopographicAnalysisParams {
  centerLat: number;
  centerLng: number;
  radius?: number; // in km, default 5km
}

/**
 * Analyze topographic data to detect potential water logging hotspots
 * This function should integrate with your topographic analysis code
 */
export const analyzeTopographicData = async (
  params: TopographicAnalysisParams
): Promise<Hotspot[]> => {
  try {
    return await apiPost<Hotspot[], { centerLat: number; centerLng: number; radiusKm: number }>(
      '/api/topographic/hotspots',
      {
        centerLat: params.centerLat,
        centerLng: params.centerLng,
        radiusKm: params.radius ?? 5,
      }
    );
  } catch (error) {
    console.error('Error analyzing topographic data:', error);
    throw error;
  }
};

/**
 * Get detailed topographic data for a specific location
 */
export const getTopographicData = async (
  lat: number,
  lng: number
): Promise<TopographicData> => {
  try {
    return await apiGet<TopographicData>('/api/topographic/data', {
      lat,
      lng,
    });
  } catch (error) {
    console.error('Error fetching topographic data:', error);
    throw error;
  }
};
