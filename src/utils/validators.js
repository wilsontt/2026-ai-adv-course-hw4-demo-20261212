// Shared input validators for request bodies

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function isOptionalString(value) {
  return value === undefined || value === null || typeof value === 'string';
}

// Upper bounds for user-supplied text
const MAX_LENGTH = {
  NAME: 50,
  EMAIL: 254,
  ADDRESS: 200
};

/**
 * Parse a positive integer from a number or an integer string.
 * Returns null for anything else ("3abc", 1.9, [5], 0, -1).
 */
function parsePositiveInteger(value) {
  const parsed = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

module.exports = {
  MAX_LENGTH,
  isNonEmptyString,
  isOptionalString,
  parsePositiveInteger
};
