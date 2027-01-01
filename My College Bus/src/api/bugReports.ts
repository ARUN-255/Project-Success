import Constants from "expo-constants";
import { Platform } from "react-native";
import { apiRequest } from "./client";

type PresignedUploadResponse = {
  uploadUrl: string;
  publicUrl: string;
  key: string;
};

export async function uploadBugScreenshot(
  uri: string,
  mimeType: string
): Promise<string> {
  const fileResp = await fetch(uri);
  const blob = await fileResp.blob();
  const contentType =
    mimeType === "image/png" ||
    mimeType === "image/jpeg" ||
    mimeType === "image/webp"
      ? mimeType
      : "image/jpeg";

  const presign = await apiRequest<PresignedUploadResponse>(
    "/api/v1/uploads/bug-screenshot",
    {
      method: "POST",
      auth: true,
      body: {
        contentType,
        sizeBytes: blob.size,
      },
    }
  );

  const putResp = await fetch(presign.uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": contentType,
    },
    body: blob,
  });

  if (!putResp.ok) {
    throw new Error("Screenshot upload failed");
  }

  return presign.publicUrl;
}

export async function submitBugReport(
  description: string,
  screenshotUrl?: string | null
): Promise<void> {
  await apiRequest<void>("/api/v1/bug-reports", {
    method: "POST",
    auth: true,
    body: {
      appName: "My College Bus",
      appVersion: Constants.expoConfig?.version ?? "1.0.0",
      deviceInfo: `${Platform.OS} ${Platform.Version}`,
      description,
      screenshotUrl: screenshotUrl ?? null,
    },
  });
}
