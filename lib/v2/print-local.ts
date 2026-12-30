/** True for desk / counter till (wide viewport, not a phone handset). */
export function isDesktopTill(): boolean {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  // Phones never open the system print dialog — counter gets print_job + agent.
  if (/iPhone|iPod/i.test(ua)) return false;
  if (/Android/i.test(ua) && /Mobile/i.test(ua)) return false;
  return window.matchMedia("(min-width: 768px)").matches;
}

/** Desktop / counter till should open the system print dialog. */
export function forceLocalPrintDialog(): boolean {
  return isDesktopTill();
}
