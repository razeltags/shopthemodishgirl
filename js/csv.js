/**
 * CSV parsing, Google Drive image URL normalization, and price formatting utilities.
 */
(function (global) {
  "use strict";

  /**
   * Parses RFC 4180 CSV text into an array of row objects keyed by header name.
   * Handles CRLF/LF newlines, quoted fields containing commas/newlines, and escaped quotes ("").
   * @param {string} text
   * @returns {Array<Object<string, string>>}
   */
  function parseCSV(text) {
    if (!text) return [];

    // Strip UTF-8 BOM if present
    const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
    const rows = [];
    let currentRow = [];
    let currentField = "";
    let inQuotes = false;

    for (let i = 0; i < input.length; i++) {
      const char = input[i];

      if (inQuotes) {
        if (char === '"') {
          if (input[i + 1] === '"') {
            currentField += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          currentField += char;
        }
      } else {
        if (char === '"') {
          inQuotes = true;
        } else if (char === ",") {
          currentRow.push(currentField);
          currentField = "";
        } else if (char === "\r") {
          if (input[i + 1] === "\n") {
            i++;
          }
          currentRow.push(currentField);
          rows.push(currentRow);
          currentRow = [];
          currentField = "";
        } else if (char === "\n") {
          currentRow.push(currentField);
          rows.push(currentRow);
          currentRow = [];
          currentField = "";
        } else {
          currentField += char;
        }
      }
    }

    if (currentField.length > 0 || currentRow.length > 0) {
      currentRow.push(currentField);
      rows.push(currentRow);
    }

    if (rows.length === 0) return [];

    const headers = rows[0].map((h) => h.trim());
    const result = [];

    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      // Skip completely empty rows
      if (row.every((cell) => cell.trim() === "")) continue;

      const obj = {};
      for (let c = 0; c < headers.length; c++) {
        const key = headers[c];
        if (!key) continue;
        obj[key] = (row[c] || "").trim();
      }
      result.push(obj);
    }

    return result;
  }

  /**
   * Extracts a Google Drive file ID from common Drive share URLs.
   * @param {string} url
   * @returns {string|null}
   */
  function extractDriveFileId(url) {
    if (!url || typeof url !== "string") return null;

    const fileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch && fileMatch[1]) return fileMatch[1];

    const openMatch = url.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/);
    if (openMatch && openMatch[1]) return openMatch[1];

    const lh3Match = url.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
    if (lh3Match && lh3Match[1]) return lh3Match[1];

    return null;
  }

  /**
   * Normalizes a photo URL (converting Google Drive links to direct image URLs)
   * and returns both primary and fallback URLs.
   * @param {string} rawUrl
   * @returns {{ primary: string, fallback: string, isDrive: boolean }}
   */
  function normalizePhotoUrl(rawUrl) {
    const trimmed = (rawUrl || "").trim();
    if (!trimmed) {
      return { primary: "", fallback: "", isDrive: false };
    }

    const driveId = extractDriveFileId(trimmed);
    if (driveId) {
      return {
        primary: `https://lh3.googleusercontent.com/d/${driveId}=w1000`,
        fallback: `https://drive.google.com/thumbnail?id=${driveId}&sz=w1000`,
        isDrive: true,
      };
    }

    return { primary: trimmed, fallback: "", isDrive: false };
  }

  /**
   * Strips non-numeric characters (except decimal point) and returns a number or null.
   * @param {string|number} val
   * @returns {number|null}
   */
  function parsePrice(val) {
    if (typeof val === "number") {
      return Number.isFinite(val) ? val : null;
    }
    if (typeof val !== "string") return null;
    const cleaned = val.replace(/[^0-9.]/g, "");
    if (!cleaned) return null;
    const num = Number.parseFloat(cleaned);
    return Number.isFinite(num) ? num : null;
  }

  global.TMG_CSV = {
    parseCSV,
    extractDriveFileId,
    normalizePhotoUrl,
    parsePrice,
  };
})(window);
