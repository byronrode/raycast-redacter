import { TEST_BUILD } from "./build-target";
import { parseLicenseKey } from "./license";
import { TEST_PUBLIC_KEY } from "./test-public";

// Import Extension can report development mode for either package.
export function parseExtensionLicense(key: string) {
  return TEST_BUILD
    ? parseLicenseKey(key, TEST_PUBLIC_KEY)
    : parseLicenseKey(key);
}
