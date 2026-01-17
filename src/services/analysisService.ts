import { Hotspot, CCTVFlowData, FeedbackReport } from '@/types/hotspot';
import { apiPost, apiGet } from './apiService';

export interface AreaAnalysisResponse {
  hotspots: Hotspot[];
  cctvFlows: CCTVFlowData[];
  feedbackReports: FeedbackReport[];
}

export const fetchAreaAnalysis = async (
  centerLat: number,
  centerLng: number,
  radiusKm: number = 1.5,
  includeCCTV: boolean = true
): Promise<AreaAnalysisResponse> => {
  return apiPost<
    AreaAnalysisResponse,
    { centerLat: number; centerLng: number; radiusKm: number; includeCCTV: boolean }
  >('/api/analysis/area', { centerLat, centerLng, radiusKm, includeCCTV });
};

export const fetchStoredHotspots = async (
  centerLat: number,
  centerLng: number,
  radiusKm: number = 1.5
): Promise<Hotspot[]> => {
  return apiGet<Hotspot[]>('/api/hotspots/stored', {
    centerLat,
    centerLng,
    radiusKm,
  });
};
