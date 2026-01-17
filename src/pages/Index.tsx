/// <reference types="@types/google.maps" />

import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import GoogleMap from '@/components/Map/GoogleMap';
import SearchBar from '@/components/SearchBar';
import Sidebar from '@/components/Sidebar';
import FloatingReportButton from '@/components/FloatingReportButton';
import ReportModal from '@/components/ReportModal';
import ApiKeyInput from '@/components/ApiKeyInput';
import { useUnifiedHotspots } from '@/hooks/useUnifiedHotspots';
import { Hotspot, FeedbackReport } from '@/types/hotspot';
import { Button } from '@/components/ui/button';
import { PanelLeftOpen } from 'lucide-react';
import { cn } from '@/lib/utils';

const DEFAULT_CENTER = { lat: 28.6139, lng: 77.209 }; // Delhi, India
const DEFAULT_ZOOM = 13;

const Index = () => {
  const [searchParams] = useSearchParams();
  const [apiKey, setApiKey] = useState<string>('');
  const [center, setCenter] = useState(DEFAULT_CENTER);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [selectedHotspot, setSelectedHotspot] = useState<Hotspot | null>(null);
  const [isReportMode, setIsReportMode] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const { hotspots, isLoading, fetchHotspots, submitReport, cctvFlowData } = useUnifiedHotspots();
  const GREEN_VISIBILITY_THRESHOLD = 13;
  const visibleHotspots = hotspots.filter((hotspot) => {
    const score = hotspot.riskScore ?? (
      hotspot.severity === 'critical' ? 90 :
        hotspot.severity === 'high' ? 70 :
          hotspot.severity === 'medium' ? 45 : 20
    );
    return score >= GREEN_VISIBILITY_THRESHOLD;
  });

  // Load API key from localStorage
  useEffect(() => {
    const savedApiKey = localStorage.getItem('google_maps_api_key');
    if (savedApiKey) {
      setApiKey(savedApiKey);
    }
  }, []);

  // Handle URL Query Params for navigation
  useEffect(() => {
    const lat = searchParams.get('lat');
    const lng = searchParams.get('lng');
    const highlight = searchParams.get('highlight');

    if (lat && lng) {
      const newCenter = { lat: parseFloat(lat), lng: parseFloat(lng) };
      setCenter(newCenter);
      setZoom(16);

      // Trigger fetch for this area
      fetchHotspots(newCenter.lat, newCenter.lng);

      if (highlight) {
        // We defer selection slightly to allow hotspots to load
        setTimeout(() => {
          const found = hotspots.find(h => h.id === highlight);
          if (found) {
            setSelectedHotspot(found);
          }
        }, 1000);
      }
    }
  }, [searchParams, fetchHotspots]);

  // Update selected hotspot when hotspots list changes (if highlight param exists)
  useEffect(() => {
    const highlight = searchParams.get('highlight');
    if (highlight && hotspots.length > 0 && !selectedHotspot) {
      const found = hotspots.find(h => h.id === highlight);
      if (found) {
        setSelectedHotspot(found);
      }
    }
  }, [hotspots, searchParams, selectedHotspot]);

  // Fetch hotspots only on explicit search (not on hotspot selection)

  const handleApiKeySubmit = (key: string) => {
    setApiKey(key);
    localStorage.setItem('google_maps_api_key', key);
    toast.success('API Key saved successfully!');
  };

  const handleSearch = useCallback(async (query: string) => {
    if (!apiKey || typeof google === 'undefined' || !google.maps) return;

    setIsSearching(true);

    try {
      // Use Google Geocoding API
      const geocoder = new google.maps.Geocoder();

      geocoder.geocode({ address: query }, (results, status) => {
        if (status === 'OK' && results && results[0]) {
          const location = results[0].geometry.location;
          const newCenter = { lat: location.lat(), lng: location.lng() };

          setCenter(newCenter);
          setZoom(14);
          setHasSearched(true);
          // Fetch hotspots for new area
          fetchHotspots(newCenter.lat, newCenter.lng);

          toast.success(`Showing hotspots for ${results[0].formatted_address}`);
        } else {
          toast.error('Location not found. Please try a different search.');
        }
        setIsSearching(false);
      });
    } catch (error) {
      toast.error('Failed to search location');
      setIsSearching(false);
    }
  }, [apiKey, fetchHotspots]);

  const handleMapClick = useCallback((lat: number, lng: number) => {
    if (isReportMode) {
      setSelectedLocation({ lat, lng });
      setIsReportModalOpen(true);
    }
  }, [isReportMode]);

  const handleHotspotClick = useCallback((hotspot: Hotspot) => {
    setSelectedHotspot(hotspot);
    setCenter({ lat: hotspot.latitude, lng: hotspot.longitude });
    setZoom(16);
    fetchHotspots(hotspot.latitude, hotspot.longitude);
  }, []);

  const handleHotspotSelect = useCallback((hotspot: Hotspot) => {
    setSelectedHotspot(hotspot);
    setCenter({ lat: hotspot.latitude, lng: hotspot.longitude });
    setZoom(16);
    fetchHotspots(hotspot.latitude, hotspot.longitude);
  }, []);

  const handleReportModeToggle = () => {
    setIsReportMode(!isReportMode);
    setSelectedLocation(null);
    if (!isReportMode) {
      toast.info('Click on the map to select a location for your report');
    }
  };

  const handleReportSubmit = async (report: FeedbackReport) => {
    const success = await submitReport(report);
    if (success) {
      toast.success('Thank you! Your report has been submitted.');
      setIsReportMode(false);
      setSelectedLocation(null);
    } else {
      toast.error('Failed to submit report. Please try again.');
    }
  };

  if (!apiKey) {
    return <ApiKeyInput onSubmit={handleApiKeySubmit} />;
  }

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <div
        className={cn(
          'relative flex-shrink-0 hidden lg:block transition-all duration-300 ease-in-out',
          isSidebarCollapsed ? 'w-0' : 'w-80'
        )}
      >
        <div
          className={cn(
            'h-full transition-all duration-300 ease-in-out',
            isSidebarCollapsed
              ? '-translate-x-full opacity-0 pointer-events-none'
              : 'translate-x-0 opacity-100'
          )}
        >
          <Sidebar
            hotspots={visibleHotspots}
            selectedHotspot={selectedHotspot}
            onHotspotSelect={handleHotspotSelect}
            isLoading={isLoading}
            onToggleCollapse={() => setIsSidebarCollapsed(true)}
          />
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 relative">
        {isSidebarCollapsed && (
          <div className="absolute top-4 left-4 z-20 hidden lg:block animate-fade-in">
            <Button
              variant="outline"
              size="icon"
              aria-label="Show sidebar"
              onClick={() => setIsSidebarCollapsed(false)}
              className="glass-card transition-transform duration-200 hover:scale-105"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </Button>
          </div>
        )}
        {/* Search Bar */}
        <div className="absolute top-4 left-4 right-4 z-10 flex justify-center">
          <SearchBar onSearch={handleSearch} isLoading={isSearching} apiKey={apiKey} />
        </div>

        {/* Report Mode Indicator */}
        {isReportMode && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-10 animate-fade-in">
            <div className="bg-primary text-primary-foreground px-4 py-2 rounded-full shadow-lg text-sm font-medium">
              Click on the map to select location
            </div>
          </div>
        )}

        {/* Map */}
        <GoogleMap
          apiKey={apiKey}
          hotspots={visibleHotspots}
          center={center}
          zoom={zoom}
          onMapClick={handleMapClick}
          onHotspotClick={handleHotspotClick}
          selectedLocation={selectedLocation}
          cctvFlowData={cctvFlowData}
          showFlowVectors={true}
          isReportMode={isReportMode}
        />

        {/* Legend */}
        <div className="absolute bottom-24 left-4 z-10 hidden md:block animate-fade-in">
          <div className="glass-card rounded-lg p-4 shadow-lg">
            <h3 className="text-sm font-semibold mb-3">Severity Legend</h3>
            <div className="space-y-2">
              {[
                { label: 'Low', color: 'bg-success', desc: '< 15cm' },
                { label: 'Medium', color: 'bg-warning', desc: '15-30cm' },
                { label: 'High', color: 'bg-orange-500', desc: '30-45cm' },
                { label: 'Critical', color: 'bg-destructive', desc: '> 45cm' },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-2 text-xs">
                  <div className={`w-3 h-3 rounded-full ${item.color}`} />
                  <span className="font-medium">{item.label}</span>
                  <span className="text-muted-foreground">{item.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Floating Report Button */}
        <FloatingReportButton onClick={handleReportModeToggle} isActive={isReportMode} />

        {/* Report Modal */}
        <ReportModal
          isOpen={isReportModalOpen}
          onClose={() => {
            setIsReportModalOpen(false);
            setSelectedLocation(null);
          }}
          onSubmit={handleReportSubmit}
          location={selectedLocation}
        />
      </div>
    </div>
  );
};

export default Index;
