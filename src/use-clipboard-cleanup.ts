import { withProgress } from "./progress";
import { useEffect } from "react";
import { showFailureToast } from "@raycast/utils";
import { cleanupStaleClipboardImages } from "./clipboard-cleanup";

export function useClipboardCleanup() {
  useEffect(() => {
    void withProgress("Clearing old clipboard images (1/1)", () =>
      cleanupStaleClipboardImages(),
    ).catch((error) =>
      showFailureToast(error, {
        title: "Could not clear old clipboard images (CL01)",
      }),
    );
  }, []);
}
