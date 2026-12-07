"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";

import type { AccountDTO } from "@/application/movement/dto";

import { deleteAccount, type DeleteAccountState } from "../actions/delete-account.action";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./components/ui/alert-dialog";
import { Button } from "./components/ui/button";

interface DeleteAccountDialogProps {
  account: AccountDTO;
  onClose: () => void;
}

export function DeleteAccountDialog({ account, onClose }: DeleteAccountDialogProps) {
  const [open, setOpen] = useState(true);

  const close = () => {
    setOpen(false);
    onClose();
  };

  return (
    <AlertDialog open={open} onOpenChange={(nextOpen) => !nextOpen && close()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Eliminar cuenta</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div>
              <p>La {account.name} y todo lo que cuelga de ella se eliminarán definitivamente:</p>
              <ul className="my-2 list-disc pl-5">
                <li>Todos sus movimientos, de todos los meses y años.</li>
                {account.type === "personal" ? (
                  <>
                    <li>Sus configuraciones de ingreso regular, aportación y ahorro.</li>
                    <li>Su miembro.</li>
                  </>
                ) : null}
              </ul>
              <p>Los resúmenes históricos se recalcularán sin esos datos.</p>
              <p>Esta acción es irreversible: no existe forma de deshacerla.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <DeleteAccountFooter accountId={account.id} onClose={close} />
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DeleteAccountFooter({
  accountId,
  onClose,
}: {
  accountId: number;
  onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState(deleteAccount, {
    status: "idle",
  } satisfies DeleteAccountState);

  useEffect(() => {
    if (state.status === "success") {
      onClose();
      toast.success(state.message);
    }
    if (state.status === "error") {
      onClose();
      toast.error(state.message);
    }
  }, [state, onClose]);

  return (
    <AlertDialogFooter>
      <AlertDialogCancel disabled={isPending}>Cancelar</AlertDialogCancel>
      <form action={formAction} className="flex justify-end">
        <input type="hidden" name="accountId" value={accountId} />
        <Button type="submit" variant="destructive" disabled={isPending}>
          {isPending ? "Eliminando…" : "Eliminar"}
        </Button>
      </form>
    </AlertDialogFooter>
  );
}
