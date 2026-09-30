/**
 * Phone Number Normalizer Utility
 * Supports Indian phone formats:
 * +91XXXXXXXXXX
 * 91XXXXXXXXXX
 * XXXXXXXXXX
 * Standardizes output to 12-digit string "91XXXXXXXXXX" and formatted string "+91 XXXXX XXXXX"
 */

function normalizePhoneNumber(rawPhone) {
  if (!rawPhone) return { valid: false, normalized: '', formatted: '' };

  // Remove whitespace, dashes, parens, plus sign
  const cleaned = String(rawPhone).replace(/[\s\-\+\(\)]/g, '').trim();

  let tenDigit = '';

  if (cleaned.length === 10 && /^[6-9]\d{9}$/.test(cleaned)) {
    tenDigit = cleaned;
  } else if (cleaned.length === 12 && cleaned.startsWith('91') && /^[6-9]\d{9}$/.test(cleaned.substring(2))) {
    tenDigit = cleaned.substring(2);
  } else if (cleaned.length === 11 && cleaned.startsWith('0') && /^[6-9]\d{9}$/.test(cleaned.substring(1))) {
    tenDigit = cleaned.substring(1);
  } else {
    // Return sanitized cleaned string if non-standard
    return {
      valid: false,
      normalized: cleaned,
      formatted: rawPhone,
      error: 'Invalid Indian mobile number format'
    };
  }

  const normalized = `91${tenDigit}`;
  const formatted = `+91 ${tenDigit.substring(0, 5)} ${tenDigit.substring(5)}`;

  return {
    valid: true,
    normalized,
    formatted,
    tenDigit,
    countryCode: '91'
  };
}

module.exports = {
  normalizePhoneNumber
};
