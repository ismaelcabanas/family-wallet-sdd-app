import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const { bulkRetagMock, toastSuccessMock } = vi.hoisted(() => ({
  bulkRetagMock: vi.fn(),
  toastSuccessMock: vi.fn(),
}));

vi.mock("../actions/update-movement.action", () => ({ updateMovement: vi.fn() }));
vi.mock("../actions/delete-movement.action", () => ({ deleteMovement: vi.fn() }));
vi.mock("../actions/create-movement.action", () => ({ createMovement: vi.fn() }));
vi.mock("../actions/bulk-retag.action", () => ({ bulkRetag: bulkRetagMock }));

vi.mock("sonner", async (importOriginal) => {
  const actual = await importOriginal<typeof import("sonner")>();
  return {
    ...actual,
    toast: { ...actual.toast, success: toastSuccessMock },
  };
});

import type { MovementDTO } from "@/application/movement/dto";
import type { ActiveTagGroupDTO } from "@/application/tag/dto";
import { groupMovementsByDate, GroupedMovementList } from "./grouped-movement-list";

const tagGroups: ActiveTagGroupDTO[] = [
  {
    category: { id: 1, name: "General", isDefault: true },
    tags: [
      {
        id: 1,
        name: "Alimentación",
        slug: "alimentacion",
        categoryId: 1,
        categoryName: "General",
      },
    ],
  },
];

function buildMovement(overrides: Partial<MovementDTO> = {}): MovementDTO {
  return {
    id: 1,
    accountId: 2,
    type: "expense",
    date: "2026-04-05",
    note: "Mercadona",
    amountCents: 8_500,
    nature: "personal",
    tag: {
      id: 1,
      name: "Alimentación",
      slug: "alimentacion",
      status: "active",
      category: { name: "General", isDefault: true },
    },
    ...overrides,
  };
}

