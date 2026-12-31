import { TEST_BUILD } from "./build-target";
import { withProgress } from "./progress";
import { useClipboardCleanup } from "./use-clipboard-cleanup";
import { useEffect, useRef, useState } from "react";
import {
  Action,
  ActionPanel,
  Form,
  Icon,
  LaunchType,
  environment,
  Toast,
  launchCommand,
  showToast,
} from "@raycast/api";
import { showFailureToast, useForm, usePromise } from "@raycast/utils";
import { basename } from "node:path";
import { readClipboardImage } from "./clipboard-image";
import {
  claimEntitlement,
  previewEntitlement,
  getPlanSummary,
  type PlanSummary,
} from "./entitlement";
import { getSelectedFilePath } from "./file-selection";
import { FREE_DAILY_REDACTIONS, PRODUCT_NAME, normalLabel } from "./plan";
import {
  PDF_MIME_TYPE,
  countPdfPages,
  fingerprintFile,
  validateSource,
} from "./source-file";
import { openEditor } from "./editor-server";

type FormValues = { image: string[] };

export default function RedactImage() {
  useClipboardCleanup();
  const [isOpening, setIsOpening] = useState(false);
  const selectionChanged = useRef(false);
  const { data: plan, revalidate: refreshPlan } = usePromise(
    () => withProgress("Reading plan (1/1)", getPlanSummary),
    [],
    { failureToastOptions: { title: "Could not read plan (LIC02)" } },
  );

  async function openSource(sourcePath: string, cleanup?: () => Promise<void>) {
    let sessionReady = false;
    let cleanedUp = false;
    const cleanupSource = async () => {
      if (cleanedUp || !cleanup) return;
      cleanedUp = true;
      await cleanup();
    };
    setIsOpening(true);
    try {
      const entitlement = await withProgress(
        "Checking file (1/4)",
        async (update) => {
          const mimeType = await validateSource(sourcePath);
          const pageCount =
            mimeType === PDF_MIME_TYPE
              ? await countPdfPages(sourcePath)
              : undefined;
          update("Checking allowance (2/4)");
          const fileId = await fingerprintFile(sourcePath);
          let entitlement = await previewEntitlement(fileId, pageCount);
          update("Opening private editor (3/4)");
          await openEditor(
            sourcePath,
            mimeType,
            {
              filename: basename(sourcePath),
              kind: mimeType === PDF_MIME_TYPE ? "pdf" : "image",
              entitlement,
              upgradeUrl: `raycast://extensions/${environment.ownerOrAuthorName}/${environment.extensionName}/manage-license`,
              priceLabel: TEST_BUILD
                ? "See current price in Manage License"
                : normalLabel,
            },
            {
              onClose: cleanupSource,
              onReady: async () => {
                update("Confirming plan (4/4)");
                entitlement = await claimEntitlement(fileId, pageCount);
                return { entitlement };
              },
            },
          );
          return entitlement;
        },
      );
      sessionReady = true;
      refreshPlan();

      if (entitlement.plan === "free" && !entitlement.canExport) {
        await showToast({
          style: Toast.Style.Failure,
          title: "Export locked on the free plan",
          message: entitlement.lockReason,
          primaryAction: { title: "Upgrade", onAction: openManageLicense },
        });
      } else {
        await showToast({
          style: Toast.Style.Success,
          title: "Loaded in the private editor",
          message: "The original will not be changed.",
        });
      }
    } catch (error) {
      if (!sessionReady) await cleanupSource().catch(() => undefined);
      await showFailureToast(error, { title: "Could not open file (OPEN01)" });
    } finally {
      setIsOpening(false);
    }
  }

  async function openClipboardImage() {
    try {
      const clipboardImage = await withProgress(
        "Reading clipboard (1/1)",
        readClipboardImage,
      );
      await openSource(clipboardImage.path, clipboardImage.cleanup);
    } catch (error) {
      await showFailureToast(error, { title: "No clipboard image (OPEN01)" });
    }
  }

  const { handleSubmit, itemProps, setValue } = useForm<FormValues>({
    initialValues: { image: [] },
    async onSubmit(values) {
      await openSource(values.image[0] ?? "");
    },
    validation: {
      image(value) {
        if (!value?.length) return "Choose an image or PDF.";
      },
    },
  });

  useEffect(() => {
    let active = true;
    void getSelectedFilePath()
      .then((path) => {
        if (active && path && !selectionChanged.current)
          setValue("image", [path]);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [setValue]);

  return (
    <Form
      isLoading={isOpening}
      actions={
        <ActionPanel>
          <Action.SubmitForm
            title="Open Redaction Canvas"
            icon={Icon.EyeDisabled}
            onSubmit={handleSubmit}
          />
          <Action
            title="Use Clipboard Image"
            icon={Icon.Clipboard}
            shortcut={{
              macOS: { modifiers: ["cmd"], key: "v" },
              Windows: { modifiers: ["ctrl"], key: "v" },
            }}
            onAction={openClipboardImage}
          />
          <Action
            title={plan?.license ? "Manage License" : "Upgrade to Pro"}
            icon={Icon.Key}
            shortcut={{
              macOS: { modifiers: ["cmd"], key: "u" },
              Windows: { modifiers: ["ctrl"], key: "u" },
            }}
            onAction={openManageLicense}
          />
        </ActionPanel>
      }
    >
      <Form.Description title="Plan" text={planLabel(plan)} />
      <Form.Description text="Choose an image or PDF, or press ⌘/Ctrl+V to use a clipboard image. Export creates a new file and never overwrites the source." />
      <Form.FilePicker
        {...itemProps.image}
        onChange={(value) => {
          selectionChanged.current = true;
          itemProps.image.onChange?.(value);
        }}
        title="Image or PDF"
        allowMultipleSelection={false}
        canChooseDirectories={false}
        canChooseFiles
      />
    </Form>
  );
}

function planLabel(plan: PlanSummary | undefined): string {
  if (!plan) return PRODUCT_NAME;
  if (plan.license) return `${PRODUCT_NAME} Pro`;
  return `${PRODUCT_NAME} Free · ${plan.remainingToday} of ${FREE_DAILY_REDACTIONS} left today`;
}

async function openManageLicense() {
  try {
    await withProgress("Opening Manage License (1/1)", () =>
      launchCommand({
        name: "manage-license",
        type: LaunchType.UserInitiated,
      }),
    );
  } catch (error) {
    await showFailureToast(error, {
      title: "Could not open Manage License (LIC01)",
    });
  }
}
