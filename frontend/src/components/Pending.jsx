import { useLang } from "../i18n";
import { Button } from "./ui";

// What a live screen shows while its data loads, or when the server could not be reached.
export default function Pending({ error, onRetry }) {
  const { t } = useLang();
  if (!error) return <p role="status" className="mt-6 text-ink-3">{t("live.loading")}</p>;
  return (
    <div role="alert" className="mt-6">
      <p className="text-ink">{t("live.error")}</p>
      <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>
        {t("live.retry")}
      </Button>
    </div>
  );
}
