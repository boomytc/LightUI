import { SUPPORTED_PROP_TYPES } from "./render-route";

export type NamedComponent = {
  name: string;
  description: string;
  props: unknown;
};

const SUPPORTED_TYPE_SET = new Set<string>(SUPPORTED_PROP_TYPES);

export function diffComponents(
  registryEntries: readonly NamedComponent[],
  contractComponents: readonly NamedComponent[],
): string[] {
  const errors: string[] = [];
  collectNames(registryEntries, "registry", errors);
  const contractNames = collectNames(contractComponents, "contract", errors);

  for (const component of contractComponents) {
    if (!/^[A-Z][A-Za-z0-9]*$/.test(component.name)) {
      errors.push(`component name ${component.name} must be PascalCase`);
    }
    errors.push(...schemaErrors(`contract ${component.name}`, component.props));
    const entry = registryEntries.find((item) => item.name === component.name);
    if (!entry) {
      errors.push(`contract component ${component.name} is missing from the registry`);
      continue;
    }
    if (entry.description !== component.description) {
      errors.push(`description mismatch for ${component.name}`);
    }
    if (!sameJson(entry.props, component.props)) {
      errors.push(
        `props schema mismatch for ${component.name}: registry ${JSON.stringify(entry.props)} contract ${JSON.stringify(component.props)}`,
      );
    }
  }

  for (const entry of registryEntries) {
    errors.push(...schemaErrors(`registry ${entry.name}`, entry.props));
    if (!contractNames.has(entry.name)) {
      errors.push(`registry component ${entry.name} is missing from the contract`);
    }
  }

  return errors;
}

function collectNames(
  components: readonly NamedComponent[],
  side: string,
  errors: string[],
): Set<string> {
  const names = new Set<string>();
  for (const component of components) {
    if (names.has(component.name)) errors.push(`duplicate ${side} component ${component.name}`);
    names.add(component.name);
  }
  return names;
}

function schemaErrors(label: string, props: unknown): string[] {
  if (!isRecord(props)) return [`${label} props must be an object`];
  const errors: string[] = [];
  if (props.type !== "object") errors.push(`${label} props.type must be object`);
  if (props.additionalProperties !== false) {
    errors.push(`${label} props.additionalProperties must be false`);
  }
  if (!isRecord(props.properties)) {
    errors.push(`${label} props.properties must be an object`);
    return errors;
  }
  for (const [key, field] of Object.entries(props.properties)) {
    errors.push(...fieldSchemaErrors(`${label} props.properties.${key}`, field));
  }
  if (!isStringArray(props.required)) {
    errors.push(`${label} props.required must be a string array`);
    return errors;
  }
  for (const key of props.required) {
    if (!Object.hasOwn(props.properties, key)) {
      errors.push(`${label} required prop ${key} is missing from properties`);
    }
  }
  return errors;
}

function fieldSchemaErrors(label: string, field: unknown): string[] {
  if (!isRecord(field)) return [`${label} must be an object`];
  const errors: string[] = [];
  if (typeof field.type !== "string" || !SUPPORTED_TYPE_SET.has(field.type)) {
    errors.push(
      `${label}.type must be one of ${SUPPORTED_PROP_TYPES.join(", ")} (got ${JSON.stringify(field.type)})`,
    );
    return errors;
  }
  if (field.enum !== undefined) {
    if (!Array.isArray(field.enum) || field.enum.length === 0) {
      errors.push(`${label}.enum must be a non-empty array`);
    } else {
      for (let i = 0; i < field.enum.length; i += 1) {
        if (!(i in field.enum) || !matchesPropType(field.type, field.enum[i])) {
          errors.push(`${label}.enum[${i}] must match type ${field.type}`);
        }
      }
    }
  }
  if (field.type === "array" && field.items !== undefined) {
    errors.push(...fieldSchemaErrors(`${label}.items`, field.items));
  }
  if (field.type === "object") {
    if (field.additionalProperties !== undefined && typeof field.additionalProperties !== "boolean") {
      errors.push(`${label}.additionalProperties must be a boolean`);
    }
    let validProperties: Record<string, unknown> | null = null;
    if (field.properties !== undefined) {
      if (!isRecord(field.properties)) {
        errors.push(`${label}.properties must be an object`);
      } else {
        validProperties = field.properties;
        for (const [childKey, childField] of Object.entries(field.properties)) {
          errors.push(...fieldSchemaErrors(`${label}.properties.${childKey}`, childField));
        }
      }
    }
    if (field.required !== undefined) {
      if (!isStringArray(field.required)) {
        errors.push(`${label}.required must be a string array`);
      } else if (field.required.length > 0 && !validProperties) {
        errors.push(`${label}.required requires properties to be declared`);
      } else if (validProperties) {
        for (const key of field.required) {
          if (!Object.hasOwn(validProperties, key)) {
            errors.push(`${label} required prop ${key} is missing from properties`);
          }
        }
      }
    }
  }
  return errors;
}

function isStringArray(value: unknown): value is string[] {
  if (!Array.isArray(value)) return false;
  for (let i = 0; i < value.length; i += 1) {
    if (typeof value[i] !== "string") return false;
  }
  return true;
}

function matchesPropType(propType: string, value: unknown): boolean {
  switch (propType) {
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "boolean":
      return typeof value === "boolean";
    case "array":
      return Array.isArray(value);
    case "object":
      return isPlainObject(value);
    default:
      return false;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(canonicalize(a)) === JSON.stringify(canonicalize(b));
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, inner]) => [key, canonicalize(inner)]),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
