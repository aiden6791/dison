import { parseActionRows, parseComponent, parseModal, parseTextInput } from "@dison/protocol";
import type {
  ActionRowPayload,
  ButtonPayload,
  SelectPayload,
  SelectOption,
  ModalPayload,
  TextInputPayload,
} from "@dison/protocol";

export class ButtonBuilder {
  private style: ButtonPayload["style"] = 1;
  private disabled = false;

  public constructor(
    private readonly id: string,
    private readonly label: string,
  ) {}

  public setStyle(style: ButtonPayload["style"]): this {
    this.style = style;
    return this;
  }

  public setDisabled(disabled = true): this {
    this.disabled = disabled;
    return this;
  }

  public toJSON(): ButtonPayload {
    const value = parseComponent({
      type: 2,
      custom_id: this.id,
      label: this.label,
      style: this.style,
      disabled: this.disabled,
    });
    if (value.type !== 2) {
      throw new Error("Invalid button");
    }
    return value;
  }
}

export class StringSelectMenuBuilder {
  private readonly options: SelectOption[] = [];
  private min = 1;
  private max = 1;
  private placeholder?: string;

  public constructor(private readonly id: string) {}

  public addOption(label: string, value: string, description?: string): this {
    this.options.push({ label, value, ...(description === undefined ? {} : { description }) });
    return this;
  }

  public setRange(min: number, max: number): this {
    this.min = min;
    this.max = max;
    return this;
  }

  public setPlaceholder(placeholder: string): this {
    this.placeholder = placeholder;
    return this;
  }

  public toJSON(): SelectPayload {
    const value = parseComponent({
      type: 3,
      custom_id: this.id,
      options: this.options,
      min_values: this.min,
      max_values: this.max,
      disabled: false,
      ...(this.placeholder === undefined ? {} : { placeholder: this.placeholder }),
    });
    if (value.type !== 3) {
      throw new Error("Invalid select menu");
    }
    return value;
  }
}

export class ActionRowBuilder {
  private readonly components: (ButtonBuilder | StringSelectMenuBuilder)[] = [];

  public add(...components: (ButtonBuilder | StringSelectMenuBuilder)[]): this {
    this.components.push(...components);
    return this;
  }

  public toJSON(): ActionRowPayload {
    return parseActionRows([
      { type: 1, components: this.components.map((item) => item.toJSON()) },
    ])[0]!;
  }
}

export class TextInputBuilder {
  private style: TextInputPayload["style"] = 1;
  private required = true;
  private min = 0;
  private max = 4000;

  public constructor(
    private readonly id: string,
    private readonly label: string,
  ) {}

  public setStyle(style: TextInputPayload["style"]): this {
    this.style = style;
    return this;
  }

  public setRequired(required: boolean): this {
    this.required = required;
    return this;
  }

  public setRange(min: number, max: number): this {
    this.min = min;
    this.max = max;
    return this;
  }

  public toJSON(): TextInputPayload {
    return parseTextInput({
      type: 4,
      custom_id: this.id,
      label: this.label,
      style: this.style,
      required: this.required,
      min_length: this.min,
      max_length: this.max,
    });
  }
}

export class ModalBuilder {
  private readonly inputs: TextInputBuilder[] = [];

  public constructor(
    private readonly id: string,
    private readonly title: string,
  ) {}

  public addInput(input: TextInputBuilder): this {
    this.inputs.push(input);
    return this;
  }

  public toJSON(): ModalPayload {
    return parseModal({
      custom_id: this.id,
      title: this.title,
      components: this.inputs.map((input) => ({ type: 1, components: [input.toJSON()] })),
    });
  }
}
