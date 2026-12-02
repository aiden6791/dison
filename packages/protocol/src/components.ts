export type ButtonPayload = {
  type: 2;
  custom_id: string;
  label: string;
  style: 1 | 2 | 3 | 4;
  disabled: boolean;
};
export type SelectOption = { label: string; value: string; description?: string };
export type SelectPayload = {
  type: 3;
  custom_id: string;
  options: SelectOption[];
  min_values: number;
  max_values: number;
  placeholder?: string;
  disabled: boolean;
};
export type MessageComponent = ButtonPayload | SelectPayload;
export type ActionRowPayload = { type: 1; components: MessageComponent[] };
export type TextInputPayload = {
  type: 4;
  custom_id: string;
  label: string;
  style: 1 | 2;
  required: boolean;
  min_length: number;
  max_length: number;
  placeholder?: string;
};
export type ModalPayload = {
  custom_id: string;
  title: string;
  components: { type: 1; components: [TextInputPayload] }[];
};

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function keys(value: Record<string, unknown>, allowed: string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function text(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= limit;
}

function id(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_.:-]{1,100}$/.test(value);
}

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

export function parseComponent(value: unknown): MessageComponent {
  if (
    !object(value) ||
    !id(value.custom_id) ||
    (value.disabled !== undefined && typeof value.disabled !== "boolean")
  ) {
    throw new Error("Invalid component");
  }
  if (
    value.type === 2 &&
    keys(value, ["type", "custom_id", "label", "style", "disabled"]) &&
    text(value.label, 80) &&
    (value.style === 1 || value.style === 2 || value.style === 3 || value.style === 4)
  ) {
    return {
      type: 2,
      custom_id: value.custom_id,
      label: value.label,
      style: value.style,
      disabled: value.disabled ?? false,
    };
  }
  if (
    value.type === 3 &&
    keys(value, [
      "type",
      "custom_id",
      "options",
      "min_values",
      "max_values",
      "placeholder",
      "disabled",
    ]) &&
    Array.isArray(value.options) &&
    value.options.length >= 1 &&
    value.options.length <= 25 &&
    integer(value.min_values ?? 1, 0, value.options.length) &&
    integer(value.max_values ?? 1, 1, value.options.length) &&
    Number(value.min_values ?? 1) <= Number(value.max_values ?? 1) &&
    (value.placeholder === undefined || text(value.placeholder, 150))
  ) {
    const options = value.options.map((option: unknown) => {
      if (
        !object(option) ||
        !keys(option, ["label", "value", "description"]) ||
        !text(option.label, 100) ||
        !text(option.value, 100) ||
        (option.description !== undefined && !text(option.description, 100))
      ) {
        throw new Error("Invalid select option");
      }
      return {
        label: option.label,
        value: option.value,
        ...(option.description === undefined ? {} : { description: option.description }),
      };
    });
    if (new Set(options.map((option) => option.value)).size !== options.length) {
      throw new Error("Duplicate select option");
    }
    return {
      type: 3,
      custom_id: value.custom_id,
      options,
      min_values: Number(value.min_values ?? 1),
      max_values: Number(value.max_values ?? 1),
      disabled: value.disabled ?? false,
      ...(value.placeholder === undefined ? {} : { placeholder: value.placeholder }),
    };
  }
  throw new Error("Invalid component");
}

export function parseActionRows(value: unknown): ActionRowPayload[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 5) {
    throw new Error("Invalid action rows");
  }
  const ids = new Set<string>();
  return value.map((row: unknown) => {
    if (
      !object(row) ||
      !keys(row, ["type", "components"]) ||
      row.type !== 1 ||
      !Array.isArray(row.components) ||
      row.components.length < 1 ||
      row.components.length > 5
    ) {
      throw new Error("Invalid action row");
    }
    const components = row.components.map(parseComponent);
    if (components.some((item) => item.type === 3) && components.length !== 1) {
      throw new Error("Select menu requires its own row");
    }
    for (const item of components) {
      if (ids.has(item.custom_id)) {
        throw new Error("Duplicate component ID");
      }
      ids.add(item.custom_id);
    }
    return { type: 1, components };
  });
}

export function parseTextInput(value: unknown): TextInputPayload {
  if (
    !object(value) ||
    !keys(value, [
      "type",
      "custom_id",
      "label",
      "style",
      "required",
      "min_length",
      "max_length",
      "placeholder",
    ]) ||
    value.type !== 4 ||
    !id(value.custom_id) ||
    !text(value.label, 45) ||
    (value.style !== 1 && value.style !== 2) ||
    (value.required !== undefined && typeof value.required !== "boolean") ||
    !integer(value.min_length ?? 0, 0, 4000) ||
    !integer(value.max_length ?? 4000, 1, 4000) ||
    Number(value.min_length ?? 0) > Number(value.max_length ?? 4000) ||
    (value.placeholder !== undefined && !text(value.placeholder, 100))
  ) {
    throw new Error("Invalid text input");
  }
  return {
    type: 4,
    custom_id: value.custom_id,
    label: value.label,
    style: value.style,
    required: value.required ?? true,
    min_length: Number(value.min_length ?? 0),
    max_length: Number(value.max_length ?? 4000),
    ...(value.placeholder === undefined ? {} : { placeholder: value.placeholder }),
  };
}

export function parseModal(value: unknown): ModalPayload {
  if (
    !object(value) ||
    !keys(value, ["custom_id", "title", "components"]) ||
    !id(value.custom_id) ||
    !text(value.title, 45) ||
    !Array.isArray(value.components) ||
    value.components.length < 1 ||
    value.components.length > 5
  ) {
    throw new Error("Invalid modal");
  }
  const ids = new Set<string>();
  const components = value.components.map((row: unknown): ModalPayload["components"][number] => {
    if (
      !object(row) ||
      !keys(row, ["type", "components"]) ||
      row.type !== 1 ||
      !Array.isArray(row.components) ||
      row.components.length !== 1
    ) {
      throw new Error("Invalid modal row");
    }
    const input = parseTextInput(row.components[0]);
    if (ids.has(input.custom_id)) {
      throw new Error("Duplicate input ID");
    }
    ids.add(input.custom_id);
    return { type: 1, components: [input] };
  });
  return { custom_id: value.custom_id, title: value.title, components };
}
