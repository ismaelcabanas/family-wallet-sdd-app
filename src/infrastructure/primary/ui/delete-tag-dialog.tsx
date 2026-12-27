"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";

import type { CatalogTagDTO } from "@/application/tag/dto";

import { deleteTag, type TagActionState } from "../actions/delete-tag.action";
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

interface DeleteTagDialogProps {
  tag: CatalogTagDTO;
  onClose: () => void;
}

export function DeleteTagDialog({ tag, onClose }: DeleteTagDialogProps) {
  const [open, setOpen] = useState(true);

  const close = () => {
    setOpen(false);
    onClose();
  };

  return (
    <AlertDialog open={open} onOpenChange={(nextOpen) => !nextOpen && close()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Eliminar etiqueta</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div>
              <p>
                &quot;{tag.name}&quot; desaparecerá del catálogo de forma definitiva: no hay
                papelera ni forma de deshacerlo.
              </p>
              <p>No tiene movimientos asociados, así que ninguna cifra cambiará.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <DeleteTagFooter tag={tag} onClose={close} />
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DeleteTagFooter({ tag, onClose }: { tag: CatalogTagDTO; onClose: () => void }) {
  const [state, formAction, isPending] = useActionState(deleteTag, {
    status: "idle",
  } satisfies TagActionState);

  useEffect(() => {
    if (state.status === "success") {
      onClose();
      toast.success(state.message);
    }
  }, [state, onClose]);

  return (
    <AlertDialogFooter>
      <AlertDialogCancel disabled={isPending}>Cancelar</AlertDialogCancel>
      <form action={formAction} className="flex flex-col gap-2">
        <input type="hidden" name="tagId" value={tag.id} />
        <Button type="submit" variant="destructive" disabled={isPending}>
          {isPending ? "Eliminando…" : "Eliminar"}
        </Button>
        {state.status === "error" ? (
          <p role="alert" className="text-sm text-red-600">
            {state.message}
          </p>
        ) : null}
      </form>
    </AlertDialogFooter>
  );
}
