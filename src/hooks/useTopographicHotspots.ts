import { useState, useCallback } from 'react';
import { Hotspot } from '@/types/hotspot';
import { analyzeTopographicData, TopographicAnalysisParams } from '@/services/topographicService';

export const useTopographicHotspots = () => {
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTopographicHotspots = useCallback(async (params: TopographicAnalysisParams) => {
    setIsLoading(true);
    setError(null);

    try {
      const data = await analyzeTopographicData(params);
      setHotspots(data);
      return data;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch topographic hotspots';
      setError(errorMessage);
      console.error('Error fetching topographic hotspots:', err);
      return [];
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    hotspots,
    isLoading,
    error,
    fetchTopographicHotspots,
  };
};
