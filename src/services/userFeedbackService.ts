/**
 * User Feedback Service
 * Handles user-submitted complaints about water logging
 */

import { FeedbackReport, Hotspot } from '@/types/hotspot';
import { apiGet, apiPost } from './apiService';

/**
 * Submit a user feedback report
 * This function should integrate with your user feedback system
 */
export const submitUserFeedback = async (
  report: FeedbackReport
): Promise<{ success: boolean; hotspot?: Hotspot }> => {
  try {
    return await apiPost<{ success: boolean; hotspot?: Hotspot }, FeedbackReport>(
      '/api/feedback/submit',
      report
    );
  } catch (error) {
    console.error('Error submitting user feedback:', error);
    return { success: false };
  }
};

/**
 * Fetch all user-submitted reports for an area
 */
export const fetchUserReports = async (
  centerLat: number,
  centerLng: number,
  radius: number = 5
): Promise<Hotspot[]> => {
  try {
    const reports = await apiGet<FeedbackReport[]>('/api/feedback/reports', {
      centerLat,
      centerLng,
      radiusKm: radius,
    });

    return reports.map((report) => ({
      id: report.id || `user-${report.timestamp}`,
      latitude: report.latitude,
      longitude: report.longitude,
      severity: report.severity,
      waterLevel:
        report.severity === 'critical'
          ? 60
          : report.severity === 'high'
            ? 40
            : report.severity === 'medium'
              ? 25
              : 10,
      reportedAt: report.timestamp,
      address: report.userLocation || 'User Reported Location',
      reportCount: 1,
      source: 'user',
    }));
  } catch (error) {
    console.error('Error fetching user reports:', error);
    return [];
  }
};

/**
 * Fetch ALL user-submitted reports (from CSV)
 */
export const fetchAllReports = async (): Promise<FeedbackReport[]> => {
  try {
    return await apiGet<FeedbackReport[]>('/api/feedback/all');
  } catch (error) {
    console.error('Error fetching all user reports:', error);
    return [];
  }
};
