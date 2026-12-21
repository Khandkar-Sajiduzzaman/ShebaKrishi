import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { useLang } from "../i18n";

// Route points and van load come from the order: demo JSON in the demo, live data otherwise.
export default function RouteMap({ route, kg }) {
  const { t, d, num } = useLang();
  return (
    <div className="h-80 w-full overflow-hidden rounded-2xl border border-line">
      <MapContainer
        bounds={[...route.hubs.map((h) => h.pos), route.buyer.pos]}
        boundsOptions={{ padding: [56, 64] }}
        scrollWheelZoom={false}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Polyline positions={route.done} pathOptions={{ color: "#136a3a", weight: 5 }} />
        <Polyline positions={route.todo} pathOptions={{ color: "#136a3a", weight: 4, dashArray: "8 8", opacity: 0.6 }} />
        {route.hubs.map((h) => (
          <CircleMarker key={h.name} center={h.pos} radius={8} pathOptions={{ color: "#136a3a", weight: 3, fillColor: "#ffffff", fillOpacity: 1 }}>
            <Tooltip permanent direction="top" offset={[0, -8]}>{d(h.name)}</Tooltip>
          </CircleMarker>
        ))}
        <CircleMarker center={route.buyer.pos} radius={8} pathOptions={{ color: "#fff", weight: 3, fillColor: "#2b5f93", fillOpacity: 1 }}>
          <Tooltip permanent direction="top" offset={[0, -8]}>{d(route.buyer.name)}</Tooltip>
        </CircleMarker>
        <CircleMarker center={route.van} radius={10} pathOptions={{ color: "#fff", weight: 3, fillColor: "#16251b", fillOpacity: 1 }}>
          <Tooltip permanent direction="bottom" offset={[0, 10]}>{t("map.van", { kg: num(kg) })}</Tooltip>
        </CircleMarker>
      </MapContainer>
    </div>
  );
}
