import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";

// Static route for the mockup: fixed points, no live data.
export default function RouteMap({ route }) {
  return (
    <div className="h-80 w-full overflow-hidden rounded-[10px] border border-line">
      <MapContainer
        bounds={[route.hubs[0].pos, route.buyer.pos]}
        boundsOptions={{ padding: [56, 64] }}
        scrollWheelZoom={false}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Polyline positions={route.done} pathOptions={{ color: "#0e5a3a", weight: 5 }} />
        <Polyline positions={route.todo} pathOptions={{ color: "#0e5a3a", weight: 4, dashArray: "8 8", opacity: 0.6 }} />
        {route.hubs.map((h) => (
          <CircleMarker key={h.name} center={h.pos} radius={8} pathOptions={{ color: "#0e5a3a", weight: 3, fillColor: "#ffffff", fillOpacity: 1 }}>
            <Tooltip permanent direction="top" offset={[0, -8]}>{h.name}</Tooltip>
          </CircleMarker>
        ))}
        <CircleMarker center={route.buyer.pos} radius={8} pathOptions={{ color: "#fff", weight: 3, fillColor: "#2f5d8a", fillOpacity: 1 }}>
          <Tooltip permanent direction="top" offset={[0, -8]}>Green Bowl, Banani</Tooltip>
        </CircleMarker>
        <CircleMarker center={route.van} radius={10} pathOptions={{ color: "#fff", weight: 3, fillColor: "#1e2b22", fillOpacity: 1 }}>
          <Tooltip permanent direction="bottom" offset={[0, 10]}>Van with 200 kg</Tooltip>
        </CircleMarker>
      </MapContainer>
    </div>
  );
}
