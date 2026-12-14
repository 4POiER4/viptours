import { isIPv4 } from "node:net";

export function lanHost(ip, port) {
  if (!ip && !port) return null;
  if (
    !ip ||
    !isIPv4(ip) ||
    !/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(ip)
  ) {
    throw Error("VIPTOURS_LAN_IP must be a private IPv4 address");
  }
  if (!/^\d{4,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535) {
    throw Error("VIPTOURS_LAN_PORT must be 1024–65535");
  }
  return ip + ":" + port;
}
