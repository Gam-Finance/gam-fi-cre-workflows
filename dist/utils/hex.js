/**
 * Helper to convert Uint8Array to hex string
 * Avoids dependency on Node.js Buffer global
 */
export function bytesToHex(bytes) {
    return Array.from(bytes)
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
}
/**
 * Helper to convert string to Uint8Array (UTF-8)
 * Avoids dependency on TextEncoder
 */
export function stringToBytes(str) {
    const bytes = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) {
        bytes[i] = str.charCodeAt(i) & 0xFF;
    }
    return bytes;
}
/**
 * Helper to convert Uint8Array to string (UTF-8)
 * Avoids dependency on TextDecoder
 */
export function bytesToString(bytes) {
    return String.fromCharCode.apply(null, Array.from(bytes));
}
