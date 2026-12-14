import { promises as fs } from "fs";
import path from "path";
import { ENV } from "./_core/env.js";
import { put } from "@vercel/blob";

const UPLOADS_DIR = path.join(process.cwd(), "uploads");

/** Cache d'un an : les clés Blob sont horodatées et ne sont jamais écrasées. */
export const BLOB_CACHE_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * Ensures the uploads directory exists (local only)
 */
async function ensureUploadsDir() {
  if (ENV.blobToken) return; // Not needed for Vercel Blob
  try {
    await fs.access(UPLOADS_DIR);
  } catch {
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
  }
}

/**
 * Une base distante (Turso/libSQL) est partagée avec la production :
 * y enregistrer une URL /uploads/… locale y crée une image cassée,
 * car le fichier n'existe que sur le disque de dev.
 */
export function isRemoteDatabaseUrl(url: string | undefined): boolean {
  if (!url) return false;
  if (/^(file:|memory:|:memory:)/i.test(url)) return false;
  try {
    const parsed = new URL(url);
    if (!/^(libsql|https?|wss?):$/.test(parsed.protocol)) return false;
    return !["localhost", "127.0.0.1", "::1"].includes(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Saves a file to the local filesystem or Vercel Blob
 */
export async function storagePut(
  relKey: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream"
): Promise<{ key: string; url: string }> {
  const key = relKey.replace(/^\/+/, "");

  if (ENV.blobToken) {
    // Production / Cloud Storage
    const blobData = data instanceof Uint8Array ? Buffer.from(data) : data;
    const blob = await put(key, blobData, {
      access: "public",
      contentType,
      token: ENV.blobToken,
      // Clés horodatées (jamais réécrites) : cache navigateur/CDN maximal.
      // Le défaut du SDK est 30 jours, ce qui force un re-téléchargement
      // périodique du même fichier et gonfle le « Blob Data Transfer ».
      cacheControlMaxAge: BLOB_CACHE_MAX_AGE,
    });
    return { key: blob.pathname, url: blob.url };
  }

  // If we are on Vercel but blobToken is missing, we must NOT try to write to local FS
  if (process.env.VERCEL) {
    throw new Error(
      "Vercel Blob n'est pas configuré. Veuillez créer un Blob Store dans le dashboard Vercel et redéployer."
    );
  }

  // Base distante sans Blob : refuser plutôt que d'enregistrer en base
  // une URL /uploads/… que la production ne pourra jamais servir.
  // ALLOW_LOCAL_UPLOADS=1 reste une échappatoire explicite (tests, debug).
  const databaseUrl =
    process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL;
  if (
    isRemoteDatabaseUrl(databaseUrl) &&
    process.env.ALLOW_LOCAL_UPLOADS !== "1"
  ) {
    throw new Error(
      "Upload local refusé : la base de données est distante mais " +
        "BLOB_READ_WRITE_TOKEN n'est pas configuré ici. Le fichier serait " +
        "enregistré en /uploads/… et introuvable en production. " +
        "Configure le token Blob en local, ou uploade depuis l'admin " +
        "du site en production."
    );
  }

  // Local / Development Storage
  await ensureUploadsDir();
  const filePath = path.join(UPLOADS_DIR, key);
  const dirPath = path.dirname(filePath);

  await fs.mkdir(dirPath, { recursive: true });
  await fs.writeFile(filePath, data);

  const url = `/uploads/${key}`;
  return { key, url };
}

/**
 * Gets a file URL
 */
export async function storageGet(
  relKey: string
): Promise<{ key: string; url: string }> {
  const key = relKey.replace(/^\/+/, "");
  // Note: For Vercel Blob, we expect the full URL to be stored in the DB during storagePut
  // This function is mainly for legacy local paths
  return {
    key,
    url: key.startsWith("http") ? key : `/uploads/${key}`,
  };
}

/**
 * Generates a signed URL (Vercel Blob) with configurable TTL (seconds)
 */
export async function getSignedUrl(
  relKey: string,
  expiresInSec: number = 3600
): Promise<{ key: string; url: string }> {
  const key = relKey.replace(/^\/+/, "");
  if (ENV.blobToken) {
    // Vercel Blob doesn't support getSignedUrl in this version
    // Return the public URL as a fallback
    return storageGet(key);
  }
  // Fallback to local URL (no expiration)
  return storageGet(key);
}
