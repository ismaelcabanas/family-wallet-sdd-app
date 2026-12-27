import { DomainError } from "../shared/DomainError";

export class InvalidTagError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

export class DuplicateTagNameError extends DomainError {
  constructor(name: string) {
    super(`Ya existe una etiqueta con el nombre "${name}".`);
  }
}

export class InactiveTagError extends DomainError {
  constructor(message = "Una de las etiquetas seleccionadas ya no está disponible.") {
    super(message);
  }
}

export class TagNotFoundError extends DomainError {
  constructor(message = "Una de las etiquetas seleccionadas ya no está disponible.") {
    super(message);
  }
}

export class ProtectedTagError extends DomainError {
  constructor(name: string) {
    super(`La etiqueta "${name}" pertenece al sistema y no puede modificarse.`);
  }
}

export class TagNotInactiveError extends DomainError {
  constructor() {
    super("Solo se pueden eliminar etiquetas inactivas. Desactívala antes de eliminarla.");
  }
}

export class TagInUseError extends DomainError {
  constructor(name: string) {
    super(`La etiqueta "${name}" tiene movimientos asociados y no puede eliminarse.`);
  }
}
