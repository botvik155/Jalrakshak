/// <reference types="@types/google.maps" />

import React, { useEffect, useRef, useState } from 'react';
import { Hotspot, CCTVFlowData } from '@/types/hotspot';
import { useTheme } from 'next-themes';

interface GoogleMapProps {
  hotspots: Hotspot[];
  center: { lat: number; lng: number };
  zoom: number;
  onMapClick?: (lat: number, lng: number) => void;
  onHotspotClick?: (hotspot: Hotspot) => void;
  selectedLocation?: { lat: number; lng: number } | null;
  selectedHotspot?: Hotspot | null;
  apiKey: string;
  cctvFlowData?: CCTVFlowData[];
  showFlowVectors?: boolean;
  isReportMode?: boolean;
}

// ... severityColors and helper functions ...
const severityColors: Record<string, string> = {
  low: '#22c55e',
  medium: '#eab308',
  high: '#f97316',
  critical: '#ef4444',
};

const severityLabels: Record<string, string> = {
  low: 'Low Risk',
  medium: 'Medium Risk',
  high: 'High Risk',
  critical: 'Critical',
};

const getFlowColor = (magnitude: number): string => {
  if (magnitude > 75) return '#ef4444'; // red - high flow
  if (magnitude > 50) return '#f97316'; // orange - medium-high
  if (magnitude > 30) return '#eab308'; // yellow - medium
  return '#22c55e'; // green - low flow
};

