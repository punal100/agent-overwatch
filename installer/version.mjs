import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PKG_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "package.json");
const PKG_DATA = JSON.parse(fs.readFileSync(PKG_PATH, "utf8").replace(/^\uFEFF/, ""));

export const PACKAGE_NAME = PKG_DATA.name;
export const PACKAGE_VERSION = PKG_DATA.version;
export const NODE_ENGINE_RANGE = (PKG_DATA.engines && PKG_DATA.engines.node) || ">=20.0.0";
export const REPOSITORY_URL = "https://github.com/punal100/agent-overwatch";

export function getVersionPayload() {
  return {
    name: PACKAGE_NAME,
    version: PACKAGE_VERSION,
    engines: NODE_ENGINE_RANGE,
    node: process.version,
  };
}
