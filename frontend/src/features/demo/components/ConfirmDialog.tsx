import { ConfirmActionDialog } from "../../../shared/components/ConfirmActionDialog";

export interface DialogRequest {
  kind: "approve" | "reject" | "release" | "swap" | "add" | "resolve";
  title: string;
  body: string;
  confirmLabel: string;
  value?: string;
  otherId?: string;
}

export function ConfirmDialog({
  dialog,
  onConfirm,
  onCancel,
}: {
  dialog: DialogRequest;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <ConfirmActionDialog
      title={dialog.title}
      body={dialog.body}
      confirmLabel={dialog.confirmLabel}
      variant="dark"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
