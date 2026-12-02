import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import * as Location from 'expo-location';
import { api } from '@/services/api';
import { useAuth } from './AuthContext';

interface Coordinates {
  latitude: number;
  longitude: number;
  speed: number | null;
  heading: number | null;
  accuracy: number | null;
}

interface LocationStatusContextType {
  isTracking: boolean;
  isSharing: boolean;
  setIsSharing: (share: boolean) => void;
  lastSyncTime: Date | null;
  errorMsg: string | null;
  syncNow: () => Promise<void>;
}

interface LocationContextType extends LocationStatusContextType {
  location: Coordinates | null;
}

const LocationStatusContext = createContext<LocationStatusContextType | undefined>(undefined);
const LocationCoordsContext = createContext<Coordinates | null>(null);

const LOCATION_SYNC_INTERVAL_MS = 15000;

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [isTracking, setIsTracking] = useState(false);
  const [isSharing, setIsSharing] = useState(true);
  const [location, setLocation] = useState<Coordinates | null>(null);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const locationSubRef = useRef<Location.LocationSubscription | null>(null);
  const lastSentRef = useRef<number>(0);

  const sendCoords = useCallback(async (coords: Coordinates) => {
    if (!api.isAuthenticated()) return;
    try {
      await api.sendLocation({
        latitude: coords.latitude,
        longitude: coords.longitude,
        speed: coords.speed,
        heading: coords.heading,
      });
      setLastSyncTime(new Date());
      setErrorMsg(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      console.warn('Location sync failed:', message);
    }
  }, []);

  const syncNow = useCallback(async () => {
    try {
      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const coords: Coordinates = {
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
        speed: current.coords.speed,
        heading: current.coords.heading,
        accuracy: current.coords.accuracy,
      };
      setLocation(coords);
      await sendCoords(coords);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to acquire location';
      setErrorMsg(message);
    }
  }, [sendCoords]);

  const stopTracking = useCallback(() => {
    if (locationSubRef.current) {
      locationSubRef.current.remove();
      locationSubRef.current = null;
    }
    setIsTracking(false);
  }, []);

  const startTracking = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setErrorMsg('Location permission was denied. Please allow location access to track deliveries.');
        return;
      }

      setIsTracking(true);

      locationSubRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 10000,
          distanceInterval: 15,
        },
        (loc) => {
          const coords: Coordinates = {
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
            speed: loc.coords.speed,
            heading: loc.coords.heading,
            accuracy: loc.coords.accuracy,
          };
          setLocation(coords);

          const now = Date.now();
          if (isSharing && now - lastSentRef.current >= LOCATION_SYNC_INTERVAL_MS) {
            lastSentRef.current = now;
            sendCoords(coords);
          }
        }
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error initializing GPS tracker';
      setErrorMsg(message);
    }
  }, [isSharing, sendCoords]);

  useEffect(() => {
    if (user && isSharing) {
      startTracking();
    } else {
      stopTracking();
    }

    return () => {
      stopTracking();
    };
  }, [user, isSharing, startTracking, stopTracking]);

  const statusValue = useMemo(
    () => ({
      isTracking,
      isSharing,
      setIsSharing,
      lastSyncTime,
      errorMsg,
      syncNow,
    }),
    [isTracking, isSharing, lastSyncTime, errorMsg, syncNow]
  );

  return (
    <LocationStatusContext.Provider value={statusValue}>
      <LocationCoordsContext.Provider value={location}>{children}</LocationCoordsContext.Provider>
    </LocationStatusContext.Provider>
  );
}

export function useLocationStatus(): LocationStatusContextType {
  const context = useContext(LocationStatusContext);
  if (!context) throw new Error('useLocationStatus must be used within LocationProvider');
  return context;
}

export function useLocationCoords(): Coordinates | null {
  return useContext(LocationCoordsContext);
}

export function useLocationTracker(): LocationContextType {
  const status = useLocationStatus();
  const location = useLocationCoords();
  return {
    ...status,
    location,
  };
}
