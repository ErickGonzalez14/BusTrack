export const CHIRIQUI_TRAFFIC_DISTRICTS = [
  {
    id: "alanje", name: "Alanje",
    origin: "Alanje", destination: "El Tejar",
  },
  {
    id: "baru", name: "Barú",
    origin: "Puerto Armuelles", destination: "El Palmar",
  },
  {
    id: "boqueron", name: "Boquerón",
    origin: "Boquerón", destination: "Bágala",
  },
  {
    id: "boquete", name: "Boquete",
    origin: "Bajo Boquete", destination: "Alto Boquete",
  },
  {
    id: "bugaba", name: "Bugaba",
    origin: "La Concepción", destination: "Sortová",
  },
  {
    id: "david", name: "David",
    origin: "David", destination: "San Pablo Viejo",
  },
  {
    id: "dolega", name: "Dolega",
    origin: "Dolega", destination: "Los Algarrobos",
  },
  {
    id: "gualaca", name: "Gualaca",
    origin: "Gualaca", destination: "Los Ángeles",
  },
  {
    id: "remedios", name: "Remedios",
    origin: "Remedios", destination: "El Nancito",
  },
  {
    id: "renacimiento", name: "Renacimiento",
    origin: "Río Sereno", destination: "Monte Lirio",
  },
  {
    id: "san-felix", name: "San Félix",
    origin: "Las Lajas", destination: "San Félix",
  },
  {
    id: "san-lorenzo", name: "San Lorenzo",
    origin: "Horconcitos", destination: "Boca Chica",
  },
  {
    id: "tierras-altas", name: "Tierras Altas",
    origin: "Volcán", destination: "Cerro Punta",
  },
  {
    id: "tole", name: "Tolé",
    origin: "Tolé", destination: "Veladero",
  },
] as const;

export type TrafficDistrict = typeof CHIRIQUI_TRAFFIC_DISTRICTS[number];
export type TrafficForecastHour = {hour: number; minutes: number | null};
