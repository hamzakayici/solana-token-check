// Node entry points import this first so .env is loaded before config is read.
import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");
