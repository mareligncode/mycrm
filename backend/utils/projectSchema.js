import { CUSTOM_FIELD_DATA_TYPES, DEFAULT_CLIENT_STAGES } from "../models/Project.js";
import { isValidEmail } from "../middleware/validate.js";

const ALLOWED_DATA_TYPES = new Set(CUSTOM_FIELD_DATA_TYPES);

export const slugifyKey = (value, fallbackPrefix = "item", index = 0) => {
  const cleaned = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || `${fallbackPrefix}_${index + 1}`;
};

export const normalizeClientStages = (stagesInput) => {
  if (!Array.isArray(stagesInput) || stagesInput.length === 0) {
    return DEFAULT_CLIENT_STAGES.map((s) => ({ ...s }));
  }

  const seenKeys = new Set();
  const normalized = [];

  stagesInput.forEach((stage, idx) => {
    const label = String(stage?.label || stage?.name || "").trim();
    if (!label) return;

    let key = slugifyKey(stage?.key || label, "stage", idx);
    while (seenKeys.has(key)) {
      key = `${key}_${idx + 1}`;
    }
    seenKeys.add(key);

    normalized.push({
      key,
      label,
      color: String(stage?.color || "#6366f1").trim() || "#6366f1",
      order: typeof stage?.order === "number" ? stage.order : normalized.length,
    });
  });

  if (normalized.length === 0) {
    return DEFAULT_CLIENT_STAGES.map((s) => ({ ...s }));
  }

  return normalized.sort((a, b) => a.order - b.order).map((s, i) => ({ ...s, order: i }));
};

export const normalizeCustomFields = (fieldsInput) => {
  if (!Array.isArray(fieldsInput)) return [];

  const seenKeys = new Set();
  const normalized = [];

  fieldsInput.forEach((field, idx) => {
    const label = String(field?.label || field?.name || "").trim();
    if (!label) return;

    let key = slugifyKey(field?.key || label, "field", idx);
    while (seenKeys.has(key)) {
      key = `${key}_${idx + 1}`;
    }
    seenKeys.add(key);

    const dataType = ALLOWED_DATA_TYPES.has(field?.dataType) ? field.dataType : "text";
    const options =
      dataType === "select" && Array.isArray(field?.options)
        ? [...new Set(field.options.map((o) => String(o).trim()).filter(Boolean))]
        : [];

    normalized.push({
      key,
      label,
      dataType,
      required: Boolean(field?.required),
      options,
      placeholder: String(field?.placeholder || "").trim(),
      defaultValue: field?.defaultValue ?? undefined,
      order: typeof field?.order === "number" ? field.order : normalized.length,
    });
  });

  return normalized.sort((a, b) => a.order - b.order).map((f, i) => ({ ...f, order: i }));
};

export const validateAndCoerceCustomValues = (customFields = [], rawValues = {}) => {
  const input = rawValues && typeof rawValues === "object" && !Array.isArray(rawValues) ? rawValues : {};
  const result = {};
  const errors = [];

  for (const field of customFields) {
    const raw = input[field.key] !== undefined ? input[field.key] : field.defaultValue;
    const isEmpty = raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "");

    if (isEmpty) {
      if (field.required) {
        errors.push(`"${field.label}" is required`);
      }
      continue;
    }

    switch (field.dataType) {
      case "number":
      case "currency": {
        const num = Number(raw);
        if (Number.isNaN(num)) {
          errors.push(`"${field.label}" must be a valid number`);
        } else {
          result[field.key] = num;
        }
        break;
      }
      case "boolean": {
        if (typeof raw === "boolean") {
          result[field.key] = raw;
        } else if (raw === "true" || raw === "1" || raw === 1) {
          result[field.key] = true;
        } else if (raw === "false" || raw === "0" || raw === 0) {
          result[field.key] = false;
        } else {
          errors.push(`"${field.label}" must be a boolean`);
        }
        break;
      }
      case "email": {
        const val = String(raw).trim();
        if (!isValidEmail(val)) {
          errors.push(`"${field.label}" must be a valid email`);
        } else {
          result[field.key] = val;
        }
        break;
      }
      case "date": {
        const d = new Date(raw);
        if (Number.isNaN(d.getTime())) {
          errors.push(`"${field.label}" must be a valid date`);
        } else {
          result[field.key] = d.toISOString().split("T")[0];
        }
        break;
      }
      case "select": {
        const val = String(raw).trim();
        if (Array.isArray(field.options) && field.options.length > 0 && !field.options.includes(val)) {
          errors.push(`"${field.label}" must be one of: ${field.options.join(", ")}`);
        } else {
          result[field.key] = val;
        }
        break;
      }
      default: {
        result[field.key] = String(raw).trim();
        break;
      }
    }
  }

  return { valid: errors.length === 0, errors, values: result };
};
