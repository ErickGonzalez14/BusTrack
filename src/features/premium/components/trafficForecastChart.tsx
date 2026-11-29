import { CHIRIQUI_TRAFFIC_DISTRICTS } from "@/functions/shared/chiriquiTrafficDistricts";
import type { TrafficDistrict, TrafficForecastHour } from "@/functions/shared/chiriquiTrafficDistricts";
import { authenticatedBackendRequest } from "@/src/features/premium/data/premiumSync.service";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";

const dayLabel = new Intl.DateTimeFormat("es-PA", {
  weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
});

function forecastDates() {
  const panamaNow = Date.now() - 5 * 60 * 60 * 1000;
  return Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(panamaNow + (7 + offset) * 86_400_000);
    return { value: date.toISOString().slice(0, 10), label: dayLabel.format(date) };
  });
}

export default function TrafficForecastChart() {
  const [district, setDistrict] = useState<TrafficDistrict | null>(null);
  const [districtsOpen, setDistrictsOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [hours, setHours] = useState<TrafficForecastHour[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);
  const dates = forecastDates();
  const scale = Math.max(1, ...hours.map(({ minutes }) => minutes ?? 0));

  function selectDistrict(nextDistrict: TrafficDistrict) {
    if (pending.current) return;
    setDistrictsOpen(false);
    if (nextDistrict.id === district?.id) return;
    setDistrict(nextDistrict);
    setSelectedDate(null);
    setHours([]);
    setError(null);
  }

  async function selectDay(date: string) {
    if (!district || pending.current || (date === selectedDate && hours.length)) return;
    pending.current = true;
    setSelectedDate(date);
    setLoading(true);
    setError(null);
    setHours([]);
    try {
      const forecast = await authenticatedBackendRequest("/premium/traffic-forecast", {
        date, districtId: district.id,
      });
      if (forecast.date !== date || forecast.districtId !== district.id ||
        !Array.isArray(forecast.hours) || !forecast.hours.length) {
        throw new Error("No recibimos el pronóstico para este distrito y día.");
      }
      setHours(forecast.hours);
    } catch (reason) {
      const message = (reason as Error).message;
      setError(message === "Ruta no encontrada"
        ? "El pronóstico aún no está disponible en el servidor."
        : message);
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Predicción de tráfico en Chiriquí</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={district ? `Cambiar distrito. Distrito seleccionado: ${district.name}` : "Elige un distrito"}
        accessibilityState={{ expanded: districtsOpen, disabled: loading }}
        disabled={loading}
        onPress={() => setDistrictsOpen((open) => !open)}
        style={[styles.option, styles.districtSelector]}
      >
        <Text style={styles.heading}>{district?.name ?? "Elige un distrito"}</Text>
        <Text style={styles.body}>{districtsOpen ? "Cerrar" : district ? "Cambiar" : "Ver distritos"}</Text>
      </Pressable>
      {districtsOpen && (
        <View style={styles.districts}>
          {CHIRIQUI_TRAFFIC_DISTRICTS.map((option) => (
            <Pressable
              key={option.id}
              accessibilityRole="button"
              accessibilityState={{ selected: option.id === district?.id }}
              onPress={() => selectDistrict(option)}
              style={[styles.option, option.id === district?.id && styles.selectedOption]}
            >
              <Text style={[styles.body, option.id === district?.id && styles.selectedText]}>{option.name}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {district && !districtsOpen && (
        <>
          <Text style={styles.body}>Elige un día. Horarios de Panamá.</Text>
          <ScrollView horizontal contentContainerStyle={styles.days}>
            {dates.map(({ value, label }) => (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityState={{ selected: value === selectedDate, disabled: loading }}
                disabled={loading}
                onPress={() => void selectDay(value)}
                style={[styles.option, value === selectedDate && styles.selectedOption]}
              >
                <Text style={[styles.body, value === selectedDate && styles.selectedText]}>{label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      )}
      {loading && <ActivityIndicator accessibilityLabel="Consultando el pronóstico" />}
      {!districtsOpen && error && <Text accessibilityLiveRegion="polite" style={styles.body}>{error}</Text>}
      {district && !districtsOpen && hours.length > 0 && (
        <View style={styles.results}>
          <Text accessibilityRole="header" style={styles.heading}>{district.name}</Text>
          <Text style={styles.body}>Tiempo estimado en carro para un trayecto de referencia dentro del distrito (min).</Text>
          <View style={styles.chart}>
            {hours.map(({ hour, minutes }) => {
              const time = `${String(hour).padStart(2, "0")}:00`;
              return (
                <View key={hour} style={styles.column} accessible
                  accessibilityLabel={`${time}: ${minutes === null ? "sin pronóstico" : `${minutes} minutos`}`}>
                  <Text style={styles.body}>{minutes ?? "—"}</Text>
                  <View style={styles.track}>
                    {minutes !== null && (
                      <View style={[styles.bar, { height: 52 * minutes / scale }]} />
                    )}
                  </View>
                  <Text style={styles.body}>{time}</Text>
                </View>
              );
            })}
          </View>
          <Text style={styles.attribution}>Google Maps</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  card: { backgroundColor: theme.surface.background, borderRadius: 18, padding: 16, marginBottom: 20, gap: 10 },
  title: { color: theme.text.Body, fontFamily: theme.fonts.heavy, fontSize: 19 },
  body: { color: theme.text.Body, fontFamily: theme.fonts.regular, fontSize: 13 },
  days: { gap: 8 },
  districts: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: { minHeight: 44, paddingHorizontal: 12, justifyContent: "center", borderRadius: 8, backgroundColor: theme.surface.neutral },
  districtSelector: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  selectedOption: { backgroundColor: theme.surface.brand },
  selectedText: { color: "#fff", fontFamily: theme.fonts.heavy },
  results: { gap: 10, padding: 12, borderRadius: 10, backgroundColor: theme.surface.neutral },
  heading: { color: theme.text.Body, fontFamily: theme.fonts.heavy, fontSize: 14 },
  chart: { flexDirection: "row" },
  column: { flex: 1, alignItems: "center", gap: 3 },
  track: { height: 52, width: 22, justifyContent: "flex-end" },
  bar: { backgroundColor: theme.surface.brand, borderRadius: 4 },
  attribution: { alignSelf: "flex-end", fontSize: 12, color: "#1F1F1F", backgroundColor: "#fff", paddingHorizontal: 4 },
}));
