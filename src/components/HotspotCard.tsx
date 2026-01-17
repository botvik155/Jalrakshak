import React from 'react';
import { MapPin, Droplets, AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Hotspot } from '@/types/hotspot';
import { cn } from '@/lib/utils';

interface HotspotCardProps {
  hotspot: Hotspot;
  isSelected?: boolean;
  onClick?: () => void;
}

const severityConfig = {
  low: {
    label: 'Low',
    className: 'bg-success/10 text-success border-success/20',
    icon: Droplets,
  },
  medium: {
    label: 'Medium',
    className: 'bg-warning/10 text-warning border-warning/20',
    icon: Droplets,
  },
  high: {
    label: 'High',
    className: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
    icon: AlertTriangle,
  },
  critical: {
    label: 'Critical',
    className: 'bg-destructive/10 text-destructive border-destructive/20',
    icon: AlertTriangle,
  },
};

const HotspotCard: React.FC<HotspotCardProps> = ({ hotspot, isSelected, onClick }) => {
  const config = severityConfig[hotspot.severity];
  const Icon = config.icon;

  const [locationName, setLocationName] = React.useState(hotspot.address || 'Loading location...');

  React.useEffect(() => {
    if (hotspot.address) {
      setLocationName(hotspot.address);
      return;
    }

    // Attempt reverse geocoding if address is missing
    if (typeof google !== 'undefined' && google.maps) {
      const geocoder = new google.maps.Geocoder();
      const latlng = { lat: hotspot.latitude, lng: hotspot.longitude };

      geocoder.geocode({ location: latlng }, (results, status) => {
        if (status === 'OK' && results && results[0]) {
          // Prioritize specific local areas over broad city names
          // Check for sublocality_level_1 (major area), sublocality, neighborhood, or route
          const preciseLocality = results.find(r => r.types.includes('sublocality_level_1'))?.formatted_address
            || results.find(r => r.types.includes('sublocality'))?.formatted_address
            || results.find(r => r.types.includes('neighborhood'))?.formatted_address
            || results.find(r => r.types.includes('route'))?.formatted_address
            || results.find(r => r.types.includes('locality'))?.formatted_address
            || results[0].formatted_address;

          // Clean up the address: remove ", New Delhi, Delhi ..." parts if they make it too long
          const shortName = preciseLocality.split(',')[0];
          setLocationName(shortName.length > 3 ? shortName : preciseLocality); // Use full if split is weirdly short
        } else {
          setLocationName('Unknown Location');
        }
      });
    } else {
      setLocationName('Unknown Location');
    }
  }, [hotspot.address, hotspot.latitude, hotspot.longitude]);

  return (
    <Card
      className={cn(
        'cursor-pointer transition-all duration-300 hover:scale-102 hover:shadow-hotspot animate-enter glass-card border-none',
        isSelected ? 'ring-2 ring-primary shadow-hotspot bg-white/10' : 'bg-transparent'
      )}
      onClick={onClick}
    >
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <MapPin className="h-4 w-4 text-primary" />
            <span className="truncate" title={locationName}>{locationName}</span>
          </CardTitle>
          <Badge variant="outline" className={cn('text-xs', config.className)}>
            <Icon className="h-3 w-3 mr-1" />
            {config.label}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Droplets className="h-4 w-4 text-primary" />
          <span>{hotspot.waterLevel} cm</span>
        </div>
      </CardContent>
    </Card>
  );
};

export default HotspotCard;
