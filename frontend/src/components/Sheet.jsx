import { Drawer } from "vaul";

// A bottom sheet for small screens: drag down or tap outside to close. Content mounts only while open.
export default function Sheet({ open, onOpenChange, title, description, children }) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-ink/40" />
        <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-w-lg flex-col rounded-t-[14px] border border-b-0 border-line bg-paper px-5 pb-6 pt-3 outline-none">
          <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-line" aria-hidden="true" />
          <Drawer.Title className="font-display text-xl font-semibold text-ink">{title}</Drawer.Title>
          <Drawer.Description className="text-[13px] text-ink-3">{description}</Drawer.Description>
          <div className="mt-4 space-y-4">{children}</div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
