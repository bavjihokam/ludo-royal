// Real ISO-18004 Scannable QR Code Generator for UPI Payments (via qrcode)
import QRCode from "qrcode";

export async function generateUpiQrDataUrl(upiUri) {
  return QRCode.toDataURL(upiUri, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 320,
    color: {
      dark: "#0F172A",
      light: "#FFFFFF",
    },
  });
}