const GoogleMap: React.FC<GoogleMapProps> = ({
  hotspots,
  center,
  zoom,
  onMapClick,
  onHotspotClick,
  selectedLocation,
  selectedHotspot,
  apiKey,
  cctvFlowData = [],
  showFlowVectors = true,
  isReportMode = false,
}) => {
  const { theme } = useTheme();
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<Map<string, google.maps.Marker>>(new Map());
  const flowMarkersRef = useRef<google.maps.Marker[]>([]);
  const flowLinesRef = useRef<google.maps.Polyline[]>([]);
  const selectedMarkerRef = useRef<google.maps.Marker | null>(null);
  const infoWindowRef = useRef<google.maps.InfoWindow | null>(null);
  const onMapClickRef = useRef<GoogleMapProps['onMapClick']>(onMapClick);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  // Load Google Maps script
  useEffect(() => {
    const checkGoogleMaps = () => {
      if (typeof google !== 'undefined' && google.maps) {
        setIsLoaded(true);
        return true;
      }
      return false;
    };

    if (checkGoogleMaps()) return;

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.onload = () => setIsLoaded(true);
    document.head.appendChild(script);

    return () => {
      // Cleanup if needed
    };
  }, [apiKey]);

  // Initialize map
  useEffect(() => {
    if (!isLoaded || !mapRef.current || mapInstanceRef.current) return;

    mapInstanceRef.current = new google.maps.Map(mapRef.current, {
      center,
      zoom,
      styles:
        theme === 'dark'
          ? [
            { elementType: 'geometry', stylers: [{ color: '#1f2937' }] },
            { elementType: 'labels.text.stroke', stylers: [{ color: '#111827' }] },
            { elementType: 'labels.text.fill', stylers: [{ color: '#9ca3af' }] },
            { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#374151' }] },
            { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#111827' }] },
            { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#9ca3af' }] },
            { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#1d4ed8' }] },
            { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#1f2937' }] },
            { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#9ca3af' }] },
            { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#1f2937' }] },
          ]
          : [
            {
              featureType: 'water',
              elementType: 'geometry',
              stylers: [{ color: '#a3d5ff' }],
            },
            {
              featureType: 'landscape',
              elementType: 'geometry',
              stylers: [{ color: '#f5f5f5' }],
            },
            {
              featureType: 'road',
              elementType: 'geometry',
              stylers: [{ color: '#ffffff' }],
            },
            {
              featureType: 'poi',
              elementType: 'geometry',
              stylers: [{ color: '#e8f4e8' }],
            },
          ],
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
    });

    // Create info window instance
    infoWindowRef.current = new google.maps.InfoWindow();

    // Map click handler - always enabled
    mapInstanceRef.current.addListener('click', (e: google.maps.MapMouseEvent) => {
      const handler = onMapClickRef.current;
      if (e.latLng && handler) {
        handler(e.latLng.lat(), e.latLng.lng());
      }
    });
  }, [isLoaded, center, zoom, onMapClick, theme]);

  // Update center when it changes
  useEffect(() => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.panTo(center);
      mapInstanceRef.current.setZoom(zoom);
    }
  }, [center, zoom]);

  // Update map theme on toggle
  useEffect(() => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setOptions({
        styles:
          theme === 'dark'
            ? [
              { elementType: 'geometry', stylers: [{ color: '#1f2937' }] },
              { elementType: 'labels.text.stroke', stylers: [{ color: '#111827' }] },
              { elementType: 'labels.text.fill', stylers: [{ color: '#9ca3af' }] },
              { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#374151' }] },
              { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#111827' }] },
              { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#9ca3af' }] },
              { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#1d4ed8' }] },
              { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#1f2937' }] },
              { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#9ca3af' }] },
              { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#1f2937' }] },
            ]
            : [
              {
                featureType: 'water',
                elementType: 'geometry',
                stylers: [{ color: '#a3d5ff' }],
              },
              {
                featureType: 'landscape',
                elementType: 'geometry',
                stylers: [{ color: '#f5f5f5' }],
              },
              {
                featureType: 'road',
                elementType: 'geometry',
                stylers: [{ color: '#ffffff' }],
              },
              {
                featureType: 'poi',
                elementType: 'geometry',
                stylers: [{ color: '#e8f4e8' }],
              },
            ],
      });
    }
  }, [theme]);

  // Toggle map interactions while reporting
  useEffect(() => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setOptions({
        draggable: !isReportMode,
        zoomControl: !isReportMode,
        scrollwheel: !isReportMode,
        disableDoubleClickZoom: isReportMode,
      });
    }
  }, [isReportMode]);

  // Update hotspot markers with InfoWindow popups
  useEffect(() => {
    if (!mapInstanceRef.current || !isLoaded) return;

    // Clear existing markers
    markersRef.current.forEach((marker) => marker.setMap(null));
    markersRef.current.clear();

    // Add new markers
    hotspots.forEach((hotspot) => {
      // Further decreased scale for cleaner look
      const markerScale = Math.min(12, 4 + Math.sqrt(Math.max(0, hotspot.reportCount)) * 1.2);
      const marker = new google.maps.Marker({
        position: { lat: hotspot.latitude, lng: hotspot.longitude },
        map: mapInstanceRef.current,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: markerScale,
          fillColor: severityColors[hotspot.severity],
          fillOpacity: 0.8,
          strokeColor: '#ffffff',
          strokeWeight: 2,
        },
        title: `Water Level: ${hotspot.waterLevel}cm`,
      });

      // Create popup content
      const contentString = `
        <div style="padding: 12px; max-width: 280px; font-family: system-ui, sans-serif;">
          <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
            <div style="width: 12px; height: 12px; border-radius: 50%; background: ${severityColors[hotspot.severity]};"></div>
            <span style="font-weight: 600; font-size: 14px; color: ${severityColors[hotspot.severity]};">
              ${severityLabels[hotspot.severity]}
            </span>
          </div>
          <h3 style="font-size: 16px; font-weight: 700; margin: 0 0 12px 0; color: #1a1a1a;">
            Water Level: ${hotspot.waterLevel}cm
          </h3>
          <div style="display: grid; gap: 8px; font-size: 13px; color: #666;">
            <div style="display: flex; justify-content: space-between;">
              <span>Reports:</span>
              <span style="font-weight: 600; color: #1a1a1a;">${hotspot.reportCount}</span>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>Reported:</span>
              <span style="font-weight: 600; color: #1a1a1a;">${new Date(hotspot.reportedAt).toLocaleString()}</span>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>Coordinates:</span>
              <span style="font-weight: 600; color: #1a1a1a;">${hotspot.latitude.toFixed(4)}, ${hotspot.longitude.toFixed(4)}</span>
            </div>
             ${
        // @ts-ignore
        hotspot.reporterName ? `
                <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid #eee;">
                    <div style="display: flex; justify-content: space-between;">
                        <span>Verified by:</span>
                        <span style="font-weight: 600; color: #1a1a1a;">${
          // @ts-ignore
          hotspot.reporterName}</span>
                    </div>
                    ${
          // @ts-ignore
          hotspot.phoneNumber ? `
                    <div style="display: flex; justify-content: space-between; margin-top: 4px;">
                        <span>Contact:</span>
                        <a href="tel:${
            // @ts-ignore
            hotspot.phoneNumber}" style="font-weight: 600; color: #0ea5e9; text-decoration: none;">${
            // @ts-ignore
            hotspot.phoneNumber}</a>
                    </div>
                    ` : ''}
                </div>
                ` : ''
        }
          </div>
        </div>
      `;

      // @ts-ignore
      marker._contentString = contentString;

      marker.addListener('click', () => {
        if (infoWindowRef.current && mapInstanceRef.current) {
          infoWindowRef.current.setContent(contentString);
          infoWindowRef.current.open(mapInstanceRef.current, marker);
        }
        if (onHotspotClick) {
          onHotspotClick(hotspot);
        }
      });

      markersRef.current.set(hotspot.id, marker);
    });
  }, [hotspots, isLoaded, onHotspotClick]);

  // Effect to handle selectedHotspot prop changes
  useEffect(() => {
    if (!selectedHotspot || !mapInstanceRef.current || !infoWindowRef.current) return;

    const marker = markersRef.current.get(selectedHotspot.id);
    if (marker) {
      // @ts-ignore
      const content = marker._contentString;
      if (content) {
        infoWindowRef.current.setContent(content);
        infoWindowRef.current.open(mapInstanceRef.current, marker);
      }
    }
  }, [selectedHotspot, hotspots]);

  // Update CCTV flow vectors
  useEffect(() => {
    if (!mapInstanceRef.current || !isLoaded || !showFlowVectors) {
      // Clear flow markers if disabled
      if (!showFlowVectors) {
        flowMarkersRef.current.forEach((marker) => marker.setMap(null));
        flowMarkersRef.current = [];
        flowLinesRef.current.forEach((line) => line.setMap(null));
        flowLinesRef.current = [];
      }
      return;
    }

    // Clear existing flow markers
    flowMarkersRef.current.forEach((marker) => marker.setMap(null));
    flowMarkersRef.current = [];
    flowLinesRef.current.forEach((line) => line.setMap(null));
    flowLinesRef.current = [];

    // Add flow vector markers
    cctvFlowData.forEach((flow) => {
      // Calculate end point of arrow based on direction and magnitude
      const arrowLength = (flow.magnitude / 100) * 0.001; // Scale magnitude to map distance
      const directionRad = (flow.direction * Math.PI) / 180; // Convert to radians

      const endLat = flow.latitude + arrowLength * Math.cos(directionRad);
      const endLng = flow.longitude + arrowLength * Math.sin(directionRad);

      // Create polyline for flow vector
      const flowLine = new google.maps.Polyline({
        path: [
          { lat: flow.latitude, lng: flow.longitude },
          { lat: endLat, lng: endLng },
        ],
        geodesic: true,
        strokeColor: getFlowColor(flow.magnitude),
        strokeOpacity: 0.8,
        strokeWeight: Math.max(2, flow.magnitude / 20),
        map: mapInstanceRef.current,
      });

      // Create arrowhead marker at the end
      const arrowMarker = new google.maps.Marker({
        position: { lat: endLat, lng: endLng },
        map: mapInstanceRef.current,
        icon: {
          path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
          scale: 4,
          rotation: flow.direction,
          fillColor: getFlowColor(flow.magnitude),
          fillOpacity: 0.8,
          strokeColor: '#ffffff',
          strokeWeight: 1,
        },
        title: `Flow: ${flow.magnitude.toFixed(1)} @ ${flow.direction.toFixed(0)}°`,
      });

      // Create info window content for flow data
      const flowContentString = `
        <div style="padding: 12px; max-width: 280px; font-family: system-ui, sans-serif;">
          <h3 style="font-size: 16px; font-weight: 700; margin: 0 0 12px 0; color: #1a1a1a;">
            CCTV Flow Detection
          </h3>
          ${flow.videoUrl ? `
            <video
              controls
              preload="metadata"
              style="width: 100%; border-radius: 8px; margin-bottom: 10px; background: #000;"
            >
              <source src="${flow.videoUrl}" type="video/mp4" />
              Your browser does not support the video tag.
            </video>
          ` : ''}
          <div style="display: grid; gap: 8px; font-size: 13px; color: #666;">
            <div style="display: flex; justify-content: space-between;">
              <span>Location:</span>
              <span style="font-weight: 600; color: #1a1a1a;">${flow.cctvLocation}</span>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>Direction:</span>
              <span style="font-weight: 600; color: #1a1a1a;">${flow.direction.toFixed(0)}°</span>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>Magnitude:</span>
              <span style="font-weight: 600; color: #1a1a1a;">${flow.magnitude.toFixed(1)}</span>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>Confidence:</span>
              <span style="font-weight: 600; color: #1a1a1a;">${((flow.confidence || 0) * 100).toFixed(0)}%</span>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>Time:</span>
              <span style="font-weight: 600; color: #1a1a1a;">${new Date(flow.timestamp).toLocaleString()}</span>
            </div>
          </div>
        </div>
      `;

      // Add click listener to show flow info
      arrowMarker.addListener('click', () => {
        if (infoWindowRef.current && mapInstanceRef.current) {
          infoWindowRef.current.setContent(flowContentString);
          infoWindowRef.current.open(mapInstanceRef.current, arrowMarker);
        }
      });

      flowMarkersRef.current.push(arrowMarker);
      flowLinesRef.current.push(flowLine);
    });
  }, [cctvFlowData, isLoaded, showFlowVectors]);


  // Update selected location marker
  useEffect(() => {
    if (!mapInstanceRef.current || !isLoaded) return;

    if (selectedMarkerRef.current) {
      selectedMarkerRef.current.setMap(null);
    }

    if (selectedLocation) {
      selectedMarkerRef.current = new google.maps.Marker({
        position: selectedLocation,
        map: mapInstanceRef.current,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 15,
          fillColor: '#0ea5e9',
          fillOpacity: 0.9,
          strokeColor: '#ffffff',
          strokeWeight: 3,
        },
        animation: google.maps.Animation.BOUNCE,
      });
    }
  }, [selectedLocation, isLoaded]);

  if (!apiKey) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-muted rounded-lg">
        <p className="text-muted-foreground">Please provide a Google Maps API key</p>
      </div>
    );
  }

  return (
    <div ref={mapRef} className="w-full h-full rounded-lg overflow-hidden" />
  );
};

export default GoogleMap;
