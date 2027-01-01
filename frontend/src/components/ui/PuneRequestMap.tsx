"use client";

import { useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from "react-leaflet";
import L from "leaflet";

// Colored marker icons using divIcon for distinct colors
const makeIcon = (color: string, label: string) =>
  L.divIcon({
    className: "custom-marker",
    html: `<div style="background:${color};width:24px;height:24px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:2px solid white;box-shadow:0 2px 4px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;">
      <span style="transform:rotate(45deg);color:white;font-size:10px;font-weight:bold;">${label}</span>
    </div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 24],
    popupAnchor: [0, -24],
  });

const ambulanceIcon = makeIcon("#2563EB", "A"); // BLUE
const patientIcon = makeIcon("#16A34A", "P"); // GREEN
const hospitalIcon = makeIcon("#DC2626", "H"); // RED

const PUNE_CENTER: [number, number] = [18.5204, 73.8567];

interface PuneRequestMapProps {
  mode: "picker" | "tracking";
  onSelectLocation?: (loc: { lat: number; lng: number; address?: string }) => void;
  pickupLocation?: { lat: number; lng: number } | null;
  ambulanceLocation?: { lat: number; lng: number } | null;
  hospitalLocation?: { lat: number; lng: number } | null;
  routePoints?: { lat: number; lng: number }[];
  height?: number;
}

function SmoothAmbulanceMarker({
  position,
  icon,
}: {
  position: { lat: number; lng: number };
  icon: L.DivIcon;
}) {
  const markerRef = useRef<L.Marker | null>(null);
  const animRef = useRef<number | null>(null);
  const currentPos = useRef({ lat: position.lat, lng: position.lng });

  useEffect(() => {
    const marker = markerRef.current;
    if (!marker) return;

    const target = { lat: position.lat, lng: position.lng };
    const start = { ...currentPos.current };
    const duration = 1000;
    const startTime = performance.now();

    function step(now: number) {
      const t = Math.min((now - startTime) / duration, 1);
      const lat = start.lat + (target.lat - start.lat) * t;
      const lng = start.lng + (target.lng - start.lng) * t;
      marker?.setLatLng([lat, lng]);
      currentPos.current = { lat, lng };
      if (t < 1) {
        animRef.current = requestAnimationFrame(step);
      }
    }
    animRef.current = requestAnimationFrame(step);
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [position.lat, position.lng]);

  return <Marker ref={markerRef as any} position={[position.lat, position.lng]} icon={icon} />;
}

function FitBounds({
  pickup,
  ambulance,
  hospital,
  route,
}: {
  pickup?: { lat: number; lng: number } | null;
  ambulance?: { lat: number; lng: number } | null;
  hospital?: { lat: number; lng: number } | null;
  route?: { lat: number; lng: number }[];
}) {
  const map = useMap();
  useEffect(() => {
    const pts: [number, number][] = [];
    if (pickup) pts.push([pickup.lat, pickup.lng]);
    if (ambulance) pts.push([ambulance.lat, ambulance.lng]);
    if (hospital) pts.push([hospital.lat, hospital.lng]);
    if (route) route.forEach((p) => pts.push([p.lat, p.lng]));
    if (pts.length > 1) {
      const bounds = L.latLngBounds(pts);
      map.fitBounds(bounds, { padding: [40, 40] });
    } else if (pts.length === 1) {
      map.setView(pts[0], 14);
    }
  }, [pickup, ambulance, hospital, route, map]);
  return null;
}

function ClickHandler({ onSelect }: { onSelect?: (loc: { lat: number; lng: number }) => void }) {
  const map = useMap();
  useEffect(() => {
    if (!onSelect) return;
    const handler = (e: L.LeafletMouseEvent) => {
      onSelect({ lat: e.latlng.lat, lng: e.latlng.lng });
    };
    map.on("click", handler);
    return () => {
      map.off("click", handler);
    };
  }, [map, onSelect]);
  return null;
}

function FlyTo({ position }: { position: { lat: number; lng: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (position) {
      map.flyTo([position.lat, position.lng], 15);
    }
  }, [position, map]);
  return null;
}

export default function PuneRequestMap(props: PuneRequestMapProps) {
  const {
    mode,
    onSelectLocation,
    pickupLocation,
    ambulanceLocation,
    hospitalLocation,
    routePoints,
    height = 400,
  } = props;

  const [pickerPin, setPickerPin] = useState<{ lat: number; lng: number } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [flyToPos, setFlyToPos] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    if (mode === "picker") {
      setPickerPin(null);
    }
  }, [mode]);

  // Debounced search with Pune bounding box via Nominatim
  useEffect(() => {
    if (mode !== "picker") return;
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setShowDropdown(false);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&countrycodes=in&viewbox=73.7,18.7,74.0,18.3&bounded=1&limit=5`
        );
        const data = await res.json();
        setSearchResults(data || []);
        setShowDropdown(true);
      } catch {
        setSearchResults([]);
        setShowDropdown(false);
      } finally {
        setSearchLoading(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery, mode]);

  const handleSelect = (loc: { lat: number; lng: number }) => {
    setPickerPin(loc);
    onSelectLocation?.(loc);
  };

  const handleSearchSelect = (r: any) => {
    const lat = parseFloat(r.lat);
    const lng = parseFloat(r.lon);
    setPickerPin({ lat, lng });
    setFlyToPos({ lat, lng });
    onSelectLocation?.({ lat, lng, address: r.display_name });
    setShowDropdown(false);
    setSearchQuery(r.display_name);
  };

  const routeLatLngs: [number, number][] = (routePoints || []).map((p) => [p.lat, p.lng]);

  let nearestIdx = 0;
  if (ambulanceLocation && routeLatLngs.length > 1) {
    let minDist = Infinity;
    for (let i = 0; i < routeLatLngs.length; i++) {
      const [lat, lng] = routeLatLngs[i];
      const d = Math.hypot(lat - ambulanceLocation.lat, lng - ambulanceLocation.lng);
      if (d < minDist) {
        minDist = d;
        nearestIdx = i;
      }
    }
  }

  const remainingRoute = routeLatLngs.slice(nearestIdx);
  const completedRoute = routeLatLngs.slice(0, nearestIdx + 1);

  return (
    <div style={{ height, width: "100%", borderRadius: 12, overflow: "hidden" }}>
      {mode === "picker" && (
        <div className="relative mb-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search area, landmark, or street in Pune..."
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {searchLoading && (
            <span className="absolute right-3 top-2.5 text-xs text-gray-500">Loading...</span>
          )}
          {showDropdown && searchResults.length > 0 && (
            <ul className="absolute z-50 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-auto mt-1">
              {searchResults.map((r) => (
                <li key={r.place_id}>
                  <button
                    type="button"
                    className="w-full text-left px-3 py-2 hover:bg-gray-100 text-sm"
                    onClick={() => handleSearchSelect(r)}
                  >
                    {r.display_name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <MapContainer
        center={PUNE_CENTER}
        zoom={12}
        style={{ height: "100%", width: "100%" }}
        scrollWheelZoom={true}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {mode === "picker" && <ClickHandler onSelect={handleSelect} />}
        {mode === "picker" && pickerPin && (
          <Marker position={[pickerPin.lat, pickerPin.lng]} icon={patientIcon}>
            <Popup>Pickup location</Popup>
          </Marker>
        )}
        {mode === "tracking" && (
          <>
            {pickupLocation && (
              <Marker position={[pickupLocation.lat, pickupLocation.lng]} icon={patientIcon}>
                <Popup>Pickup</Popup>
              </Marker>
            )}
            {ambulanceLocation && (
              <SmoothAmbulanceMarker position={ambulanceLocation} icon={ambulanceIcon} />
            )}
            {hospitalLocation && (
              <Marker position={[hospitalLocation.lat, hospitalLocation.lng]} icon={hospitalIcon}>
                <Popup>Hospital</Popup>
              </Marker>
            )}
            {completedRoute.length > 1 && (
              <Polyline positions={completedRoute} color="gray" weight={4} opacity={0.4} dashArray="4, 6" />
            )}
            {remainingRoute.length > 1 && (
              <Polyline positions={remainingRoute} color="#2563EB" weight={5} opacity={0.8} />
            )}
            <FitBounds
              pickup={pickupLocation}
              ambulance={ambulanceLocation}
              hospital={hospitalLocation}
              route={routePoints}
            />
          </>
        )}
        <FlyTo position={flyToPos} />
      </MapContainer>
    </div>
  );
}