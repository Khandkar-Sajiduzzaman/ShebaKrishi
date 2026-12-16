import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useLang } from "../i18n";
import { Button } from "./ui";

// A confirm step for actions that cannot be undone. Focus is trapped and Escape cancels.
export default function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, cancelLabel, onConfirm }) {
  const { t } = useLang();
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-40 bg-ink/40 transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <AlertDialog.Popup className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-[10px] border border-line bg-paper p-5 shadow-lg transition-[opacity,transform] duration-150 data-[ending-style]:scale-95 data-[starting-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0">
          <AlertDialog.Title className="font-display text-xl font-semibold text-ink">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-1.5 text-[15px] text-ink-2">{description}</AlertDialog.Description>
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialog.Close render={<Button variant="secondary" />}>{cancelLabel ?? t("cancel")}</AlertDialog.Close>
            <Button
              onClick={() => {
                onOpenChange(false);
                onConfirm();
              }}
            >
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