function renderList(
  movements: MovementDTO[],
  extraProps: Partial<Parameters<typeof GroupedMovementList>[0]> = {},
) {
  return render(
    <GroupedMovementList
      movements={movements}
      tagGroups={tagGroups}
      currentAccountId={2}
      currentMonth="2026-04"
      accountName="Cuenta de Miembro B"
      accountType="personal"
      {...extraProps}
    />,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("groupMovementsByDate", () => {
  it("agrupa por fecha en orden de aparición sin reordenar la entrada", () => {
    const older = buildMovement({ id: 1, date: "2026-04-02", note: "Cine" });
    const newerFirst = buildMovement({ id: 3, date: "2026-04-05", note: "Gasolina" });
    const newerSecond = buildMovement({ id: 2, date: "2026-04-05", note: "Mercadona" });

    const groups = groupMovementsByDate([newerFirst, newerSecond, older]);

    expect(groups.map((group) => group.date)).toEqual(["2026-04-05", "2026-04-02"]);
    expect(groups[0].movements.map((movement) => movement.id)).toEqual([3, 2]);
    expect(groups[1].movements.map((movement) => movement.id)).toEqual([1]);
  });

  it("aplanar los grupos recupera exactamente la entrada (invariante)", () => {
    const input = [
      buildMovement({ id: 3, date: "2026-04-05" }),
      buildMovement({ id: 2, date: "2026-04-05", note: "Gasolina" }),
      buildMovement({ id: 1, date: "2026-04-02", note: "Cine" }),
    ];

    const flattened = groupMovementsByDate(input).flatMap((group) => group.movements);

    expect(flattened).toEqual(input);
  });
});

describe("GroupedMovementList", () => {
  it("muestra el grupo más reciente arriba y el orden interno por registro", () => {
    renderList([
      buildMovement({ id: 3, date: "2026-04-05", note: "Gasolina" }),
      buildMovement({ id: 2, date: "2026-04-05", note: "Mercadona" }),
      buildMovement({ id: 1, date: "2026-04-02", note: "Cine" }),
    ]);

    const groups = screen.getAllByRole("heading", { level: 3 });
    expect(groups.map((group) => group.textContent)).toEqual([
      "5 de abril de 2026",
      "2 de abril de 2026",
    ]);

    const items = screen.getAllByTestId("movement-item");
    expect(items.map((item) => item.querySelector("div.min-w-0 > span")?.textContent)).toEqual([
      "Gasolina",
      "Mercadona",
      "Cine",
    ]);
  });

  it("muestra la nota única de cada movimiento", () => {
    renderList([
      buildMovement({ id: 1, note: "Mercadona compra semanal" }),
      buildMovement({ id: 2, note: "Cine" }),
    ]);

    expect(screen.getByText("Mercadona compra semanal")).toBeInTheDocument();
    expect(screen.getByText("Cine")).toBeInTheDocument();
  });

  it("muestra el distintivo de naturaleza solo en gastos", () => {
    renderList([
      buildMovement({ id: 1, type: "expense", nature: "shared", note: "Mercadona" }),
      buildMovement({ id: 2, type: "income", nature: null, note: "Nómina", amountCents: 1_000_000 }),
    ]);

    expect(screen.getByText("Común")).toBeInTheDocument();
    expect(screen.queryByText("Personal")).not.toBeInTheDocument();
  });

  it("muestra el distintivo Personal en gastos personales", () => {
    renderList([buildMovement({ id: 1, type: "expense", nature: "personal" })]);

    expect(screen.getByText("Personal")).toBeInTheDocument();
  });

  it("pinta importes con signo y color semántico por tipo, sin texto Gasto/Ingreso", () => {
    renderList([
      buildMovement({ id: 1, type: "expense", amountCents: 8_500 }),
      buildMovement({ id: 2, type: "income", nature: null, amountCents: 50_000 }),
    ]);

    const expense = screen.getByText(/−85,00/);
    expect(expense.className).toContain("text-red-600");
    const income = screen.getByText(/\+500,00/);
    expect(income.className).toContain("text-emerald-600");

    expect(screen.queryByText("Gasto")).not.toBeInTheDocument();
    expect(screen.queryByText("Ingreso")).not.toBeInTheDocument();
  });

  it("pinta la tag única como chip y sin chip cuando no hay tag", () => {
    renderList([
      buildMovement({
        id: 1,
        tag: {
          id: 9,
          name: "Sin Clasificar",
          slug: "sin-clasificar",
          status: "active",
          category: { name: "General", isDefault: true },
        },
      }),
      buildMovement({ id: 2, tag: null, note: "Nómina" }),
    ]);

    expect(screen.getByText("Sin Clasificar")).toBeInTheDocument();
    expect(screen.getByText("Nómina")).toBeInTheDocument();
  });

  it("abre los diálogos de 003 al pulsar editar o eliminar desde la fila", async () => {
    const user = userEvent.setup();
    renderList([buildMovement({ id: 7 })]);

    await user.click(screen.getByRole("button", { name: "Editar Mercadona" }));
    expect(screen.getByRole("dialog", { name: "Editar movimiento" })).toBeInTheDocument();
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("button", { name: "Eliminar Mercadona" }));
    expect(screen.getByRole("alertdialog", { name: "Eliminar movimiento" })).toBeInTheDocument();
  });

  it("el estado vacío se renderiza dentro del propio listado montado", () => {
    renderList([]);

    expect(screen.getByText(/Aún no hay movimientos en este mes/)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Movimientos del mes" })).not.toBeInTheDocument();
  });

  it("el diálogo de borrado sobrevive cuando el refresco vacía la lista", async () => {
    const user = userEvent.setup();
    const { rerender } = renderList([buildMovement({ id: 7 })]);

    await user.click(screen.getByRole("button", { name: "Eliminar Mercadona" }));
    expect(screen.getByRole("alertdialog", { name: "Eliminar movimiento" })).toBeInTheDocument();

    rerender(
      <GroupedMovementList
        movements={[]}
        tagGroups={tagGroups}
        currentAccountId={2}
        currentMonth="2026-04"
        accountName="Cuenta de Miembro B"
        accountType="personal"
      />,
    );

    expect(screen.getByRole("alertdialog", { name: "Eliminar movimiento" })).toBeInTheDocument();
    expect(screen.getByText(/Aún no hay movimientos en este mes/)).toBeInTheDocument();
  });

  it("muestra el CTA «Nuevo movimiento» con movimientos y también en estado vacío", () => {
    renderList([buildMovement({ id: 7 })]);
    expect(screen.getByRole("button", { name: "Nuevo movimiento" })).toBeInTheDocument();

    cleanup();
    renderList([]);
    expect(screen.getByRole("button", { name: "Nuevo movimiento" })).toBeInTheDocument();
  });

  it("el estado vacío ya no menciona el formulario superior y guía al CTA", () => {
    renderList([]);

    expect(screen.queryByText(/formulario superior/)).not.toBeInTheDocument();
    expect(screen.getByText(/Pulsa «Nuevo movimiento» para registrar el primero/)).toBeInTheDocument();
  });

  it("pulsar el CTA abre el diálogo de alta y cerrarlo lo desmonta", async () => {
    const user = userEvent.setup();
    renderList([buildMovement({ id: 7 })]);

    await user.click(screen.getByRole("button", { name: "Nuevo movimiento" }));
    expect(screen.getByRole("dialog", { name: "Nuevo movimiento" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("el CTA abre el diálogo de alta también desde el estado vacío", async () => {
    const user = userEvent.setup();
    renderList([]);

    await user.click(screen.getByRole("button", { name: "Nuevo movimiento" }));
    expect(screen.getByRole("dialog", { name: "Nuevo movimiento" })).toBeInTheDocument();
  });

  it("savingsAvailable arranca hasta el formulario: el radio «Ahorro» solo se ofrece con config", async () => {
    const user = userEvent.setup();
    renderList([buildMovement({ id: 7 })]);

    await user.click(screen.getByRole("button", { name: "Nuevo movimiento" }));
    expect(screen.queryByRole("radio", { name: "Ahorro" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    cleanup();
    renderList([buildMovement({ id: 7 })], { savingsAvailable: true });
    await user.click(screen.getByRole("button", { name: "Nuevo movimiento" }));
    expect(screen.getByRole("radio", { name: "Ahorro" })).toBeEnabled();
  });
});

describe("GroupedMovementList — etiquetas inactivas (034)", () => {
  it("el chip inactivo lleva borde discontinuo, title «{nombre} (inactiva)», marca accesible y data-inactive", () => {
    renderList([
      buildMovement({
        id: 1,
        tag: {
          id: 5,
          name: "Vacaciones",
          slug: "vacaciones",
          status: "inactive",
          category: { name: "General", isDefault: true },
        },
      }),
    ]);

    const inactiveChip = screen.getByTitle("Vacaciones (inactiva)");
    expect(inactiveChip).toBeInTheDocument();
    expect(inactiveChip).toHaveAttribute("data-inactive", "true");
    expect(inactiveChip.className).toContain("border-dashed");
    expect(inactiveChip.className).toContain("text-muted-foreground");
    expect(inactiveChip).toHaveTextContent("Vacaciones (inactiva)");
    const srOnlySuffix = inactiveChip.querySelector("span.sr-only");
    expect(srOnlySuffix?.textContent).toBe(" (inactiva)");
  });

  it("el chip activo es exactamente el de hoy: sin data-inactive, sin title, con bg-secondary", () => {
    renderList([
      buildMovement({
        id: 1,
        tag: {
      id: 1,
      name: "Alimentación",
      slug: "alimentacion",
      status: "active",
      category: { name: "General", isDefault: true },
    },
      }),
    ]);

    const activeChip = screen.getByText("Alimentación");
    expect(activeChip).not.toHaveAttribute("data-inactive");
    expect(activeChip).not.toHaveAttribute("title");
    expect(activeChip.className).toContain("bg-secondary");
    expect(activeChip.className).toContain("text-secondary-foreground");
    expect(activeChip.className).not.toContain("border-dashed");
  });

  it("el marcador sigue visible en modo selección y la fila con inactiva es seleccionable", async () => {
    const user = userEvent.setup();
    renderList([
      buildMovement({
        id: 1,
        note: "Viaje julio",
        tag: {
          id: 5,
          name: "Vacaciones",
          slug: "vacaciones",
          status: "inactive",
          category: { name: "General", isDefault: true },
        },
      }),
    ]);

    await user.click(screen.getByRole("button", { name: "Seleccionar" }));

    expect(screen.getByTitle("Vacaciones (inactiva)")).toHaveAttribute("data-inactive", "true");
    expect(
      screen.getByRole("checkbox", { name: "Seleccionar Viaje julio" }),
    ).toBeInTheDocument();
  });

  it("la fila protegida no muestra marcador aunque su chip esté presente", () => {
    render(
      <GroupedMovementList
        movements={[
          buildMovement({
            id: 1,
            note: "Aportación",
            tag: {
              id: 100,
              name: "Aportación Común",
              slug: "aportacion-comun",
              status: "active",
              category: { name: "General", isDefault: true },
            },
          }),
        ]}
        tagGroups={protectedTagGroups}
        currentAccountId={2}
        currentMonth="2026-04"
        accountName="Cuenta de Miembro B"
        accountType="personal"
      />,
    );

    const protectedChip = screen.getByText("Aportación Común");
    expect(protectedChip).not.toHaveAttribute("data-inactive");
    expect(screen.queryByTitle(/inactiva/)).not.toBeInTheDocument();
  });
});

const protectedTagGroups: ActiveTagGroupDTO[] = [
  {
    category: { id: 1, name: "General", isDefault: true },
    tags: [
      { id: 4, name: "Hogar", slug: "hogar", categoryId: 1, categoryName: "General" },
      {
        id: 100,
        name: "Aportación Común",
        slug: "aportacion-comun",
        categoryId: 1,
        categoryName: "General",
      },
    ],
  },
];

describe("GroupedMovementList — categoría en el chip (038)", () => {
  const realCategory = { name: "Restaurantes", isDefault: false };

  it("chip activo compuesto: texto exacto, prefijo en tono apagado, sin title ni data-inactive", () => {
    renderList([
      buildMovement({
        id: 1,
        note: "Menú",
        tag: {
          id: 9,
          name: "Comida fuera de casa",
          slug: "comida-fuera-de-casa",
          status: "active",
          category: realCategory,
        },
      }),
    ]);

    const chip = screen.getByText("Comida fuera de casa").closest("span.rounded-full");
    expect(chip).toHaveTextContent("Restaurantes · Comida fuera de casa");
    expect(chip).not.toHaveAttribute("title");
    expect(chip).not.toHaveAttribute("data-inactive");

    const prefix = screen.getByText("Restaurantes");
    expect(prefix.className).toContain("text-muted-foreground/80");
    expect(prefix.querySelector("span[aria-hidden='true']")?.textContent).toBe(" · ");
  });

  it("chip inactivo compuesto: title compuesto, data-inactive y sufijo sr-only al final", () => {
    renderList([
      buildMovement({
        id: 1,
        note: "Menú",
        tag: {
          id: 9,
          name: "Comida fuera de casa",
          slug: "comida-fuera-de-casa",
          status: "inactive",
          category: realCategory,
        },
      }),
    ]);

    const chip = screen.getByTitle("Restaurantes · Comida fuera de casa (inactiva)");
    expect(chip).toHaveAttribute("data-inactive", "true");
    expect(chip).toHaveTextContent("Restaurantes · Comida fuera de casa");
    expect(chip.className).toContain("border-dashed");

    const children = [...chip.children];
    const srOnly = children.at(-1);
    expect(srOnly?.className).toContain("sr-only");
    expect(srOnly?.textContent).toBe(" (inactiva)");
  });

  it("la genérica no muestra prefijo y la genérica renombrada tampoco (condición, no nombre)", () => {
    renderList([
      buildMovement({ id: 1, note: "Genérica" }),
      buildMovement({
        id: 2,
        note: "Genérica renombrada",
        tag: {
          id: 2,
          name: "Alimentación",
          slug: "alimentacion",
          status: "active",
          category: { name: "Otros", isDefault: true },
        },
      }),
    ]);

    const chips = screen.getAllByText("Alimentación");
    for (const chip of chips) {
      expect(chip.textContent).toBe("Alimentación");
      expect(chip).not.toHaveTextContent("·");
    }
  });

  it("la fila sin etiqueta sigue sin chip", () => {
    renderList([
      buildMovement({ id: 1, type: "income", nature: null, tag: null, note: "Nómina" }),
    ]);

    expect(screen.getByText("Nómina")).toBeInTheDocument();
    expect(screen.queryByText("·")).not.toBeInTheDocument();
  });

  it("el chip compuesto sigue visible en modo selección y la fila es seleccionable", async () => {
    const user = userEvent.setup();
    renderList([
      buildMovement({
        id: 1,
        note: "Menú",
        tag: {
          id: 9,
          name: "Comida fuera de casa",
          slug: "comida-fuera-de-casa",
          status: "active",
          category: realCategory,
        },
      }),
    ]);

    await user.click(screen.getByRole("button", { name: "Seleccionar" }));

    const chip = screen.getByText("Comida fuera de casa").closest("span.rounded-full");
    expect(chip).toHaveTextContent("Restaurantes · Comida fuera de casa");
    expect(
      screen.getByRole("checkbox", { name: "Seleccionar Menú" }),
    ).toBeInTheDocument();
  });

  it("la protegida movida a categoría real muestra prefijo y sigue sin checkbox", async () => {
    const user = userEvent.setup();
    render(
      <GroupedMovementList
        movements={[
          buildMovement({
            id: 1,
            note: "Aportación",
            tag: {
              id: 100,
              name: "Aportación Común",
              slug: "aportacion-comun",
              status: "active",
              category: realCategory,
            },
          }),
        ]}
        tagGroups={protectedTagGroups}
        currentAccountId={2}
        currentMonth="2026-04"
        accountName="Cuenta de Miembro B"
        accountType="personal"
      />,
    );

    const chip = screen.getByText("Aportación Común").closest("span.rounded-full");
    expect(chip).toHaveTextContent("Restaurantes · Aportación Común");

    await user.click(screen.getByRole("button", { name: "Seleccionar" }));

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByText("Aportación Común").closest("span.rounded-full")).toHaveTextContent(
      "Restaurantes · Aportación Común",
    );
  });

  it("el chip compuesto conserva el texto completo sin truncate con nombres largos", () => {
    renderList([
      buildMovement({
        id: 1,
        note: "Menú",
        tag: {
          id: 9,
          name: "Comida fuera de casa con un nombre muy largo",
          slug: "comida-fuera-de-casa",
          status: "active",
          category: { name: "Restauración y ocio nocturno", isDefault: false },
        },
      }),
    ]);

    const chip = screen.getByText("Restauración y ocio nocturno").closest("span.rounded-full");
    expect(chip).toHaveTextContent(
      "Restauración y ocio nocturno · Comida fuera de casa con un nombre muy largo",
    );
    expect(chip?.className).not.toContain("truncate");
    expect(chip?.className).not.toContain("whitespace-nowrap");
  });
});

describe("GroupedMovementList — modo de selección", () => {
  function buildProtectedMovement(overrides: Partial<MovementDTO> = {}): MovementDTO {
    return buildMovement({
      tag: {
        id: 100,
        name: "Aportación Común",
        slug: "aportacion-comun",
        status: "active",
        category: { name: "General", isDefault: true },
      },
      note: "Aportación",
      ...overrides,
    });
  }

  function renderSelectionList(movements: MovementDTO[]) {
    return render(
      <GroupedMovementList
        movements={movements}
        tagGroups={protectedTagGroups}
        currentAccountId={2}
        currentMonth="2026-04"
        accountName="Cuenta de Miembro B"
        accountType="personal"
      />,
    );
  }

  it("«Seleccionar» es visible con movimientos y ausente en el estado vacío", () => {
    renderSelectionList([buildMovement({ id: 7 })]);
    expect(screen.getByRole("button", { name: "Seleccionar" })).toBeInTheDocument();

    cleanup();
    renderSelectionList([]);
    expect(screen.queryByRole("button", { name: "Seleccionar" })).not.toBeInTheDocument();
  });

  it("el modo selección pinta un checkbox por fila seleccionable y la protegida queda sin checkbox", async () => {
    const user = userEvent.setup();
    renderSelectionList([
      buildMovement({ id: 1, note: "Cine" }),
      buildMovement({ id: 2, note: "Gasolina" }),
      buildProtectedMovement({ id: 3 }),
    ]);

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Seleccionar" }));

    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(2);
    expect(screen.getByRole("checkbox", { name: "Seleccionar Cine" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Seleccionar Gasolina" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Seleccionar Aportación" })).not.toBeInTheDocument();
    expect(screen.getByText("0 seleccionados")).toBeInTheDocument();
  });

  it("«Seleccionar todo»/«Ninguno» marca y desmarca solo las filas seleccionables", async () => {
    const user = userEvent.setup();
    renderSelectionList([
      buildMovement({ id: 1, note: "Cine" }),
      buildMovement({ id: 2, note: "Gasolina" }),
      buildProtectedMovement({ id: 3 }),
    ]);

    await user.click(screen.getByRole("button", { name: "Seleccionar" }));
    await user.click(screen.getByRole("button", { name: "Seleccionar todo" }));

    expect(screen.getByText("2 seleccionados")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Seleccionar Cine" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Seleccionar Gasolina" })).toBeChecked();

    await user.click(screen.getByRole("button", { name: "Ninguno" }));
    expect(screen.getByText("0 seleccionados")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Seleccionar Cine" })).not.toBeChecked();
  });

  it("«Cambiar etiqueta…» deshabilitado con 0 y abre el diálogo con el número de seleccionados", async () => {
    const user = userEvent.setup();
    renderSelectionList([
      buildMovement({ id: 1, note: "Cine" }),
      buildMovement({ id: 2, note: "Gasolina" }),
    ]);

    await user.click(screen.getByRole("button", { name: "Seleccionar" }));
    expect(screen.getByRole("button", { name: "Cambiar etiqueta…" })).toBeDisabled();

    await user.click(screen.getByRole("checkbox", { name: "Seleccionar Cine" }));
    await user.click(screen.getByRole("checkbox", { name: "Seleccionar Gasolina" }));
    expect(screen.getByText("2 seleccionados")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cambiar etiqueta…" }));
    const dialog = screen.getByRole("dialog", { name: "Cambiar etiqueta" });
    expect(dialog).toHaveTextContent("Se cambiará la etiqueta de 2 movimientos.");
  });

  it("el éxito de la reasignación tuesta, cierra el diálogo y sale del modo con selección limpia", async () => {
    const user = userEvent.setup();
    bulkRetagMock.mockResolvedValueOnce({ status: "success", message: "2 movimientos actualizados" });
    renderSelectionList([
      buildMovement({ id: 1, note: "Cine" }),
      buildMovement({ id: 2, note: "Gasolina" }),
    ]);

    await user.click(screen.getByRole("button", { name: "Seleccionar" }));
    await user.click(screen.getByRole("checkbox", { name: "Seleccionar Cine" }));
    await user.click(screen.getByRole("checkbox", { name: "Seleccionar Gasolina" }));
    await user.click(screen.getByRole("button", { name: "Cambiar etiqueta…" }));

    await user.click(screen.getByRole("combobox", { name: "Nueva etiqueta" }));
    await user.click(screen.getByRole("option", { name: "Hogar" }));
    await user.click(screen.getByRole("button", { name: "Reasignar" }));

    await waitFor(() => {
      expect(toastSuccessMock).toHaveBeenCalledWith("2 movimientos actualizados");
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByText("Seleccionar todo")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Seleccionar" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Seleccionar" }));
    expect(screen.getByText("0 seleccionados")).toBeInTheDocument();
  });

  it("«Salir de la selección» limpia el modo sin efectos", async () => {
    const user = userEvent.setup();
    renderSelectionList([buildMovement({ id: 1, note: "Cine" })]);

    await user.click(screen.getByRole("button", { name: "Seleccionar" }));
    await user.click(screen.getByRole("checkbox", { name: "Seleccionar Cine" }));
    expect(screen.getByText("1 seleccionados")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Salir de la selección" }));

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(bulkRetagMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Seleccionar" }));
    expect(screen.getByText("0 seleccionados")).toBeInTheDocument();
  });
});
