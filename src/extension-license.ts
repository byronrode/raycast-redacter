import { parseLicenseKey } from "./license";
import { TEST_PUBLIC_KEY } from "./test-public";

export function parseExtensionLicense(key: string, isDevelopment: boolean) {
  return (
    parseLicenseKey(key) ??
    (isDevelopment === true ? parseLicenseKey(key, TEST_PUBLIC_KEY) : undefined)
  );
}
