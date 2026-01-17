/**
 * Unified Hotspots Hook
 * Combines data from all three sources:
 * 1. Topographic analysis
 * 2. CCTV flow detection
 * 3. User feedback
 */

import { useState, useCallback } from 'react';
import { Hotspot, FeedbackReport, CCTVFlowData } from '@/types/hotspot';
import { submitUserFeedback } from '@/services/userFeedbackService';
import { fetchAreaAnalysis, fetchStoredHotspots } from '@/services/analysisService';
import { fetchCCTVFlowData } from '@/services/cctvService';

export const useUnifiedHotspots = () => {
  const [allHotspots, setAllHotspots] = useState<Hotspot[]>([]);
  const [cctvFlowData, setCctvFlowData] = useState<CCTVFlowData[]>([]);
  const [feedbackReports, setFeedbackReports] = useState<FeedbackReport[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastQuery, setLastQuery] = useState<{ lat: number; lng: number; radius: number } | null>(null);

  /**
   * Fetch hotspots from all three sources and merge them
   */
  /**
   * Fetch hotspots from all three sources and merge them
   */
  const fetchAllHotspots = useCallback(
    async (centerLat: number, centerLng: number, radius: number = 1.5) => {
      setIsLoading(true);
      setError(null);
      setLastQuery({ lat: centerLat, lng: centerLng, radius });

      try {
        // Optimized: Single call to get everything
        const response = await fetchAreaAnalysis(centerLat, centerLng, radius, true);

        setAllHotspots(response.hotspots);
        setCctvFlowData(response.cctvFlows);
        setFeedbackReports(response.feedbackReports);

      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to fetch hotspots';
        setError(errorMessage);
        console.error('Error fetching unified hotspots:', err);
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  /**
   * Submit user feedback and add it to the hotspots list
   */
  const submitReport = useCallback(
    async (report: FeedbackReport): Promise<boolean> => {
      try {
        const result = await submitUserFeedback(report);
        if (result.success && result.hotspot) {
          setAllHotspots((prev) => {
            const existingIndex = prev.findIndex((h) => h.id === result.hotspot!.id);
            if (existingIndex >= 0) {
              const updated = [...prev];
              updated[existingIndex] = result.hotspot!;
              return updated;
            }
            return [...prev, result.hotspot!];
          });
          return true;
        }
        return false;
      } catch (err) {
        console.error('Error submitting report:', err);
        return false;
      }
    },
    []
  );

  return {
    hotspots: allHotspots,
    isLoading,
    error,
    fetchHotspots: fetchAllHotspots,
    submitReport,
    // Expose individual data sources for advanced use cases
    cctvFlowData,
    feedbackReports,
  };
};
