# Secuencia: importación de la hoja mensual (features 028/036)

Flujo crítico «subida → previsualización → confirmación → listado» de `/import`. La action **resuelve la cuenta en servidor antes de parsear** (`AccountRepository.findById`; `null` → «Selecciona una cuenta.») y valida la cabecera contra la **estructura esperada por tipo de cuenta** (`PERSONAL_SHEET_COLUMNS`/`COMMON_SHEET_COLUMNS` + `sheetColumnsForAccountType`): hoja personal en común y viceversa → rechazo cruzado con «La estructura del fichero no coincide con la esperada para la cuenta seleccionada…» (036, FR-002; el tipo nunca llega del cliente). La confirmación **re-parsea y re-valida el fichero en servidor** (recalcula el plan fresco desde las filas con `buildSheetImportPlan`, no confía en la previsualización previa) y persiste en una **única transacción todo-o-nada** (`DrizzleSheetImportRepository`; FR-005). `Movement.create` es la única vía de validación/escritura (FR-006). La variante (`variant: AccountType`) la derivan los casos de uso de la cuenta que ya resuelven (`account.type`), nunca la action ni la UI. Fuente: `specs/028-importacion-excel/plan.md` y `specs/036-importacion-hoja-comun/plan.md` (diagramas de diseño congelados, reutilizados como documentación viva).

```mermaid
sequenceDiagram
    actor U as Usuario
    participant W as ImportSheetWizard (client)
    participant A as importSheetAction
    participant AR as AccountRepository (Drizzle)
    participant P as parseSheetCsv
    participant Prev as BuildSheetImportPreview
    participant C as buildSheetImportPlan
    participant Conf as ConfirmSheetImport
    participant R as DrizzleSheetImportRepository (tx)
    participant M as Movement (dominio)

    U->>W: cuenta, mes, fichero CSV → «Previsualizar importación» (intent=preview)
    W->>A: importSheetAction({accountId, month, intent, file})
    A->>A: Zod (accountId, month, intent, file ≤ 512 KB)
    A->>AR: findById(accountId)
    AR-->>A: Account {type} (null → «Selecciona una cuenta.»)
    A->>P: file.text() + sheetColumnsForAccountType(account.type)
    P-->>A: rows (cabecera 13 columnas exacta; rechazo cruzado si no)
    A->>Prev: {accountId, month, rows}
    Prev->>AR: findAll → cuenta (nombre + type)
    Prev->>C: catálogo (activas/desactivadas) + genérica + rows + variant=account.type
    C->>C: por fila y variante: importe vacío (común)→ignored · mapeo de tipos · dialecto de fecha · nota · etiqueta
    C->>M: Movement.create por fila (TagId centinela en etiquetas nuevas)
    M-->>C: validación (nota, importe, fecha, naturaleza, etiqueta)
    C-->>Prev: ImportPlan (ok/ignored/error + totales + tagsToCreate)
    Prev-->>A: SheetImportPreviewDTO
    A-->>W: {status:"preview"} (sin escribir nada)

    U->>W: revisa totales/filas → «Confirmar importación» (intent=confirm, mismo File)
    W->>A: importSheetAction({accountId, month, intent, file})
    A->>AR: findById → type (re-resuelta en servidor)
    A->>P: re-parseo con la estructura esperada
    A->>Conf: {accountId, month, rows (re-parseado y re-validado fresco)}
    Conf->>C: recalcula el plan (variant=account.type, catálogo fresco)
    alt plan con errores o 0 movimientos
        Conf-->>A: {status:"invalid"}
        A-->>W: error «La previsualización ya no es válida…» (vuelve al paso 1)
    else plan válido
        Conf->>R: persist(plan) — TODO-O-NADA (FR-005)
        R->>R: tx: INSERT tags nuevas (slug único, genérica) RETURNING ids
        R->>M: Movement.create por movimiento (con tagId resuelto)
        M-->>R: validación autoritativa
        R->>R: INSERT movimientos (rollback total ante cualquier error)
        R-->>Conf: {movementsCreated, tagsCreated}
        Conf-->>A: imported
        A->>A: revalidatePath("/", "layout")
        A-->>W: {status:"imported", …} → «Importación completada» + enlace a /accounts/{id}?month=
    end
```

Notas:

- La UI **nunca** mapea ni calcula totales: solo renderiza `SheetImportPreviewDTO` (constitución VII).
- El `File` viaja como argumento desde estado del cliente (acción directa, familia ADR 0015; un file input no puede ser controlado — SC-004).
- Cambiar cuenta/mes/fichero tras previsualizar **invalida la previsualización en cliente** (vuelve al paso 1): se evita confirmar algo distinto de lo revisado.
- Dos estructuras congeladas (7 primeras columnas idénticas, 6 derivadas que jamás se leen) y dos dialectos de fila (036): **personal** — ISO, tabla de 4 tipos, exclusiones «Aportación Común»/«Ahorro», importe vacío → error; **común** — `D/M/YYYY` (guion/ISO/texto → error de dialecto), `Gasto`→gasto **compartido** e `Ingreso`→ingreso (cualquier otro tipo → error), sin exclusiones e importe vacío → fila ignorada «gasto previsto sin importe». `DrizzleSheetImportRepository` consume `PlannedMovement` resueltos: variante-agnóstico.
