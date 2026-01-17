import { useState, useCallback } from 'react';
import { CCTVFlowData } from '@/types/hotspot';
import { fetchCCTVFlowData, CCTVAnalysisParams } from '@/services/cctvService';

export const useCCTVFlow = () => {
  const [flowData, setFlowData] = useState<CCTVFlowData[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchFlowData = useCallback(async (params: CCTVAnalysisParams) => {
    setIsLoading(true);
    setError(null);

    try {
      const data = await fetchCCTVFlowData(params);
      setFlowData(data);
      return data;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch CCTV flow data';
      setError(errorMessage);
      console.error('Error fetching CCTV flow data:', err);
      return [];
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    flowData,
    isLoading,
    error,
    fetchFlowData,
  };
};
