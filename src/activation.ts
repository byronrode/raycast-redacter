import { parseExtensionLicense } from "./extension-license";
import type { License } from "./license";

export async function activateFromLink(
  context: unknown,
  save: (key: string) => Promise<License>,
  verify: (key: string) => License | undefined = parseExtensionLicense,
) {
  // An ordinary Manage License launch has no context.
  if (context === undefined) return;
  if (
    !context ||
    typeof context !== "object" ||
    Array.isArray(context) ||
    !("licenseKey" in context) ||
    !Object.hasOwn(context, "licenseKey") ||
    typeof context.licenseKey !== "string" ||
    !context.licenseKey.trim()
  ) {
    return { error: "The activation link has no license key (LIC07)." };
  }
  const key = context.licenseKey.trim();
  if (!verify(key)) return { error: "That license key is not valid (LIC06)." };
  try {
    return { license: await save(key) };
  } catch {
    return { error: "Could not save the license. Try again (LIC05)." };
  }
}
