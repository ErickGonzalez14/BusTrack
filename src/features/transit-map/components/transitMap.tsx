import BusinessProMarker from "@/src/features/business/components/businessProMarker";
import { darkMapStyle, defaultMapStyle } from "@/src/features/transit-map/domain/mapAppearance";
import { Stop } from "@/src/features/transit-map/domain/stop.type";
import {
  Coordinate,
  GooglePlace,
  RouteRecommendation,
} from "@/src/features/transit-map/domain/transport.type";
import {
  isValidCoordinate,
  normalizeCoordinate,
} from "@/src/features/transit-map/domain/mapRouting";
import { BusinessListing } from "@/src/features/business/data/businessDirectory";
import { RefObject, useMemo, useState } from "react";
import { Image, type ImageSourcePropType } from "react-native";
import MapView, {
  Marker,
  PoiClickEvent,
  Polyline,
  PROVIDER_GOOGLE,
} from "react-native-maps";
import { StyleSheet, useUnistyles } from "react-native-unistyles";

type TransitMapProps = {
  mapRef: RefObject<MapView | null>;
  stops: Stop[];
  selectedPlace: GooglePlace | null;
  displayedRoute: RouteRecommendation | null;
  routeCoordinates: Coordinate[];
  simulatedPassenger: { coordinate: Coordinate; isWalking: boolean } | null;
  trackedBuses: {
    busId: string;
    coordinate: Coordinate;
    licensePlate: string;
    simulated?: boolean;
  }[];
  defaultLocation: Coordinate;
  proBusinesses?: BusinessListing[];
  onPoiClick: (event: PoiClickEvent) => void;
  onMapPress: () => void;
  onUserLocationChange: (coordinate: Coordinate) => void;
  onProBusinessPress?: (business: BusinessListing) => void;
  onMapReady?: () => void;
};

function TransitImageMarker({
  coordinate,
  title,
  description,
  source,
  zIndex,
}: {
  coordinate: Coordinate;
  title: string;
  description: string;
  source: ImageSourcePropType;
  zIndex: number;
}) {
  const [imageLoaded, setImageLoaded] = useState(false);

  return (
    <Marker
      coordinate={coordinate}
      title={title}
      description={description}
      zIndex={zIndex}
      tracksViewChanges={!imageLoaded}
    >
      <Image
        source={source}
        style={styles.markerIcon}
        resizeMode="contain"
        fadeDuration={0}
        onLoadEnd={() => setImageLoaded(true)}
      />
    </Marker>
  );
}

export default function TransitMap({
  mapRef,
  stops,
  selectedPlace,
  displayedRoute,
  routeCoordinates,
  simulatedPassenger,
  trackedBuses,
  defaultLocation,
  proBusinesses = [],
  onPoiClick,
  onMapPress,
  onUserLocationChange,
  onProBusinessPress,
  onMapReady,
}: TransitMapProps) {
  const { theme, rt } = useUnistyles();
  const validStops = useMemo(
    () => stops.filter((stop) => isValidCoordinate(stop.adress)),
    [stops],
  );

  return (
    <MapView
      ref={mapRef}
      style={styles.map}
      provider={PROVIDER_GOOGLE}
      customMapStyle={rt.themeName === "dark" ? darkMapStyle : defaultMapStyle}
      showsUserLocation
      showsMyLocationButton={false}
      onPoiClick={onPoiClick}
      onPress={onMapPress}
      onMapReady={onMapReady}
      onUserLocationChange={(event) => {
        const coordinate = normalizeCoordinate(event.nativeEvent.coordinate);
        if (coordinate) onUserLocationChange(coordinate);
      }}
      initialRegion={{
        latitude: validStops[0]?.adress.latitude ?? defaultLocation.latitude,
        longitude: validStops[0]?.adress.longitude ?? defaultLocation.longitude,
        latitudeDelta: 0.08,
        longitudeDelta: 0.08,
      }}
    >
      {displayedRoute && routeCoordinates.length >= 2 && (
        <Polyline
          coordinates={routeCoordinates}
          strokeColor={
            displayedRoute.direction === "outbound" ? "#1473E6" : "#F57C00"
          }
          strokeWidth={6}
          lineCap="round"
          lineJoin="round"
          zIndex={2}
        />
      )}

      {validStops.map((stop) => {
        const stopId = stop.id.trim();
        const isBoardingStop =
          displayedRoute?.boardingStop.id.trim() === stopId;
        const isDestinationStop =
          displayedRoute?.destinationStop.id.trim() === stopId;
        const stopRole = isBoardingStop
          ? "boarding"
          : isDestinationStop
            ? "destination"
            : "regular";

        if (isBoardingStop || isDestinationStop) {
          return (
            <Marker
              key={`${stop.id}:${stopRole}`}
              coordinate={stop.adress}
              title={`${isBoardingStop ? "SUBE" : "BAJA"} · ${stop.name}`}
              description={
                isBoardingStop ? "Parada para abordar" : "Parada para bajar"
              }
              pinColor={isBoardingStop ? "#1473E6" : "#F57C00"}
              zIndex={5}
            />
          );
        }

        return (
          <Marker
            key={stop.id}
            coordinate={stop.adress}
            title={stop.name}
            description={stop.city}
            pinColor="#0B86C3"
          />
        );
      })}

      {/* ── Pins de negocios Pro ─────────────────────────── */}
      {proBusinesses.map((biz) => (
        <BusinessProMarker
          key={`${biz.id}:${biz.logoUrl ?? ""}`}
          business={biz}
          onPress={(b) => onProBusinessPress?.(b)}
        />
      ))}

      {selectedPlace && isValidCoordinate(selectedPlace.coordinate) && (
        <Marker
          coordinate={selectedPlace.coordinate}
          title={selectedPlace.name}
          description={selectedPlace.address}
          pinColor={theme.surface.contrast}
        />
      )}

      {trackedBuses.map((bus) => (
        <TransitImageMarker
          key={`live-${bus.busId}`}
          coordinate={bus.coordinate}
          title={bus.licensePlate}
          description={bus.busId === displayedRoute?.bus?.id
            ? `${bus.simulated ? "Simulación" : "Bus en vivo"} · ${displayedRoute.route.name}`
            : bus.simulated ? "Simulación" : "Bus en vivo"}
          source={require("@/assets/images/busTrackPin.png")}
          zIndex={11}
        />
      ))}

      {simulatedPassenger && (
        <TransitImageMarker
          key={simulatedPassenger.isWalking ? "passenger-walking" : "passenger-waiting"}
          coordinate={simulatedPassenger.coordinate}
          title="Pasajero simulado"
          description={simulatedPassenger.isWalking ? "Caminando hacia la parada" : "En la parada"}
          source={simulatedPassenger.isWalking
            ? require("@/assets/images/walkingUser.png")
            : require("@/assets/images/user.png")}
          zIndex={10}
        />
      )}
    </MapView>
  );
}

const styles = StyleSheet.create((theme) => ({
  map: {
    width: "100%",
    height: "100%",
  },
  markerIcon: {
    width: 24,
    height: 30,
  },
  locationButton: {
    borderRadius: theme.size_rounded.full,
    backgroundColor: theme.surface.brand,
    padding: 5,
    position: "absolute",
    top: 70,
  },
}));
