/* eslint-disable max-len, require-jsdoc */
import type {Firestore} from "firebase-admin/firestore";
import {CHIRIQUI_TRAFFIC_DISTRICTS} from "../shared/chiriquiTrafficDistricts";
import type {TrafficDistrict, TrafficForecastHour} from "../shared/chiriquiTrafficDistricts";

const DAY_MS = 86_400_000;
const PANAMA_OFFSET_MS = 5 * 60 * 60 * 1000;
const HOURS = [7, 12, 17, 20];
const REQUESTS_PER_FORECAST = HOURS.length;
const GLOBAL_DAILY_REQUESTS = 72;
// Each user could previously trigger up to 36 Google requests across three forecasts.
const USER_DAILY_FORECASTS = 9;

function minutes(duration: unknown) {
  if (typeof duration !== "string" || !/^\d+(\.\d+)?s$/.test(duration)) return null;
  const seconds = Number(duration.slice(0, -1));
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds / 60) : null;
}

async function estimate(
  key: string, date: string, hour: number, district: TrafficDistrict,
): Promise<TrafficForecastHour> {
  const unavailable = {hour, minutes: null};
  const departure = new Date(`${date}T${String(hour).padStart(2, "0")}:00:00-05:00`);
  const address = (place: string) =>
    [place, ...(place === district.name ? [] : [district.name]), "Chiriquí", "Panamá"].join(", ");
  try {
    const response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      signal: AbortSignal.timeout(15_000),
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "routes.duration,fallbackInfo.routingMode",
      },
      body: JSON.stringify({
        origin: {address: address(district.origin)},
        destination: {address: address(district.destination)},
        travelMode: "DRIVE",
        routingPreference: "TRAFFIC_AWARE_OPTIMAL",
        trafficModel: "BEST_GUESS",
        regionCode: "pa",
        departureTime: departure.toISOString(),
      }),
    });
    if (!response.ok) {
      console.warn("Google Routes forecast failed", response.status);
      return unavailable;
    }
    const result = await response.json() as {
      routes?: {duration?: string}[];
      fallbackInfo?: {routingMode?: string};
    };
    if (result.fallbackInfo?.routingMode === "FALLBACK_TRAFFIC_UNAWARE") return unavailable;
    return {hour, minutes: minutes(result.routes?.[0]?.duration)};
  } catch (error) {
    console.warn("Google Routes forecast unavailable", (error as Error).name);
    return unavailable;
  }
}

export async function trafficForecast(db: Firestore, uid: string, date: unknown, districtId?: unknown) {
  const panamaNow = Date.now() - PANAMA_OFFSET_MS;
  const isoDate = (daysAhead: number) =>
    new Date(panamaNow + daysAhead * DAY_MS).toISOString().slice(0, 10);
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      date < isoDate(1) || date > isoDate(14)) {
    return {status: 400, body: {error: "Elige un día futuro del calendario."}};
  }

  // App versions that predate the selector still request the forecast by date alone.
  const district = CHIRIQUI_TRAFFIC_DISTRICTS.find(({id}) => id === (districtId === undefined ? "david" : districtId));
  if (!district) {
    return {status: 400, body: {error: "Elige un distrito de Chiriquí."}};
  }

  const key = process.env.GOOGLE_ROUTES_TRAFFIC_API_KEY?.trim();
  if (!key) return {status: 503, body: {error: "El pronóstico de tráfico aún no está habilitado."}};

  const daily = db.collection("trafficUsage").doc(isoDate(0));
  const personal = daily.collection("users").doc(uid);
  const limitError = await db.runTransaction(async (transaction) => {
    const [globalUsage, userUsage] = await transaction.getAll(daily, personal);
    const requests = (globalUsage.get("requests") as number | undefined) ?? 0;
    const queries = (userUsage.get("queries") as number | undefined) ?? 0;
    if (queries >= USER_DAILY_FORECASTS) {
      return `Ya usaste tus ${USER_DAILY_FORECASTS} consultas de tráfico de hoy. Podrás consultar de nuevo a medianoche, hora de Panamá.`;
    }
    if (requests + REQUESTS_PER_FORECAST > GLOBAL_DAILY_REQUESTS) {
      return "Se agotaron las consultas de tráfico disponibles para la app hoy. Vuelve a intentarlo a partir de medianoche, hora de Panamá.";
    }
    transaction.set(daily, {requests: requests + REQUESTS_PER_FORECAST});
    transaction.set(personal, {queries: queries + 1});
    return null;
  });
  if (limitError) {
    return {status: 429, body: {error: limitError}};
  }

  const hours = await Promise.all(HOURS.map((hour) => estimate(key, date, hour, district)));
  if (hours.every(({minutes}) => minutes === null)) {
    return {status: 502, body: {error: "Google Maps no devolvió un pronóstico para este distrito y día."}};
  }
  if (districtId === undefined) {
    return {status: 200, body: {date, corridors: [{label: district.name, hours}]}};
  }
  return {status: 200, body: {date, districtId: district.id, hours}};
}
