import { useState } from "react";
import { CircleMarker, MapContainer, TileLayer, useMapEvents } from "react-leaflet";
import { LocateFixed } from "lucide-react";
import "leaflet/dist/leaflet.css";
import { Button } from "./ui";
import { useLang } from "../i18n";

const BD = [[20.5, 88.0], [26.7, 92.7]]; // same box as the server accepts
const inside = ({ lat, lng }) => lat >= BD[0][0] && lat <= BD[1][0] && lng >= BD[0][1] && lng <= BD[1][1];
const DHAKA = [23.78, 90.4];

// Tap the map, or move it with the arrow keys and press Enter to drop the pin in the middle.
function Tap({ onPick }) {
  const map = useMapEvents({
    click: (e) => onPick(e.latlng),
    keydown: (e) => {
      if (e.originalEvent.key !== "Enter") return;
      e.originalEvent.preventDefault(); // Enter would send the form
      onPick(map.getCenter());
    },
  });
  return null;
}

export default function LocationPicker({ value, onChange }) {
  const { t } = useLang();
  const [map, setMap] = useState(null);
  const [note, setNote] = useState("");
  const [finding, setFinding] = useState(false);

  const pick = ({ lat, lng }) => {
    if (!inside({ lat, lng })) return setNote(t("reg.outside"));
    setNote("");
    onChange({ lat: +lat.toFixed(5), lng: +lng.toFixed(5) });
  };
  const locate = () => {
    if (!navigator.geolocation) return setNote(t("reg.noLocation"));
    setFinding(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const here = { lat: coords.latitude, lng: coords.longitude };
        setFinding(false);
        pick(here);
        if (inside(here)) map?.setView(here, 15);
      },
      () => {
        setFinding(false);
        setNote(t("reg.noLocation"));
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div>
      <Button type="button" variant="secondary" size="lg" className="w-full" onClick={locate} disabled={finding}>
        <LocateFixed size={20} aria-hidden="true" /> {finding ? t("reg.finding") : t("reg.useLocation")}
      </Button>
      <div className="mt-2 h-64 overflow-hidden rounded-2xl border-2 border-line" role="group" aria-label={t("reg.mapLabel")}>
        <MapContainer ref={setMap} center={DHAKA} zoom={10} minZoom={6} maxBounds={BD} scrollWheelZoom={false} style={{ height: "100%", width: "100%" }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <Tap onPick={pick} />
          {value && <CircleMarker center={value} radius={11} pathOptions={{ color: "#fff", weight: 4, fillColor: "#136a3a", fillOpacity: 1 }} />}
        </MapContainer>
      </div>
      <p role="status" className="mt-1 text-[13px] text-ink-2">{note || (value ? t("reg.placed") : t("reg.mapHint"))}</p>
    </div>
  );
}
