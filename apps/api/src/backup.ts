import { copyFile, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Gömülü veritabanının yedeğini klasöre yazar ve en yeni `keep` yedeği tutar.
 * Geri yükleme: sunucuyu durdurun, veri klasörünü silin, yedeği PGLITE_DIR içine açın (tar -xzf).
 */
export async function writeBackup(dump: () => Promise<Uint8Array>, dir: string, keep: number, copyDir?: string) {
  await mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
  const name = `istakip-yedek-${stamp}.tar.gz`;
  const file = path.join(dir, name);
  await writeFile(file, await dump());
  await prune(dir, keep);
  if (copyDir) {
    await mkdir(copyDir, { recursive: true });
    await copyFile(file, path.join(copyDir, name));
    await prune(copyDir, keep);
  }
  return file;
}

async function prune(dir: string, keep: number) {
  const files = (await readdir(dir)).filter(f => f.startsWith("istakip-yedek-") && f.endsWith(".tar.gz")).sort();
  for (const old of files.slice(0, Math.max(0, files.length - keep))) await rm(path.join(dir, old));
}
