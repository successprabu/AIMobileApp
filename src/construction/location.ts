/**
 * The phone's location for attendance proof. Asked only when attendance is saved; never tracked in the background.
 * Returns null when the person says no, location is off, or it takes too long (the save never waits on it).
 */
import * as Location from "expo-location";

export type Spot = { lat: number; lng: number; accuracyM?: number; takenAt: string };

const localIso = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

export async function currentSpot(timeoutMs = 10000): Promise<Spot | null> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return null;
    const pos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((done) => setTimeout(() => done(null), timeoutMs)),
    ]);
    const p = pos ?? (await Location.getLastKnownPositionAsync({ maxAge: 10 * 60000 }));
    if (!p) return null;
    return {
      lat: Math.round(p.coords.latitude * 1e6) / 1e6,
      lng: Math.round(p.coords.longitude * 1e6) / 1e6,
      accuracyM: p.coords.accuracy != null ? Math.round(p.coords.accuracy) : undefined,
      // India time without a zone, as the API stores times.
      takenAt: localIso(new Date(p.timestamp)),
    };
  } catch {
    return null;
  }
}

/** "350 m" / "2.4 km" */
export const distanceText = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`);
